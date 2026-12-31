import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

/**
 * Restores any art, audio or font missing from public/ out of the text packs. Existing
 * files are kept, and every restored file is checked against the hash recorded by
 * `node tools/pack_assets.mjs`, so a truncated pack fails loudly instead of half-working.
 */
function unpackAssets() {
  const packs = path.join(process.cwd(), "asset-pack");
  if (!fs.existsSync(packs)) return;

  const files = new Map<string, { parts: string[]; hash: string }>();
  for (const name of fs.readdirSync(packs).filter((f) => f.endsWith(".json"))) {
    const parts: { file: string; part: number; total: number; data: string; hash: string }[] = JSON.parse(
      fs.readFileSync(path.join(packs, name), "utf8"),
    );
    for (const p of parts) {
      const entry = files.get(p.file) ?? { parts: Array<string>(p.total).fill(""), hash: p.hash };
      entry.parts[p.part] = p.data;
      entry.hash = p.hash;
      files.set(p.file, entry);
    }
  }

  for (const [file, { parts, hash }] of files) {
    const out = path.join(process.cwd(), "public", file);
    if (fs.existsSync(out)) continue;
    if (parts.includes("")) throw new Error(`asset-pack is incomplete: ${file}. Upload every file in asset-pack/.`);
    const bytes = Buffer.from(parts.join(""), "base64");
    const got = crypto.createHash("sha256").update(bytes).digest("hex");
    if (got !== hash) throw new Error(`asset-pack is corrupt: ${file} (run "npm run assets" to rebuild the packs)`);
    try {
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, bytes);
    } catch (e) {
      throw new Error(
        `could not restore ${file} into public/: the filesystem is read-only. Ship public/ with the build, or make it writable. (${String(e)})`,
      );
    }
  }
}

try {
  unpackAssets();
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  throw e;
}

// Art and audio never change name between deploys, so this is a long-but-not-eternal
// cache. Replacing a sprite? Give it a new name or expect up to a week of stale copies.
const CACHE = "public, max-age=604800, stale-while-revalidate=86400";

const nextConfig: NextConfig = {
  // baked in at build time so /api/health can say which commit a deploy is actually running
  env: { build: (process.env.RENDER_GIT_COMMIT ?? "").slice(0, 7) },
  async headers() {
    return [
      { source: "/art/:path*", headers: [{ key: "Cache-Control", value: CACHE }] },
      { source: "/audio/:path*", headers: [{ key: "Cache-Control", value: CACHE }] },
      { source: "/fonts/:path*", headers: [{ key: "Cache-Control", value: CACHE }] },
    ];
  },
};

export default nextConfig;
