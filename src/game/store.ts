import { eq, lt, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { BOOTSTRAP_SQL, games } from "@/db/schema";
import { act, dueAt, newGame, tick, view, type Action, type State, type View } from "./engine";

/**
 * Games are saved in Postgres when DATABASE_URL is set. Without it they live in
 * this server's memory, which is all a single free instance needs.
 */
const useDb = !!process.env.DATABASE_URL;

interface Row { state: State; version: number; dueAt: number; at: number }
const g = globalThis as typeof globalThis & { __blueKeep?: Map<string, Row> };
const memory = (g.__blueKeep ??= new Map());

// The table creates itself, so a new database needs no migration step. The promise is
// cached so concurrent requests share one bootstrap rather than racing each other.
let ready: Promise<unknown> | null = null;
async function database() {
  const { getDb } = await import("@/db");
  const db = getDb();
  // one statement at a time: a driver is free to prepare a batch, and a prepared
  // statement cannot carry more than one command
  ready ??= (async () => {
    for (const statement of BOOTSTRAP_SQL.split(";").map((s) => s.trim()).filter(Boolean)) {
      await db.execute(sql.raw(statement));
    }
  })().catch((e: unknown) => {
    ready = null;
    console.error("games table bootstrap failed", e);
    throw e;
  });
  await ready;
  return db;
}

async function insert(code: string, state: State) {
  if (useDb) {
    const db = await database();
    const row = await db
      .insert(games)
      .values({ code, state, dueAt: new Date(dueAt(state)) })
      .onConflictDoNothing()
      .returning({ code: games.code });
    return row.length > 0;
  }
  if (memory.has(code)) return false;
  memory.set(code, { state, version: 1, dueAt: dueAt(state), at: Date.now() });
  return true;
}

// Sweeping the table on every game creation is a write per join for no reason; once a
// minute is plenty for a two-day cutoff.
const CLEAN_EVERY = 60_000;
let lastClean = 0;
async function cleanUp() {
  if (Date.now() - lastClean < CLEAN_EVERY) return;
  lastClean = Date.now();
  if (useDb) {
    const db = await database();
    await db.delete(games).where(lt(games.updatedAt, sql`now() - interval '2 days'`));
    return;
  }
  for (const [code, row] of memory) if (Date.now() - row.at > 6 * 3600_000) memory.delete(code);
}

const LETTERS = "BCDFGHJKLMNPQRSTVWXZ";
const newCode = () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join("");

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

/**
 * Applies a change and reports whether anything happened. Comparing the serialised
 * state is the one check that cannot miss a mutation anywhere in the rules, and since
 * polling no longer comes through here it only runs on real actions.
 */
function change(s: State, token: string, action: Action | null) {
  const before = JSON.stringify(s);
  if (action) act(s, token, action);
  else tick(s, Date.now());
  return JSON.stringify(s) !== before;
}

/** Reads a game, letting bots move when due. Returns "same" if the caller is up to date. */
export async function readGame(code: string, token: string, known: number): Promise<View | "same" | null> {
  const now = Date.now();
  if (useDb) {
    const db = await database();
    // The poll path only needs the two scheduling columns: `state` is read when the
    // caller is behind or when someone is due to move.
    const [row] = await db.select({ version: games.version, dueAt: games.dueAt }).from(games).where(eq(games.code, code));
    if (!row) return null;
    if (row.dueAt.getTime() <= now) return mutate(code, token, null);
    if (row.version === known) return "same";
    const [full] = await db.select().from(games).where(eq(games.code, code));
    return full ? view(full.state, token, full.version) : null;
  }
  const row = memory.get(code);
  if (!row) return null;
  if (row.dueAt <= now) return mutate(code, token, null);
  return row.version === known ? "same" : view(row.state, token, row.version);
}

/** All writes go through a row lock so simultaneous players never overwrite each other. */
export async function mutate(code: string, token: string, action: Action | null): Promise<View | null> {
  if (!useDb) {
    const row = memory.get(code);
    if (!row) return null;
    const changed = change(row.state, token, action);
    const next = dueAt(row.state);
    if (changed || row.dueAt !== next) {
      if (changed) row.version++;
      row.dueAt = next;
      row.at = Date.now();
    }
    return view(row.state, token, row.version);
  }
  const db = await database();
  return db.transaction(async (tx) => {
    const [row] = await tx.select().from(games).where(eq(games.code, code)).for("update");
    if (!row) return null;
    const changed = change(row.state, token, action);
    const next = dueAt(row.state);
    const version = changed ? row.version + 1 : row.version;
    // A row written by an older deploy can carry a stale due_at; correct it once rather
    // than taking a lock on every poll for the rest of the game.
    if (changed || row.dueAt.getTime() !== next) {
      await tx.update(games).set({ state: row.state, version, dueAt: new Date(next), updatedAt: new Date() }).where(eq(games.code, code));
    }
    return view(row.state, token, version);
  });
}
