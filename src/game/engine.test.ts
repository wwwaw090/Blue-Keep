import { describe, expect, it } from "vitest";
import {
  ANY,
  DIRS,
  E,
  H,
  N,
  ROOMS,
  S,
  STARTS,
  THRONE,
  TOWERS,
  W,
  WEST,
  act,
  due,
  dueAt,
  flagsOf,
  isOpen,
  needOf,
  NEVER,
  newGame,
  reach,
  stabilise,
  rotations,
  mayBuild,
  tick,
  wingOf,
  type BoardState,
  type Cell,
  type State,
} from "./engine";

const cell = (r: string, d: number): Cell => ({ r, d, it: [], flag: -1 });

/** a board with only the listed cells built, and a player standing on `at` */
function board(at: number, built: Record<number, Cell>, key = 1): BoardState {
  const cells = Array<Cell | null>(W * H).fill(null);
  for (const [i, c] of Object.entries(built)) cells[Number(i)] = c;
  return { cells, players: [{ pos: at, key }], round: 1, entrances: [at] };
}

const TOKENS = ["a", "b", "c", "d"].map((c) => c.repeat(16));

function started(players = 2): State {
  const s = newGame("TEST");
  for (const t of TOKENS.slice(0, players)) act(s, t, { t: "join" });
  act(s, TOKENS[0], { t: "start" });
  return s;
}

describe("a tower is only reachable through a hallway", () => {
  // 13 is the top tower; 4 is the square directly above it.
  const tower = TOWERS[0];
  const above = tower - W;

  it("cannot be entered from a room whose wall faces it", () => {
    const s = board(above, { [above]: cell("closet", N), [tower]: cell("courtyard", 0) });
    expect(reach(s, 0, 6).dist.has(tower)).toBe(false);
  });

  it("can be entered from a room with a doorway facing it", () => {
    const s = board(above, { [above]: cell("hall", S), [tower]: cell("courtyard", 0) });
    expect(reach(s, 0, 6).dist.has(tower)).toBe(true);
  });

  it("is reachable again once the room is rotated to face it", () => {
    const walled = board(above, { [above]: cell("hall", N), [tower]: cell("courtyard", 0) });
    const open = board(above, { [above]: cell("hall", S), [tower]: cell("courtyard", 0) });
    expect(reach(walled, 0, 6).dist.has(tower)).toBe(false);
    expect(reach(open, 0, 6).dist.has(tower)).toBe(true);
  });

  it("only opens the sides a neighbour opens onto it", () => {
    const s = board(above, { [above]: cell("hall", S), [tower]: cell("courtyard", 0) });
    expect(isOpen(s.cells, above, 2)).toBe(true); // south, into the tower
    expect(isOpen(s.cells, above, 0)).toBe(false); // north, nothing there
    expect(isOpen(s.cells, tower, 0)).toBe(true); // and back out again
  });
});

describe("the throne follows the same rule", () => {
  const near = THRONE - W;
  const withFlags = (d: number): BoardState => {
    const built: Record<number, Cell> = { [near]: cell("hall", d), [THRONE]: cell("crown-room", 0) };
    for (const t of TOWERS.slice(0, 3)) built[t] = { ...cell("courtyard", 0), flag: 0 };
    return board(near, built);
  };

  it("is out of reach behind a wall even with the flags", () => {
    expect(reach(withFlags(N), 0, 6).dist.has(THRONE)).toBe(false);
  });

  it("is reachable through an open doorway", () => {
    expect(reach(withFlags(S), 0, 6).dist.has(THRONE)).toBe(true);
  });
});

describe("the board stays playable", () => {
  const tower = TOWERS[0]; // 13
  const player = { hero: 0, bot: false, token: "x".repeat(16), away: false, pos: 4, gem: 2, key: 1, sword: 0 };

  const sealed = (): State => {
    // 4, 12, 14 and 22 surround the tower, each with its door pointing away from it
    const cells = Array<Cell | null>(W * H).fill(null);
    cells[4] = cell("hall", N | E);
    cells[12] = cell("hall", N | WEST);
    cells[14] = cell("hall", N | E);
    cells[22] = cell("hall", S | WEST);
    cells[tower] = cell("courtyard", 0);
    const s = newGame("TEST");
    s.cells = cells;
    s.players = [{ ...player }];
    return s;
  };

  it("opens a tower once four rooms have sealed it off", () => {
    const s = sealed();
    expect(DIRS.some((_, k) => isOpen(s.cells, tower, k))).toBe(false);
    stabilise(s);
    expect(DIRS.some((_, k) => isOpen(s.cells, tower, k))).toBe(true);
  });

  it("leaves a tower alone while it still has an unbuilt neighbour", () => {
    const s = sealed();
    s.cells[14] = null; // one side can still be built onto
    const before = JSON.stringify(s.cells);
    stabilise(s);
    expect(JSON.stringify(s.cells)).toBe(before);
    expect(isOpen(s.cells, 4, 2)).toBe(false); // the wall facing the tower is still a wall
  });

  it("leaves an open tower alone", () => {
    const s = sealed();
    s.cells[22]!.d |= N; // 22 now opens onto the tower
    const before = JSON.stringify(s.cells);
    stabilise(s);
    expect(JSON.stringify(s.cells)).toBe(before);
  });
});

describe("start", () => {
  it("gives towers and the throne no doorways of their own", () => {
    const s = started();
    for (const i of [...TOWERS, THRONE]) expect(s.cells[i]?.d).toBe(0);
  });

  it("opens the inside walls of every foyer", () => {
    const s = started(4);
    STARTS.forEach((i) => {
      const inside = DIRS.reduce((m, d, k) => {
        const x = (i % W) + d.dx, y = Math.floor(i / W) + d.dy;
        return x >= 0 && y >= 0 && x < W && y < H ? m | d.bit : m;
      }, 0);
      expect(s.cells[i]?.d).toBe(inside);
      expect(inside).not.toBe(0);
    });
  });

  it("leaves every player somewhere they can walk from", () => {
    const s = started(4);
    s.players.forEach((_, p) => expect(reach(s, p, 6).dist.size).toBeGreaterThan(0));
  });
});

describe("rotations", () => {
  it("always contains the entry doorway", () => {
    for (const room of Object.keys(ROOMS)) {
      for (const entry of [N, E, S, WEST]) {
        const rots = rotations(room, entry);
        expect(rots.length).toBeGreaterThan(0);
        expect(rots.some((m) => m & entry)).toBe(true);
      }
    }
  });

  it("never repeats a rotation", () => {
    for (const room of Object.keys(ROOMS)) {
      const rots = rotations(room, N);
      expect(new Set(rots).size).toBe(rots.length);
    }
  });
});

describe("needOf", () => {
  it("asks for three flags below a full table", () => {
    expect(needOf({ players: [{}, {}], round: 1 })).toBe(3);
  });
  it("asks for two in a four-player game", () => {
    expect(needOf({ players: [{}, {}, {}, {}], round: 1 })).toBe(2);
  });
  it("asks for two once a game drags on", () => {
    expect(needOf({ players: [{}, {}], round: 13 })).toBe(2);
  });
});

describe("the turn clock", () => {
  it("says a game is never due in the lobby or after it ends", () => {
    const lobby = newGame("TEST");
    expect(dueAt(lobby)).toBe(NEVER);
    expect(due(lobby, NEVER - 1)).toBe(false);
    const over = started();
    over.phase = "over";
    expect(dueAt(over)).toBe(NEVER);
    expect(due(over, NEVER - 1)).toBe(false);
  });

  it("never leaves the state untouched when it says a move is due", () => {
    const s = started(2);
    act(s, TOKENS[0], { t: "bot", hero: 2 });
    act(s, TOKENS[0], { t: "bot", hero: 3 });
    let now = 0;
    for (let step = 0; step < 40_000 && s.phase !== "over"; step++) {
      // the poll path answers 204 from `due` alone, so it must agree with `tick` exactly
      const probe = structuredClone(s);
      const shouldMove = due(probe, now);
      const before = JSON.stringify(probe);
      expect(tick(probe, now)).toBe(shouldMove);
      if (!shouldMove) expect(JSON.stringify(probe)).toBe(before);

      now = Math.max(now, s.busy) + 600;
      tick(s, now);
    }
    expect(s.phase).toBe("over");
  });
});

describe("each player builds in their own wing", () => {
  /** the four corners, one per quarter */
  const corner = (s: State, p: number) => s.entrances[p];

  it("starts every hero inside the wing that belongs to them", () => {
    const s = started(4);
    expect(s.entrances).toEqual(s.players.map((p) => p.pos));
    s.entrances.forEach((i, p) => expect(wingOf(s, i)).toBe(p));
  });

  it("keeps the other wings to their own heroes", () => {
    const s = started(4);
    for (let p = 0; p < 4; p++) {
      expect(mayBuild(s, p, corner(s, p))).toBe(true);
      for (let q = 0; q < 4; q++) if (q !== p) expect(mayBuild(s, p, corner(s, q))).toBe(false);
    }
  });

  it("shares the middle row and column with the whole table", () => {
    const s = started(4);
    for (const i of [...TOWERS, THRONE]) {
      expect(wingOf(s, i)).toBe(ANY);
      for (let p = 0; p < 4; p++) expect(mayBuild(s, p, i)).toBe(true);
    }
  });

  it("hands a quarter nobody entered to the whole table", () => {
    const s = started(2); // heroes in the north-west and south-east corners
    const empty = [8, 54]; // north-east and south-west
    for (const i of empty) {
      expect(wingOf(s, i)).toBe(ANY);
      expect(mayBuild(s, 0, i)).toBe(true);
      expect(mayBuild(s, 1, i)).toBe(true);
    }
  });

  it("records who built a room, and refuses one in a rival wing", () => {
    const s = started(4);
    const p = s.turn, tok = s.players[p].token, at = corner(s, p);
    act(s, tok, { t: "roll" });
    // the foyer opens onto two squares in the hero's own quarter
    const nb = (i: number, k: number) => {
      const x = (i % W) + DIRS[k].dx, y = Math.floor(i / W) + DIRS[k].dy;
      return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x;
    };
    const to = DIRS.map((_, k) => nb(at, k)).find((j) => j >= 0 && !s.cells[j] && wingOf(s, j) === p)!;
    act(s, tok, { t: "go", to });
    expect(s.phase).toBe("draft");
    expect(s.draft?.cell).toBe(to);
    expect(wingOf(s, to)).toBe(p);

    // the server refuses a square in a rival wing even if the draft is moved there
    const rival = Array.from({ length: W * H }, (_, i) => i)
      .find((i) => !s.cells[i] && wingOf(s, i) !== ANY && wingOf(s, i) !== p)!;
    s.draft!.cell = rival;
    act(s, tok, { t: "pick", n: 0, d: 0 });
    expect(s.cells[rival]).toBeNull();

    s.draft!.cell = to;
    act(s, tok, { t: "pick", n: 0, d: 0 });
    expect(s.cells[to]?.owner).toBe(p);
  });

  it("lets a hero boxed in by a rival wing dig out through their own doorway", () => {
    const cells = Array<Cell | null>(W * H).fill(null);
    const pos = 60; // deep in the south-east quarter
    cells[pos] = cell("hall", N | E | S | WEST);
    const s: BoardState = { cells, players: [{ pos, key: 1 }], round: 1, entrances: [0, 62, 8, 54] };
    expect(wingOf(s, 61)).toBe(1); // the square east of the hero is a rival's
    expect(mayBuild(s, 0, 61)).toBe(true); // nowhere else to go: dig out

    // with an open room to walk into, the wing rule holds again
    cells[pos - W] = cell("closet", 0);
    expect(mayBuild(s, 0, 61)).toBe(false);
  });
});
