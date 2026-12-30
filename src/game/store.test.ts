import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGame, mutate, readGame } from "./store";
import type { View } from "./engine";

// The store picks its backend once, at import time, so these cover the in-memory path
// and skip themselves when a database is configured.
const hasDb = !!process.env.DATABASE_URL;

const TOKEN = "c".repeat(16);
const OTHER = "d".repeat(16);

/** advances the clock the way the browser poll does, and returns the newest view */
async function poll(code: string, known: View): Promise<View> {
  vi.advanceTimersByTime(600);
  const next = await readGame(code, TOKEN, known.v);
  return next && next !== "same" ? next : known;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe.skipIf(hasDb)("the in-memory store", () => {
  it("creates a game with the caller seated as host", async () => {
    const view = await createGame(TOKEN, false);
    expect(view.me).toBe(0);
    expect(view.host).toBe(true);
    expect(view.phase).toBe("lobby");
    expect(view.players).toHaveLength(1);
    expect(view.players[0]).not.toHaveProperty("token");
  });

  it("reports an unknown code as missing", async () => {
    expect(await readGame("ZZZZ", TOKEN, 0)).toBeNull();
    expect(await mutate("ZZZZ", TOKEN, { t: "roll" })).toBeNull();
  });

  it("answers 204 while nothing is due and the caller is current", async () => {
    const created = await createGame(TOKEN, true);
    const started = await mutate(created.code, TOKEN, { t: "start" });
    if (!started) throw new Error("expected a view");
    // nobody is due: a bot waits on the animation clock, a human on the turn clock
    expect(await readGame(created.code, TOKEN, started.v)).toBe("same");
    expect(await readGame(created.code, TOKEN, started.v)).toBe("same");
  });

  it("does not bump the version for an action that changes nothing", async () => {
    const created = await createGame(TOKEN, true);
    const started = await mutate(created.code, TOKEN, { t: "start" });
    if (!started) throw new Error("expected a view");

    let view = started;
    for (let i = 0; i < 2000 && view.turn !== view.me; i++) view = await poll(created.code, view);
    expect(view.turn).toBe(view.me);
    expect(view.phase).toBe("roll");

    const rolled = await mutate(created.code, TOKEN, { t: "roll" });
    const again = await mutate(created.code, TOKEN, { t: "roll" }); // no longer the roll phase
    expect(again?.v).toBe(rolled?.v);
    expect(again?.seq).toBe(rolled?.seq);
  });

  it("plays a whole solo game without a client, purely by being polled", async () => {
    const created = await createGame(TOKEN, true);
    const started = await mutate(created.code, TOKEN, { t: "start" });
    if (!started) throw new Error("expected a view");

    let view = started;
    for (let pollCount = 0; pollCount < 40_000 && view.phase !== "over"; pollCount++) {
      view = await poll(created.code, view);
    }
    expect(view.phase).toBe("over");
    expect(view.winner).toBeGreaterThanOrEqual(0);
  });

  it("lets a second player join and keeps both seats", async () => {
    const host = await createGame(TOKEN, false);
    const joined = await mutate(host.code, OTHER, { t: "join" });
    expect(joined?.players).toHaveLength(2);
    expect(joined?.me).toBe(1);
    expect(joined?.host).toBe(false);
    expect(joined?.players[0]).not.toHaveProperty("token");
  });
});
