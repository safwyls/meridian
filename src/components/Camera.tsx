import clsx from "clsx";
import { useEffect, useRef, useState } from "react";
import { subscribe, url, ws } from "../lib/ha";
import { nameOf, stateText } from "../lib/entity";
import { useEntity, useStore } from "../lib/store";
import { Icon } from "./ui";

// Stills grabbed from a live stream, for cameras that cannot supply a snapshot. Kept for five minutes.
const posters = new Map<string, { url: string; at: number }>();
const POSTER_TTL = 5 * 60 * 1000;
/** Nest returns a flat dark placeholder instead of a snapshot. Spot it by its lack of detail. */
function looksEmpty(img: HTMLImageElement): boolean {
  try {
    const c = document.createElement("canvas"); c.width = 24; c.height = 14;
    const g = c.getContext("2d")!; g.drawImage(img, 0, 0, 24, 14);
    const d = g.getImageData(0, 0, 24, 14).data; let sum = 0, sq = 0; const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) { const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; sum += l; sq += l * l; }
    const mean = sum / n, sd = Math.sqrt(Math.max(0, sq / n - mean * mean));
    return mean < 70 && sd < 14;
  } catch { return false; }
}

const capsCache = new Map<string, Promise<string[]>>();
/** How Home Assistant says this camera should be played: "web_rtc", "hls", or neither (plain snapshots). */
export function streamTypes(id: string): Promise<string[]> {
  if (!capsCache.has(id)) capsCache.set(id, ws<any>({ type: "camera/capabilities", entity_id: id }).then((c) => (c?.frontend_stream_types as string[]) || []).catch(() => []));
  return capsCache.get(id)!;
}

/** WebRTC session through Home Assistant. Nest cameras only work this way: they have no snapshot to fetch. */
function useWebRtc(id: string, enabled: boolean, video: React.RefObject<HTMLVideoElement | null>) {
  const [state, setState] = useState<"idle" | "connecting" | "playing" | "error">("idle");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!enabled) return;
    let dead = false, unsub: (() => void) | undefined, pc: RTCPeerConnection | undefined, session: string | undefined;
    const pending: RTCIceCandidateInit[] = [];
    const sendCandidate = (c: RTCIceCandidateInit) => ws({ type: "camera/webrtc/candidate", entity_id: id, session_id: session, candidate: c }).catch(() => {});
    (async () => {
      setState("connecting");
      try {
        const cfg = await ws<any>({ type: "camera/webrtc/get_client_config", entity_id: id }).catch(() => ({}));
        if (dead) return;
        pc = new RTCPeerConnection(cfg?.configuration || {});
        if (cfg?.dataChannel) pc.createDataChannel(cfg.dataChannel);
        pc.addTransceiver("audio", { direction: "recvonly" });
        pc.addTransceiver("video", { direction: "recvonly" });
        const stream = new MediaStream();
        pc.ontrack = (ev) => { stream.addTrack(ev.track); if (video.current && video.current.srcObject !== stream) { video.current.srcObject = stream; video.current.play().catch(() => {}); } };
        pc.onicecandidate = (ev) => { if (!ev.candidate) return; const c = ev.candidate.toJSON(); if (session) sendCandidate(c); else pending.push(c); };
        pc.onconnectionstatechange = () => { if (pc?.connectionState === "connected") setState("playing"); if (pc?.connectionState === "failed") { setState("error"); setError("The connection to the camera dropped."); } };
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        if (dead) return;
        unsub = subscribe<any>({ type: "camera/webrtc/offer", entity_id: id, offer: offer.sdp }, (m) => {
          if (!m || dead || !pc) return;
          if (m.type === "session") { session = m.session_id; pending.splice(0).forEach(sendCandidate); }
          else if (m.type === "answer") pc.setRemoteDescription({ type: "answer", sdp: m.answer }).catch((e) => { setState("error"); setError(String(e?.message || e)); });
          else if (m.type === "candidate") pc.addIceCandidate(m.candidate).catch(() => {});
          else if (m.type === "error") { setState("error"); setError(m.message || "The camera refused the stream."); }
        });
      } catch (e: any) { if (!dead) { setState("error"); setError(String(e?.message || e)); } }
    })();
    return () => { dead = true; unsub?.(); pc?.close(); setState("idle"); };
  }, [id, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return { state, error };
}

/**
 * One camera. `live` plays it (WebRTC when the camera offers it, otherwise the MJPEG proxy);
 * without `live` it shows a snapshot that refreshes, or an invitation to open the live view when the camera has none.
 */
export function CameraView({ id, name, live, className, onOpen }: { id: string; name?: string; live?: boolean; className?: string; onOpen?: () => void }) {
  const e = useEntity(id);
  const demo = useStore((s) => s.demo);
  const video = useRef<HTMLVideoElement>(null);
  const [types, setTypes] = useState<string[] | null>(null);
  const [tick, setTick] = useState(0), [failed, setFailed] = useState(false);
  const isCamera = id.startsWith("camera.");
  useEffect(() => { let dead = false; if (isCamera && !demo) streamTypes(id).then((t) => !dead && setTypes(t)); else setTypes([]); return () => { dead = true; }; }, [id, isCamera, demo]);
  const rtc = !!types?.includes("web_rtc");
  const cached = posters.get(id);
  const [poster, setPoster] = useState<string | null>(cached && Date.now() - cached.at < POSTER_TTL ? cached.url : null);
  const [empty, setEmpty] = useState(false);
  // No usable snapshot but the camera can stream: open the stream just long enough to take one frame.
  const grab = !live && rtc && !poster && (failed || empty || !(useStore.getState().states[id]?.attributes.entity_picture));
  const { state, error } = useWebRtc(id, (!!live && rtc) || grab, video);
  const onFrame = () => {
    const v = video.current; if (!grab || !v || !v.videoWidth) return;
    try { const c = document.createElement("canvas"); c.width = 640; c.height = Math.round((640 * v.videoHeight) / v.videoWidth); c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height); const u = c.toDataURL("image/jpeg", 0.7); posters.set(id, { url: u, at: Date.now() }); setPoster(u); } catch { /* leave the placeholder */ }
  };
  useEffect(() => { if (!isCamera || (live && rtc)) return; const t = setInterval(() => setTick((n) => n + 1), live ? 2000 : 10000); return () => clearInterval(t); }, [live, isCamera, rtc]);
  if (!e) return null;
  const token = e.attributes.access_token, pic = e.attributes.entity_picture as string | undefined;
  const canStream = ((e.attributes.supported_features ?? 0) & 2) !== 0;
  const src = demo || types === null ? undefined : live && isCamera && !rtc && token && canStream ? url(`/api/camera_proxy_stream/${id}?token=${token}`) : poster && !live ? poster : !(live && rtc) && pic && !empty ? url(`${pic}${isCamera ? `&t=${tick}` : ""}`) : undefined;
  const open = onOpen || (() => useStore.getState().openMoreInfo(id));
  const label = name ?? nameOf(e);
  return (
    <div role={live ? undefined : "button"} tabIndex={live ? undefined : 0} onClick={() => !live && open()} onKeyDown={(ev) => !live && ev.key === "Enter" && open()} aria-label={nameOf(e)}
      className={clsx("card group relative block aspect-video w-full overflow-hidden text-left", !live && "cursor-pointer", className)}>
      {grab && <video ref={video} autoPlay muted playsInline onLoadedData={onFrame} className="pointer-events-none absolute h-px w-px opacity-0" />}
      {live && rtc ? <video ref={video} autoPlay muted playsInline className="absolute inset-0 h-full w-full bg-black object-contain" />
        : src && (!failed || src === poster) ? <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" onError={() => setFailed(true)} onLoad={(ev) => { setFailed(false); if (src !== poster && isCamera && rtc && looksEmpty(ev.currentTarget)) setEmpty(true); }} />
          : <span className="absolute inset-0 grid place-items-center bg-raised text-faint">{rtc && !live ? <span className="flex flex-col items-center gap-1 text-[12.5px]"><Icon name="play-circle-outline" className="text-[34px] text-muted" />{grab && state !== "error" ? "Fetching a still" : "Live view"}</span> : <Icon name={isCamera ? "video-off-outline" : "image-off-outline"} className="text-[30px]" />}</span>}
      {live && rtc && state !== "playing" && <span className="absolute inset-0 grid place-items-center bg-black/50 px-4 text-center text-[13px] text-white">{state === "error" ? error || "Could not start the stream." : "Connecting to the camera"}</span>}
      {label.trim() && <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/70 to-transparent px-3 pb-2.5 pt-8 text-white">
        <span className="truncate text-[14px] font-semibold">{label}</span>
        {isCamera && <span className="ml-auto flex flex-none items-center gap-1.5 text-[12.5px] opacity-90"><span className={clsx("h-1.5 w-1.5 rounded-full", live && rtc ? (state === "playing" ? "bg-good" : "bg-white/50") : ["streaming", "recording"].includes(e.state) ? "bg-good" : "bg-white/50")} />{live && rtc ? (state === "playing" ? "Live" : "Starting") : stateText(e)}</span>}
      </span>}
      {live && onOpen && <button type="button" className="btn btn-icon absolute right-2 top-2 h-8 w-8 border-0 bg-black/45 text-white opacity-0 focus-visible:opacity-100 group-hover:opacity-100" aria-label={`Details for ${nameOf(e)}`} onClick={onOpen}><Icon name="dots-horizontal" /></button>}
    </div>
  );
}
