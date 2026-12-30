import { describe, expect, it } from "vitest";
import { DIRS, THRONE, TOWERS, act, flagsOf, isOpen, needOf, newGame, reach, tick, type State } from "./engine";

const step = (i: number, k: number) => {
  const x = (i % 9) + DIRS[k].dx, y = Math.floor(i / 9) + DIRS[k].dy;
  return x < 0 || y < 0 || x > 8 || y > 6 ? -1 : y * 9 + x;
};

const HOST = "a".repeat(16);

/** a lobby with one human seat and `bots` bots, started and ready to play */
function scramble(bots: number): State {
  const s = newGame("BOTS");
  act(s, HOST, { t: "join" });
  for (let h = 1; h <= bots; h++) act(s, HOST, { t: "bot", hero: h });
  act(s, HOST, { t: "start" });
  return s;
}

/** drives the clock forward with tick() only, exactly as the poll loop does */
function play(s: State, maxTicks = 200_000) {
  let now = 0;
  let ticks = 0;
  let stranded = 0;
  while (s.phase !== "over" && ticks++ < maxTicks) {
    if (s.phase === "roll" && reach(s, s.turn, 12).dist.size === 0) stranded++;
    // nobody may be walled in with nowhere to walk
    expect(s.steps).toBeGreaterThanOrEqual(0);
    // a tower or the throne may never end up sealed behind four walls
    for (const goal of [...TOWERS, THRONE]) {
      const sides = DIRS.map((_, k) => step(goal, k)).filter((j) => j >= 0);
      if (sides.every((j) => s.cells[j])) {
        expect(DIRS.some((_, k) => isOpen(s.cells, goal, k))).toBe(true);
      }
    }
    expect(s.players.every((p) => p.pos >= 0 && p.pos < 63)).toBe(true);
    expect(s.players.every((p) => p.gem >= 0 && p.key >= 0 && p.sword >= 0)).toBe(true);
    now = Math.max(now, s.busy) + 600;
    tick(s, now);
    expect(s.phase !== "draft" || s.draft !== null).toBe(true);
  }
  return { ticks, stranded };
}

describe("bots play legal, finite games", () => {
  it("finishes every game", () => {
    const rounds: number[] = [];
    let stranded = 0;
    for (let g = 0; g < 20; g++) {
      const s = scramble(3);
      stranded += play(s).stranded;
      expect(s.phase).toBe("over");
      expect(s.winner).toBeGreaterThanOrEqual(0);
      expect(flagsOf(s, s.winner)).toBeGreaterThanOrEqual(needOf(s));
      rounds.push(s.round);
    }
    expect(stranded).toBe(0);
    expect(rounds.length).toBe(20);
  });

  it("captures towers, not just the throne", () => {
    let captured = 0;
    for (let g = 0; g < 10; g++) {
      const s = scramble(3);
      play(s);
      captured += TOWERS.filter((i) => (s.cells[i]?.flag ?? -1) >= 0).length;
    }
    expect(captured).toBeGreaterThan(0);
  });

  it("plays a two-player game too", () => {
    const s = scramble(1);
    play(s);
    expect(s.phase).toBe("over");
  });
});
