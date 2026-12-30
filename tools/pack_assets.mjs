// Packs public/art, public/audio and the font into text files that survive any upload.
// Run after changing art or sound:  npm run assets
//
// Each file records a sha256 of its own bytes; next.config.ts refuses to restore a file
// that does not match, so a half-uploaded pack cannot ship broken sprites.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const SIZE = 240_000; // base64 characters per pack file
const DIRS = ["art", "audio", "fonts"];

const sources = [];
for (const dir of DIRS) {
  const full = path.join("public", dir);
  if (!fs.existsSync(full)) {
    console.error(`public/${dir} is missing. Run "npm run build" once to restore it from the current packs, then edit and pack again.`);
    process.exit(1);
  }
  for (const f of fs.readdirSync(full).sort()) {
    if (!/\.(png|mp3|ttf)$/.test(f)) continue;
    sources.push({ file: `${dir}/${f}`, bytes: fs.readFileSync(path.join(full, f)) });
  }
}
if (!sources.length) {
  console.error("nothing to pack: public/art, public/audio and public/fonts are empty");
  process.exit(1);
}

fs.rmSync("asset-pack", { recursive: true, force: true });
fs.mkdirSync("asset-pack");

let parts = [];
let size = 0;
let n = 0;
const flush = () => {
  if (!parts.length) return;
  fs.writeFileSync(`asset-pack/pack-${String(++n).padStart(2, "0")}.json`, JSON.stringify(parts, null, 1));
  parts = [];
  size = 0;
};

for (const { file, bytes } of sources) {
  const hash = crypto.createHash("sha256").update(bytes).digest("hex");
  const data = bytes.toString("base64");
  const total = Math.ceil(data.length / SIZE) || 1;
  for (let i = 0; i < total; i++) {
    const chunk = data.slice(i * SIZE, (i + 1) * SIZE);
    if (size + chunk.length > SIZE) flush();
    parts.push({ file, part: i, total, data: chunk, hash });
    size += chunk.length;
  }
}
flush();

const bytes = sources.reduce((a, s) => a + s.bytes.length, 0);
console.log(`${n} packs written: ${sources.length} files, ${(bytes / 1048576).toFixed(2)} MB`);
