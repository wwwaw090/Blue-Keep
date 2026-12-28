import { eq, lt, sql } from "drizzle-orm";
import { games } from "@/db/schema";
import { act, newGame, tick, view, type Action, type State, type View } from "./engine";

/**
 * Games are saved in Postgres when DATABASE_URL is set. Without it they live in
 * this server's memory, which is all a single free instance needs.
 */
const useDb = !!process.env.DATABASE_URL;

interface Row { state: State; version: number; at: number }
const g = globalThis as typeof globalThis & { __blueKeep?: Map<string, Row> };
const memory = (g.__blueKeep ??= new Map());

// The table creates itself, so a new database needs no migration step.
let ready: Promise<unknown> | null = null;
async function database() {
  const { db } = await import("@/db");
  ready ??= db
    .execute(sql`
      create table if not exists games (
        code text primary key,
        state jsonb not null,
        version integer not null default 1,
        updated_at timestamptz not null default now()
      );
      create index if not exists games_updated_at_idx on games (updated_at);`)
    .catch((e: unknown) => {
      ready = null;
      throw e;
    });
  await ready;
  return db;
}

async function insert(code: string, state: State) {
  if (useDb) {
    const db = await database();
    return (await db.insert(games).values({ code, state }).onConflictDoNothing().returning({ code: games.code })).length > 0;
  }
  if (memory.has(code)) return false;
  memory.set(code, { state, version: 1, at: Date.now() });
  return true;
}

async function cleanUp() {
  if (useDb) {
    const db = await database();
    await db.delete(games).where(lt(games.updatedAt, sql`now() - interval '2 days'`));
    return;
  }
  for (const [code, row] of memory) if (Date.now() - row.at > 6 * 3600_000) memory.delete(code);
}

const LETTERS = "BCDFGHJKLMNPQRSTVWXZ";
const newCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join("");

export async function createGame(token: string, solo: boolean): Promise<View> {
  await cleanUp();
  for (let i = 0; i < 20; i++) {
    const code = newCode();
    const state = newGame(code);
    act(state, token, { t: "join" });
    if (solo) {
      act(state, token, { t: "bot", hero: 1 });
      act(state, token, { t: "bot", hero: 2 });
    }
    if (await insert(code, state)) return view(state, token, 1);
  }
  throw new Error("No free game code");
}

/** Applies a change and reports whether anything happened. */
function change(s: State, token: string, action: Action | null) {
  const before = JSON.stringify(s);
  if (action) act(s, token, action);
  else tick(s, Date.now());
  return JSON.stringify(s) !== before;
}

/** Reads a game, letting bots move when due. Returns "same" if the caller is up to date. */
export async function readGame(code: string, token: string, known: number): Promise<View | "same" | null> {
  let row: { state: State; version: number } | undefined;
  if (useDb) {
    const db = await database();
    [row] = await db.select().from(games).where(eq(games.code, code));
  } else row = memory.get(code);
  if (!row) return null;
  // probe on a copy: the real move happens under the lock in mutate()
  if (tick(structuredClone(row.state), Date.now())) return mutate(code, token, null);
  return row.version === known ? "same" : view(row.state, token, row.version);
}

/** All writes go through a row lock so simultaneous players never overwrite each other. */
export async function mutate(code: string, token: string, action: Action | null): Promise<View | null> {
  if (!useDb) {
    const row = memory.get(code);
    if (!row) return null;
    if (change(row.state, token, action)) { row.version++; row.at = Date.now(); }
    return view(row.state, token, row.version);
  }
  const db = await database();
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(games).where(eq(games.code, code)).for("update");
    if (!row) return null;
    if (!change(row.state, token, action)) return view(row.state, token, row.version);
    const version = row.version + 1;
    await tx.update(games).set({ state: row.state, version, updatedAt: new Date() }).where(eq(games.code, code));
    return view(row.state, token, version);
  });
}

export const validToken = (t: unknown): t is string => typeof t === "string" && /^[a-z0-9]{16,64}$/.test(t);
