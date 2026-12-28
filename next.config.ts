import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

/** Restores any art, audio or font missing from public/ out of the text packs. Existing files are kept. */
function unpackAssets() {
  const packs = path.join(process.cwd(), "asset-pack");
  if (!fs.existsSync(packs)) return;
  const files = new Map<string, string[]>();
  for (const name of fs.readdirSync(packs).filter((f) => f.endsWith(".json"))) {
    const parts: { file: string; part: number; total: number; data: string }[] = JSON.parse(fs.readFileSync(path.join(packs, name), "utf8"));
    for (const p of parts) {
      const list = files.get(p.file) ?? Array<string>(p.total).fill("");
      list[p.part] = p.data;
      files.set(p.file, list);
    }
  }
  for (const [file, list] of files) {
    const out = path.join(process.cwd(), "public", file);
    if (fs.existsSync(out)) continue;
    if (list.includes("")) throw new Error(`asset-pack is incomplete: ${file}. Upload every file in asset-pack/.`);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, Buffer.from(list.join(""), "base64"));
  }
}
unpackAssets();

const nextConfig: NextConfig = {};

export default nextConfig;
