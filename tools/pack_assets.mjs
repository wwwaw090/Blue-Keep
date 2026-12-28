// Packs public/art, public/audio and the font into text files that survive any upload.
// Run after changing art or sound:  node tools/pack_assets.mjs
import fs from "node:fs";
import path from "node:path";

const SIZE = 240_000;
fs.rmSync("asset-pack", { recursive: true, force: true });
fs.mkdirSync("asset-pack");
let parts = [], size = 0, n = 0;
const flush = () => {
  if (!parts.length) return;
  fs.writeFileSync(`asset-pack/pack-${String(++n).padStart(2, "0")}.json`, JSON.stringify(parts, null, 1));
  parts = []; size = 0;
};
for (const dir of ["art", "audio", "fonts"])
  for (const f of fs.readdirSync(path.join("public", dir)).sort()) {
    if (!/\.(png|mp3|ttf)$/.test(f)) continue;
    const data = fs.readFileSync(path.join("public", dir, f)).toString("base64");
    const total = Math.ceil(data.length / SIZE);
    for (let i = 0; i < total; i++) {
      const chunk = data.slice(i * SIZE, (i + 1) * SIZE);
      if (size + chunk.length > SIZE) flush();
      parts.push({ file: `${dir}/${f}`, part: i, total, data: chunk });
      size += chunk.length;
    }
  }
flush();
console.log(`${n} packs written`);
