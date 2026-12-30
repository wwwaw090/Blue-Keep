import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

/**
 * Liveness by default: if this route answers, the process is up, so Render should not
 * recycle an instance because Postgres blinked. `?deep=1` is the readiness check — it
 * proves the pool works and the games table is there — and is the one allowed to 503.
 */
export async function GET(req: Request) {
  const deep = new URL(req.url).searchParams.get("deep") === "1";
  // Render sets RENDER_GIT_COMMIT when it builds, so this says which commit is actually live
  const build = process.env.build || process.env.RENDER_GIT_COMMIT?.slice(0, 7) || null;
  if (!process.env.DATABASE_URL) return Response.json({ ok: true, storage: "memory", build });

  try {
    const { getDb } = await import("@/db");
    await getDb().execute(deep ? sql`select 1 from games limit 1` : sql`select 1`);
    return Response.json({ ok: true, storage: "postgres", build });
  } catch (e) {
    console.error("health check failed", e);
    if (deep) return Response.json({ ok: false, storage: "postgres", build }, { status: 503 });
    return Response.json({ ok: true, storage: "postgres", database: "down", build });
  }
}
