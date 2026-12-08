// The icon font ships in four formats. Every browser this app supports reads woff2,
// so drop the rest and keep the upload to Home Assistant small.
import { readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const dist = new URL("../dist/", import.meta.url).pathname;
let removed = 0;
for (const f of readdirSync(dist)) {
  if (/\.(eot|ttf)$/.test(f) || /^materialdesignicons-webfont-.*\.woff$/.test(f)) { rmSync(join(dist, f)); removed++; }
}
console.log(`pruned ${removed} legacy font file${removed === 1 ? "" : "s"} from dist/`);
