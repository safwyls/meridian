// Demo data, shown when the page is opened with ?demo. Nothing here talks to Home Assistant.
import { useStore } from "./store";
import type { HassEntity } from "./types";

const now = () => new Date().toISOString();
const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString();
const E = (entity_id: string, state: string, attributes: Record<string, any> = {}, changedMin = 30): HassEntity =>
  ({ entity_id, state, attributes, last_changed: ago(changedMin), last_updated: ago(changedMin) });
const dim = { supported_color_modes: ["color_temp", "rgb"], min_color_temp_kelvin: 2000, max_color_temp_kelvin: 9009, effect_list: ["Aurora", "Candle", "Movie", "Sunset Glow"] };

// Modelled on a real install: integrations add duplicate switches, status sensors and service buttons to every device.
type Row = [id: string, state: string, attrs?: Record<string, any>, label?: string, category?: string];
const list: [HassEntity, string][] = [];
const reg: Record<string, any> = {};
const devs: Record<string, any> = {};
function dev(name: string, area: string, rows: Row[]) {
  const id = "dev_" + name.toLowerCase().replace(/[^a-z0-9]+/g, "_");
  devs[id] = { id, name, area_id: area || null };
  for (const [eid, state, attrs = {}, label, category] of rows) {
    list.push([E(eid, state, { friendly_name: label ? `${name} ${label}` : name, ...attrs }), area]);
    reg[eid] = { entity_id: eid, device_id: id, area_id: null, original_name: label || null, entity_category: category || null };
  }
}
function loose(eid: string, state: string, attrs: Record<string, any>, area = "") { list.push([E(eid, state, attrs), area]); reg[eid] = { entity_id: eid, area_id: area || null }; }
const PLATFORMS: Record<string, string> = { "media_player.shield": "cast", "media_player.shield_2": "jellyfin", "media_player.living_room_shield": "androidtv_remote", "media_player.living_room_shield_2": "music_assistant", "media_player.bedroom_tv": "cast", "media_player.bedroom_bedroom_tv": "music_assistant", "media_player.bedroom_tv_3": "music_assistant" };
function govee(name: string, area: string, on: boolean, bri = 97, extra: Row[] = [], segments = 0, live = true) {
  const k = name.toLowerCase().replace(/ /g, "_");
  dev(name, area, [
    ...(live ? [[`light.${k}`, on ? "on" : "off", on ? { brightness: bri, color_mode: "color_temp", color_temp_kelvin: 2700, rgb_color: [255, 167, 88], ...dim } : { ...dim }] as Row] : []),
    ...Array.from({ length: segments }, (_, i) => [`light.${k}_segment_${String(i + 1).padStart(3, "0")}`, "off", { supported_color_modes: ["rgb"] }, `Segment ${String(i + 1).padStart(3, "0")}`] as Row),
    [`switch.${k}_power_switch`, live ? (on ? "on" : "off") : "unknown", {}, "Power Switch"],
    [`sensor.${k}_status`, live ? "Available" : "Unknown", {}, "Status"],
    [`button.${k}_request_platform_api_state`, "unknown", {}, "Request Platform API State"],
    ...extra,
  ]);
}
const T = (unit = "°F") => ({ device_class: "temperature", unit_of_measurement: unit, state_class: "measurement" });
const H = { device_class: "humidity", unit_of_measurement: "%", state_class: "measurement" };
const MP = 152463;

for (const n of ["Back Left", "Back Center", "Back Right", "Front Left", "Front Center", "Front Right"]) govee(`${n} Downlight`, "living_room", true, 38);
loose("light.sitting_room_lights", "on", { friendly_name: "Sitting Room Lights", brightness: 38, color_mode: "color_temp", color_temp_kelvin: 2700, ...dim, entity_id: ["back_left", "back_center", "back_right", "front_left", "front_center", "front_right"].map((n) => `light.${n}_downlight`) });
govee("Wall Washer", "living_room", true, 150, [["switch.wall_washer_dream_view_toggle", "unknown", {}, "Dream View Toggle"], ["switch.wall_washer_nightlamp_toggle", "unknown", {}, "Nightlamp Toggle"]], 4);
govee("Sitting Room Downlight", "living_room", false, 0, [], 0, false);
dev("Hall Thermostat", "living_room", [
  ["climate.hall_thermostat", "heat", { temperature: 68, current_temperature: 68, current_humidity: 52, hvac_action: "idle", hvac_modes: ["off", "heat", "cool", "heat_cool"], min_temp: 50, max_temp: 86, target_temp_step: 1, fan_mode: "auto", fan_modes: ["auto", "on", "circulate"], preset_mode: "hold", preset_modes: ["none", "away", "hold"], supported_features: 409 }],
  ["sensor.hall_thermostat_indoor_temperature", "68", T(), "Indoor temperature"], ["sensor.hall_thermostat_indoor_humidity", "52", H, "Indoor humidity"],
  ["sensor.hall_thermostat_outdoor_temperature", "50", T(), "Outdoor temperature"], ["sensor.hall_thermostat_outdoor_humidity", "77", H, "Outdoor humidity"],
  ["sensor.hall_thermostat_setpoint_status", "Held until 22:00", {}, "Setpoint status"], ["sensor.hall_thermostat_schedule_status", "Resume", {}, "Schedule status"],
  ["select.hall_thermostat_room_priority", "Hall", { options: ["Hall", "Office", "Bedroom"] }, "Room priority"], ["binary_sensor.hall_thermostat_pairing", "on", {}, "Device pairing enabled"],
]);
dev("SHIELD", "living_room", [["media_player.living_room_shield", "on", { friendly_name: "SHIELD", device_class: "tv", app_name: "com.github.damontecres.wholphin", supported_features: 153529, volume_level: 0.4 }], ["media_player.living_room_shield_2", "idle", { friendly_name: "SHIELD", supported_features: 21389 }], ["remote.living_room_shield", "on", {}, "Remote"], ["button.shield_favorite", "unknown", {}, "Favorite current song"]]);
loose("media_player.shield", "playing", { friendly_name: "SHIELD", media_title: "Northern Lines", app_id: "AndroidNativeApp", app_name: "Wholphin", media_duration: 3173, media_position: 0.1, volume_level: 1, supported_features: 152463, entity_picture: "" });
loose("media_player.shield_2", "playing", { friendly_name: "SHIELD", media_title: "The Long Way Round", media_series_title: "Northern Lines", media_season: 4, media_episode: 7, media_duration: 3173, media_position: 253, supported_features: 6443523, is_volume_muted: false });
dev("Q-Series Soundbar", "living_room", [["media_player.q_series_soundbar", "idle", { friendly_name: "Q-Series Soundbar", device_class: "speaker", volume_level: 0.22, supported_features: MP, source: "HDMI eARC", source_list: ["HDMI eARC", "Bluetooth", "Wi-Fi"] }], ["media_player.q_series_soundbar_2", "off", { friendly_name: "Q-Series Soundbar", supported_features: 21389 }]]);
dev("Meridian", "living_room", [["light.meridian_backlight", "on", { brightness: 200, supported_color_modes: ["brightness"] }, "Backlight"], ["select.meridian_theme", "Dark", { options: ["Dark", "Light"] }, "Theme"], ["select.meridian_accent_by_day", "Green", { options: ["Amber", "Green", "Blue"] }, "Accent by day"], ["switch.meridian_24_hour_clock", "off", {}, "24 hour clock"], ["switch.meridian_bluetooth_proxy", "off", {}, "Bluetooth proxy"],
  ...Array.from({ length: 8 }, (_, i) => [`text.meridian_slot_${i}`, i % 2 ? "Living room" : "light.sitting_room_lights", { mode: "text" }, `Light ${Math.floor(i / 2) + 1} ${i % 2 ? "name" : "entity"}`] as Row),
  ["sensor.meridian_uptime", "80340", { device_class: "duration", unit_of_measurement: "s" }, "Uptime"], ["sensor.meridian_ip_address", "192.168.0.159", {}, "IP address"], ["sensor.meridian_wifi_signal", "-29", { device_class: "signal_strength", unit_of_measurement: "dBm" }, "Wi-Fi signal"], ["button.meridian_restart", "unknown", { device_class: "restart" }, "Restart"]]);
dev("Apollo MSR-2", "living_room", [["binary_sensor.apollo_radar_target", "unavailable", { device_class: "occupancy" }, "Radar target"], ["sensor.apollo_co2", "unavailable", { device_class: "carbon_dioxide", unit_of_measurement: "ppm" }, "CO2"], ["light.apollo_rgb_light", "unavailable", {}, "RGB light"], ...Array.from({ length: 9 }, (_, i) => [`number.apollo_g${i}_move_threshold`, "unavailable", {}, `g${i} move threshold`] as Row), ["button.apollo_esp_reboot", "unavailable", {}, "ESP reboot"]]);
dev("reSpeaker Assistant", "living_room", [["media_player.respeaker_media_player", "unavailable", { friendly_name: "reSpeaker Assistant" }], ["switch.respeaker_mute", "unavailable", {}, "Microphone mute"], ["select.respeaker_wake_word", "unavailable", {}, "Wake word"]]);

govee("Bedroom Backlight", "bedroom", false, 0, [["switch.bedroom_backlight_gradient_toggle", "unknown", {}, "Gradient Toggle"]], 6);
govee("Bedroom Lamp", "bedroom", false);
govee("Bedroom Lights", "bedroom", false, 0, [], 0, false);
dev("Lava Lamp", "bedroom", [["switch.lava_lamp_power_switch", "off", {}, "Power Switch"], ["sensor.lava_lamp_status", "Available", {}, "Status"], ["button.lava_lamp_request", "unknown", {}, "Request Platform API State"]]);
dev("Smart Humidifier", "bedroom", [["humidifier.smart_humidifier", "off", { humidity: 45, min_humidity: 30, max_humidity: 80, available_modes: ["Auto", "Manual", "Sleep"], mode: "Auto" }], ["light.smart_humidifier_night_light", "off", { supported_color_modes: ["rgb"] }, "Night light"], ["select.smart_humidifier_mode", "unknown", { options: ["Auto", "Manual"] }, "Mode"], ["button.smart_humidifier_auto", "unknown", {}, "Activate Mode: Auto"], ["sensor.smart_humidifier_status", "Unknown", {}, "Status"]]);
dev("Bedroom TV", "bedroom", [["media_player.bedroom_tv", "off", { friendly_name: "Bedroom TV", device_class: "tv", supported_features: MP }], ["media_player.bedroom_bedroom_tv", "idle", { friendly_name: "Bedroom TV", supported_features: 21389 }]]);
loose("media_player.bedroom_tv_3", "paused", { friendly_name: "Bedroom TV", media_title: "Slow Horses", media_series_title: "Season 3", supported_features: 6443523 });
dev("Master Bedroom Sensor", "bedroom", [["sensor.master_bedroom_humidity", "54", H, "Room humidity"], ["sensor.master_bedroom_temperature", "67", T(), "Room temperature"]]);

dev("HL-L2460DW", "den", [["sensor.hl_l2460dw_status", "sleep", {}, "Status"], ["sensor.hl_l2460dw_black_toner_remaining", "86", { unit_of_measurement: "%" }, "Black toner remaining"], ["sensor.hl_l2460dw_page_counter", "92", { unit_of_measurement: "pages" }, "Total pages"], ["sensor.hl_l2460dw_drum_remaining_lifetime", "100", { unit_of_measurement: "%" }, "Drum remaining lifetime"], ["binary_sensor.hl_l2460dw_paper_jam", "off", { device_class: "problem" }, "Paper jam"], ["binary_sensor.hl_l2460dw_low_toner", "off", { device_class: "problem" }, "Low toner"]]);
dev("PoopBot", "den", [["vacuum.poopbot_litter_box", "error", { supported_features: 12316 }, "Litter box"], ["sensor.poopbot_litter_level", "90", { unit_of_measurement: "%" }, "Litter level"], ["sensor.poopbot_waste_drawer", "103", { unit_of_measurement: "%" }, "Waste drawer"], ["sensor.poopbot_status_code", "offline", {}, "Status code"], ["select.poopbot_globe_light", "auto", { options: ["auto", "on", "off"] }, "Globe light"], ["switch.poopbot_panel_lockout", "off", {}, "Panel lockout"], ["button.poopbot_reset", "unknown", {}, "Reset"]]);
dev("Neakasa M1", "den", [["sensor.neakasa_m1_device_status", "idle", {}, "Device status"], ["sensor.neakasa_m1_cat_litter_level", "100", { unit_of_measurement: "%" }, "Cat litter level"], ["sensor.neakasa_m1_bin_state", "normal", {}, "Bin state"], ["binary_sensor.neakasa_m1_garbage_can_full", "off", { device_class: "problem" }, "Garbage can full"], ["button.neakasa_m1_clean", "unknown", {}, "Clean"], ["button.neakasa_m1_level", "unknown", {}, "Level"], ["switch.neakasa_m1_auto_clean", "on", {}, "Auto clean"], ["switch.neakasa_m1_child_lock", "off", {}, "Child lock"], ["switch.neakasa_m1_silent_mode", "off", {}, "Silent mode"]]);
for (const [cat, w] of [["Calliope", "8.51"], ["Ulfrik", "17.72"]]) dev(cat, "den", [[`sensor.${cat.toLowerCase()}_weight`, w, { device_class: "weight", unit_of_measurement: "lb" }, "Weight"], [`sensor.${cat.toLowerCase()}_visits_today`, "2", {}, "Visits today"]]);

govee("Porch Light", "front_porch", true, 255);
govee("Outdoor Front", "front_porch", false, 0, [], 0, false);
dev("Front door doorbell", "front_porch", [["camera.front_door_doorbell", "streaming", {}], ["event.front_door_doorbell_motion", "unknown", {}, "Motion"]]);
dev("Garage Outlet", "garage", [["switch.garage_outlet", "off", { device_class: "outlet" }], ["switch.garage_outlet_led", "on", {}, "LED", "config"], ["number.garage_outlet_turn_off_in", "120", { min: 0, max: 600, unit_of_measurement: "min" }, "Turn off in"], ["sensor.garage_outlet_signal_level", "2", {}, "Signal level", "diagnostic"]]);
dev("CP HOME", "garage", [["sensor.cph50_charging_status", "Charging", {}, "Charging Status"], ["sensor.cph50_power_output", "9.17", { device_class: "power", unit_of_measurement: "kW", state_class: "measurement" }, "Power Output"], ["sensor.cph50_energy_output", "17.52", { device_class: "energy", unit_of_measurement: "kWh" }, "Energy Output"], ["sensor.cph50_miles_added", "76.22", { unit_of_measurement: "mi" }, "Miles Added"], ["sensor.cph50_charge_cost", "1.32", { unit_of_measurement: "USD" }, "Charge Cost"], ["sensor.cph50_charging_time", "6890", { unit_of_measurement: "s" }, "Charging Time"], ["sensor.cph50_charging_cable", "Plugged In", {}, "Charging Cable"], ["sensor.cph50_charger_state", "In Use", {}, "Charger State"], ["button.cph50_start_charging", "unknown", {}, "Start Charging"], ["button.cph50_stop_charging", "unknown", {}, "Stop Charging"], ["select.cph50_charging_amperage_limit", "40", { options: ["16", "24", "32", "40", "48"] }, "Charging Amperage Limit"], ["switch.cph50_charging_schedule", "off", {}, "Charging Schedule"]]);
govee("Garage Light Left", "garage", true, 255); govee("Garage Light Right", "garage", true, 255);
dev("Garage camera", "garage", [["camera.garage_camera", "streaming", {}], ["event.garage_camera_motion", "unknown", {}, "Motion"]]);
dev("Kitchen Camera", "kitchen", [["camera.kitchen_camera_live_view", "idle", {}, "Live view"], ["switch.kitchen_camera", "on", {}], ["switch.kitchen_camera_motion_detection", "on", {}, "Motion detection"], ["switch.kitchen_camera_led", "on", {}, "LED"], ["button.kitchen_camera_pan_left", "unknown", {}, "Pan left"], ["button.kitchen_camera_pan_right", "unknown", {}, "Pan right"], ["sensor.kitchen_camera_signal_level", "4", {}, "Signal level"]]);
dev("Bannister Lights", "landing", [["switch.bannister_lights_power_switch", "off", {}, "Power Switch"], ["sensor.bannister_lights_status", "Available", {}, "Status"], ["button.bannister_lights_request", "unknown", {}, "Request Platform API State"]]);
dev("Backyard camera", "backyard", [["camera.backyard_camera", "streaming", {}], ["event.backyard_camera_motion", "unknown", {}, "Motion"]]);

function printer(name: string, status: string, progress: number, task: string, trays: [string, string][]) {
  const k = name.toLowerCase(), run = status === "running";
  dev(name, "printing_room", [[`sensor.${k}_print_status`, status, {}, "Print status"], [`sensor.${k}_print_progress`, String(progress), { unit_of_measurement: "%" }, "Print progress"], [`sensor.${k}_remaining_time`, run ? "1.4" : "0", { unit_of_measurement: "h", device_class: "duration" }, "Remaining time"],
    [`sensor.${k}_current_layer`, run ? "164" : "43", {}, "Current layer"], [`sensor.${k}_total_layer_count`, run ? "265" : "43", {}, "Total layer count"], [`sensor.${k}_nozzle_temperature`, run ? "255" : "24", T("°C"), "Nozzle temperature"], [`sensor.${k}_bed_temperature`, run ? "70" : "21", T("°C"), "Bed temperature"],
    [`sensor.${k}_task_name`, task, {}, "Task name"], [`sensor.${k}_current_stage`, run ? "printing" : "idle", {}, "Current stage"], [`sensor.${k}_speed_profile`, "standard", {}, "Speed profile"], [`image.${k}_cover_image`, ago(60), {}, "Cover image"], [`camera.${k}_camera`, "streaming", {}, "Camera"],
    [`light.${k}_chamber_light`, "on", { supported_color_modes: ["onoff"] }, "Chamber light"], [`binary_sensor.${k}_print_error`, "off", { device_class: "problem" }, "Print error"], [`binary_sensor.${k}_hms_errors`, "off", { device_class: "problem" }, "HMS errors"], [`binary_sensor.${k}_online`, "on", { device_class: "running" }, "Online"],
    [`sensor.${k}_ip_address`, "192.168.0.118", {}, "IP address"], [`sensor.${k}_wifi_signal`, "-56", { device_class: "signal_strength" }, "Wi-Fi signal"], [`sensor.${k}_nozzle_size`, "0.4", {}, "Nozzle size"], [`sensor.${k}_aux_fan_speed`, "0", { unit_of_measurement: "%" }, "Aux fan speed"], [`sensor.${k}_total_usage`, "284.66", { unit_of_measurement: "h" }, "Total usage"], [`switch.${k}_enable_camera`, "on", {}, "Camera"]]);
  dev(`${name}_AMS`, "printing_room", [...trays.map(([n, color], i) => [`sensor.${k}_ams_tray_${i + 1}`, n, { color, name: n, type: n.split(" ")[1] || "", empty: n === "Empty", active: run && i === 0 }, `Tray ${i + 1}`] as Row), [`sensor.${k}_ams_humidity`, "37", H, "Humidity"], [`sensor.${k}_ams_temperature`, "25.7", T("°C"), "Temperature"], [`binary_sensor.${k}_ams_active`, run ? "on" : "off", { device_class: "running" }, "Active"]]);
}
printer("X1C", "running", 62, "meridian-case-tub", [["Bambu PETG Translucent", "#00000000"], ["Bambu PLA Basic", "#F5F1E8FF"], ["Bambu TPU for AMS", "#1F6FD1FF"], ["Bambu PLA Matte", "#C12E1FFF"]]);
printer("P1S", "finish", 100, "meridian-wall-bracket", [["Bambu PETG Translucent", "#E8A23BFF"], ["Empty", "#00000000"], ["Bambu PLA Basic", "#161616FF"], ["Bambu PLA Basic", "#3FA34DFF"]]);
dev("Office Sensor", "printing_room", [["sensor.office_sensor_room_temperature", "68", T(), "Room temperature"], ["sensor.office_sensor_room_humidity", "54", H, "Room humidity"]]);
govee("Govee Floor Lamp", "server_room", false, 0, [], 5);
dev("Messier", "server_room", [["sensor.messier_active_clients", "1", {}, "Active clients"]]);
dev("Omada ER605", "server_room", [["sensor.omada_external_ip", "203.0.113.7", {}, "External IP"]]);
govee("DreamView T1", "guest_bedroom", false, 0, [], 6);
dev("NotAFireStick", "guest_bedroom", [["media_player.notafirestick", "idle", { friendly_name: "NotAFireStick", supported_features: 21389 }]]);
loose("media_player.chromecast", "off", { friendly_name: "Chromecast", supported_features: MP });

loose("scene.evening", ago(200), { friendly_name: "Evening", icon: "mdi:weather-sunset" }); loose("scene.movie", ago(1500), { friendly_name: "Movie", icon: "mdi:movie-open" });
loose("scene.bright", "unknown", { friendly_name: "Bright", icon: "mdi:brightness-7" }); loose("scene.bedroom_wind_down", "unknown", { friendly_name: "Bedroom wind down", icon: "mdi:bed-clock" });
loose("script.goodnight", "off", { friendly_name: "Goodnight", icon: "mdi:bed", last_triggered: ago(1200) }); loose("script.leaving_home", "off", { friendly_name: "Leaving home", icon: "mdi:home-export-outline" });
loose("person.sam", "home", { friendly_name: "Sam" });
loose("weather.home", "partlycloudy", { friendly_name: "Home", temperature: 50, temperature_unit: "°F", humidity: 77, wind_speed: 6, wind_speed_unit: "mph", pressure: 30.1, pressure_unit: "inHg", supported_features: 3 });
loose("sun.sun", new Date().getHours() >= 7 && new Date().getHours() < 17 ? "above_horizon" : "below_horizon", { friendly_name: "Sun", next_rising: new Date(Date.now() + 8 * 3600e3).toISOString(), next_setting: new Date(Date.now() + 17 * 3600e3).toISOString() });
loose("todo.shopping_list", "3", { friendly_name: "Shopping list", supported_features: 15 });
loose("update.home_assistant_core_update", "on", { friendly_name: "Home Assistant Core Update", installed_version: "2026.11.1", latest_version: "2026.11.2", supported_features: 1 });
loose("update.bambu_lab_update", "on", { friendly_name: "Bambu Lab update", installed_version: "2.2.1", latest_version: "2.2.3", supported_features: 1 });
loose("update.piper_update", "off", { friendly_name: "Piper Update", installed_version: "2.5.2", latest_version: "2.5.2" });
loose("sensor.tab_s11_battery_level", "14", { friendly_name: "Tab S11 Battery level", device_class: "battery", unit_of_measurement: "%" });
loose("sensor.backup_last_successful_automatic_backup", ago(300), { friendly_name: "Backup Last successful automatic backup", device_class: "timestamp" });
let todo = [
  { uid: "1", summary: "Oat milk", status: "needs_action" }, { uid: "2", summary: "Coffee beans", status: "needs_action" },
  { uid: "3", summary: "PETG filament, black", status: "needs_action" }, { uid: "4", summary: "Cat food", status: "completed" },
];

const DASH = {
  views: [{
    title: "Home", type: "sections", sections: [
      { type: "grid", cards: [
        { type: "heading", heading: "Media", icon: "mdi:television" },
        { type: "media-control", entity: "media_player.shield_2" },
        { type: "light", entity: "light.sitting_room_lights" },
        { type: "heading", heading: "Car charger", icon: "mdi:ev-station" },
        { type: "sensor", graph: "line", entity: "sensor.cph50_power_output" },
        { type: "tile", entity: "sensor.cph50_miles_added" }, { type: "tile", entity: "button.cph50_start_charging" },
      ] },
      { type: "grid", cards: [
        { type: "heading", heading: "Heating", icon: "mdi:hvac" },
        { type: "weather-forecast", entity: "weather.home", show_forecast: true },
        { type: "thermostat", entity: "climate.hall_thermostat" },
        { type: "sensor", graph: "line", entity: "sensor.hall_thermostat_indoor_temperature", name: "Hall temp" },
        { type: "gauge", entity: "sensor.x1c_print_progress" },
      ] },
      { type: "grid", cards: [
        { type: "heading", heading: "Office radar" },
        { type: "entities", title: "Controls", entities: ["number.garage_outlet_turn_off_in", "select.poopbot_globe_light", { entity: "binary_sensor.x1c_online", name: "Occupied" }, "switch.garage_outlet"] },
        { type: "history-graph", title: "Occupancy", entities: [{ entity: "binary_sensor.x1c_online" }], hours_to_show: 24 },
        { type: "custom:advanced-camera-card", cameras: [{ camera_entity: "camera.front_door_doorbell" }] },
      ] },
    ],
  }],
};

export function demoStart() {
  const areas = [["living_room", "Living room", "mdi:sofa"], ["kitchen", "Kitchen", "mdi:countertop"], ["bedroom", "Bedroom", "mdi:bed"], ["den", "Den", "mdi:desk"], ["landing", "Landing", "mdi:stairs"], ["front_porch", "Front porch", "mdi:door"], ["garage", "Garage", "mdi:garage"], ["printing_room", "Printing room", "mdi:printer-3d"], ["server_room", "Server room", "mdi:server"], ["backyard", "Backyard", "mdi:tree"]]
    .concat([["guest_bedroom", "Guest bedroom", "mdi:bed-outline"]]).map(([area_id, name, icon]) => ({ area_id, name, icon, floor_id: ["bedroom", "landing", "printing_room", "server_room", "guest_bedroom"].includes(area_id) ? "up" : area_id === "living_room" ? null : "down" }));
  Object.entries(PLATFORMS).forEach(([k, v]) => { if (reg[k]) reg[k].platform = v; });
  useStore.setState({
    demo: true, status: "ready", hassUrl: "",
    states: Object.fromEntries(list.map(([e]) => [e.entity_id, e])),
    registry: reg, devices: devs,
    areas: areas.sort((a, b) => a.name.localeCompare(b.name)),
    floors: [{ floor_id: "up", name: "Second floor", level: 1 }, { floor_id: "down", name: "First floor", level: 0 }],
    config: { location_name: "Demo home", version: "demo", unit_system: { temperature: "°F" } },
    user: { name: "Sam", is_admin: true },
    notifications: [{ notification_id: "demo", title: "Demo mode", message: "This is sample data. Nothing you tap reaches a real home.", created_at: now() }],
    dashboards: [{ id: "general", title: "General", url_path: "dashboard-general", icon: "mdi:home-automation", mode: "storage" }],
  });
  try { const p = localStorage.getItem("meridian-web"); if (p) useStore.setState({ prefs: { ...useStore.getState().prefs, ...JSON.parse(p) } }); } catch { /* ignore */ }
  const q = new URLSearchParams(location.search);   // ?demo&theme=light&info=light.x for screenshots
  if (q.get("theme")) useStore.setState({ prefs: { ...useStore.getState().prefs, theme: q.get("theme") as any, accent: q.get("accent") || useStore.getState().prefs.accent } });
  if (q.get("info")) useStore.setState({ moreInfo: q.get("info") });
  if (q.get("device")) useStore.setState({ deviceSheet: q.get("device") });
  if (!useStore.getState().prefs.bins) { const iso = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }; useStore.setState({ prefs: { ...useStore.getState().prefs, bins: [{ id: "a", name: "Trash", color: "grey", every: 1, anchor: iso(1) }, { id: "b", name: "Recycling", color: "blue", every: 2, anchor: iso(1) }, { id: "c", name: "Yard debris", color: "green", every: 2, anchor: iso(8) }] } }); }
  if (!useStore.getState().prefs.favorites.length) useStore.setState({ prefs: { ...useStore.getState().prefs, favorites: [] } });
}

function patch(id: string, state?: string, attrs: Record<string, any> = {}) {
  const s = useStore.getState().states, e = s[id];
  if (!e) return;
  useStore.setState({ states: { ...s, [id]: { ...e, state: state ?? e.state, attributes: { ...e.attributes, ...attrs }, last_changed: state && state !== e.state ? now() : e.last_changed, last_updated: now() } } });
}

export async function demoCall(domain: string, service: string, data: Record<string, any>, target?: Record<string, any>) {
  const ids: string[] = [target?.entity_id ?? data.entity_id].flat().filter(Boolean);
  await new Promise((r) => setTimeout(r, 120));
  for (const id of ids) {
    const e = useStore.getState().states[id]; if (!e) continue;
    const on = !["off", "closed", "locked", "idle", "docked"].includes(e.state);
    const d = id.split(".")[0];
    if (domain === "todo") {
      if (service === "add_item") todo = [...todo, { uid: String(Date.now()), summary: data.item, status: "needs_action" }];
      if (service === "update_item") todo = todo.map((t) => (t.uid === data.item || t.summary === data.item ? { ...t, status: data.status ?? t.status } : t));
      if (service === "remove_item") todo = todo.filter((t) => ![data.item].flat().includes(t.uid));
      patch(id, String(todo.filter((t) => t.status === "needs_action").length));
    } else if (service === "toggle") {
      if (d === "cover") patch(id, on ? "closed" : "open", e.attributes.current_position != null ? { current_position: on ? 0 : 100 } : {});
      else patch(id, on ? "off" : "on");
    } else if (service === "turn_on") {
      const a: Record<string, any> = {};
      if (data.brightness_pct != null) a.brightness = Math.round((data.brightness_pct / 100) * 255);
      if (data.color_temp_kelvin) { a.color_temp_kelvin = data.color_temp_kelvin; a.color_mode = "color_temp"; }
      if (data.rgb_color) { a.rgb_color = data.rgb_color; a.color_mode = "rgb"; }
      if (data.effect) a.effect = data.effect;
      patch(id, d === "scene" ? now() : d === "media_player" ? "idle" : "on", a);
    } else if (service === "turn_off") patch(id, "off");
    else if (service === "press") patch(id, now());
    else if (service === "lock") patch(id, "locked"); else if (service === "unlock") patch(id, "unlocked");
    else if (service === "open_cover") patch(id, "open", e.attributes.current_position != null ? { current_position: 100 } : {});
    else if (service === "close_cover") patch(id, "closed", e.attributes.current_position != null ? { current_position: 0 } : {});
    else if (service === "set_cover_position") patch(id, data.position > 0 ? "open" : "closed", { current_position: data.position });
    else if (service === "set_temperature") patch(id, undefined, { temperature: data.temperature });
    else if (service === "set_hvac_mode") patch(id, data.hvac_mode, { hvac_action: data.hvac_mode === "off" ? "off" : data.hvac_mode === "cool" ? "cooling" : "heating" });
    else if (service === "set_fan_mode") patch(id, undefined, { fan_mode: data.fan_mode });
    else if (service === "set_preset_mode") patch(id, undefined, { preset_mode: data.preset_mode });
    else if (service === "set_percentage") patch(id, data.percentage > 0 ? "on" : "off", { percentage: data.percentage });
    else if (service === "set_humidity") patch(id, undefined, { humidity: data.humidity });
    else if (service === "set_mode") patch(id, undefined, { mode: data.mode });
    else if (service === "volume_set") patch(id, undefined, { volume_level: data.volume_level });
    else if (service === "volume_mute") patch(id, undefined, { is_volume_muted: data.is_volume_muted });
    else if (service === "media_play_pause") patch(id, e.state === "playing" ? "paused" : "playing");
    else if (service === "media_play") patch(id, "playing"); else if (service === "media_pause") patch(id, "paused");
    else if (service === "select_source") patch(id, undefined, { source: data.source });
    else if (service === "select_option") patch(id, data.option);
    else if (service === "set_value") patch(id, String(data.value));
    else if (service === "start") patch(id, d === "timer" ? "active" : "cleaning"); else if (service === "return_to_base") patch(id, "docked");
    else if (service === "cancel" || service === "finish") patch(id, "idle");
    else if (service === "trigger") patch(id, undefined, { last_triggered: now() });
  }
}

export async function demoWs(msg: Record<string, any>): Promise<any> {
  await new Promise((r) => setTimeout(r, 150));
  const states = useStore.getState().states;
  if (msg.type === "history/history_during_period") {
    const out: Record<string, any[]> = {};
    const start = Date.parse(msg.start_time), end = msg.end_time ? Date.parse(msg.end_time) : Date.now();
    for (const id of msg.entity_ids as string[]) {
      const e = states[id]; if (!e) continue;
      const num = Number(e.state), pts: any[] = [];
      if (!isNaN(num) && e.state !== "") {
        let seed = id.length * 7.3;
        for (let i = 0; i <= 96; i++) { const t = start + ((end - start) * i) / 96; seed += 0.21; pts.push({ s: String(+(num * (1 + 0.06 * Math.sin(seed) + 0.03 * Math.sin(seed * 3.7))).toFixed(2)), lu: t / 1000 }); }
        pts[pts.length - 1].s = e.state;
      } else {
        const alt = ["on", "off"].includes(e.state) ? (e.state === "on" ? "off" : "on") : e.state === "playing" ? "idle" : e.state === "locked" ? "unlocked" : e.state === "closed" ? "open" : "off";
        const cuts = [0, 0.18, 0.31, 0.55, 0.6, 0.83];
        cuts.forEach((c, i) => pts.push({ s: (cuts.length - i) % 2 === 1 ? e.state : alt, lu: (start + (end - start) * c) / 1000 }));
      }
      out[id] = pts;
    }
    return out;
  }
  if (msg.type === "logbook/get_events") {
    const ids: string[] = msg.entity_ids || Object.keys(states).filter((i) => /^(light|lock|cover|media_player|binary_sensor|climate|person|scene|automation)\./.test(i));
    return ids.flatMap((id, i) => [
      { when: Date.now() / 1000 - (i * 977 + 300) % 80000, name: states[id]?.attributes.friendly_name, entity_id: id, state: states[id]?.state },
      { when: Date.now() / 1000 - (i * 3571 + 9000) % 86000, name: states[id]?.attributes.friendly_name, entity_id: id, state: ["on", "off"].includes(states[id]?.state) ? (states[id].state === "on" ? "off" : "on") : states[id]?.state },
    ]).sort((a, b) => b.when - a.when);
  }
  if (msg.type === "weather/subscribe_forecast") {
    const conds = ["rainy", "cloudy", "partlycloudy", "sunny", "rainy", "pouring", "cloudy"];
    return { type: msg.forecast_type, forecast: conds.map((condition, i) => ({ datetime: new Date(Date.now() + i * 86400e3).toISOString(), condition, temperature: 52 - i + (i % 3) * 2, templow: 41 - (i % 2) * 2, precipitation_probability: [80, 40, 20, 5, 70, 90, 30][i] })) };
  }
  if (msg.type === "todo/item/list") return { items: todo };
  if (msg.type === "camera/capabilities") return { frontend_stream_types: [] };
  if (msg.type === "lovelace/config") return DASH;
  if (msg.type === "lovelace/dashboards/list") return useStore.getState().dashboards;
  return null;
}
