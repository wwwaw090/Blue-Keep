import { describe, expect, it } from "vitest";
import { parseAction } from "./action";
import {
  DIRS,
  E,
  GUARDIAN,
  guardianHp,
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
  canPlay,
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
  tick,
  view,
  waitingOn,
  type BoardState,
  type Cell,
  type Intent,
  type State,
} from "./engine";

const cell = (r: string, d: number): Cell => ({ r, d, it: [], flag: -1 });

/** a board with only the listed cells built, and a player standing on `at` */
function board(at: number, built: Record<number, Cell>, key = 1): BoardState {
  const cells = Array<Cell | null>(W * H).fill(null);
  for (const [i, c] of Object.entries(built)) cells[Number(i)] = c;
  return { cells, players: [{ pos: at, key }], round: 1 };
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

describe("nobody fights over the keep", () => {
  /** seat 0 on the edge of a built room, ready to take a step */
  const walker = (to: number, from: number) => {
    const s = started(2);
    const me = s.players[0];
    s.turn = 0;
    s.phase = "move";
    s.steps = 3;
    me.pos = from;
    s.players[1].pos = 62;
    s.cells[from] = cell("hall", S | E | N | WEST);
    s.cells[to] = cell("hall", S | E | N | WEST);
    return { s, me };
  };

  it("lets two heroes share a room without losing an item", () => {
    const from = 1;
    const { s, me } = walker(from, 0);
    const other = s.players[1];
    other.pos = from;
    other.gem = 3; other.key = 2; other.sword = 1;
    me.gem = 2; me.key = 1; me.sword = 0;
    const mine = [me.gem, me.key, me.sword], theirs = [other.gem, other.key, other.sword];

    act(s, me.token, { t: "go", to: from });

    expect(me.pos).toBe(from);
    expect([me.gem, me.key, me.sword]).toEqual(mine);
    expect([other.gem, other.key, other.sword]).toEqual(theirs);
    expect(s.events.some((e) => (e as { t: string }).t === "duel")).toBe(false);
  });

  it("walks through a rival's tower but leaves the flag where it is", () => {
    const tower = TOWERS[0], from = tower - W;
    const { s, me } = walker(tower, from);
    s.cells[tower] = { ...cell("courtyard", 0), flag: 1 };
    me.key = 1;

    expect(reach(s, 0, 2).dist.has(tower)).toBe(true);
    act(s, me.token, { t: "go", to: tower });

    expect(me.pos).toBe(tower);
    expect(s.cells[tower]!.flag).toBe(1);
    expect(me.key).toBe(1); // no key spent, and nothing taken from the holder
  });

  it("still claims a tower nobody holds", () => {
    const tower = TOWERS[1], from = tower - W;
    const { s, me } = walker(tower, from);
    s.cells[tower] = cell("courtyard", 0);
    me.key = 1;

    act(s, me.token, { t: "go", to: tower });

    expect(s.events.some((e) => e.t === "flag" && e.i === tower && e.p === s.players.indexOf(me))).toBe(true);
    expect(me.key).toBe(0);
    expect(s.steps).toBe(0); // a capture still ends the turn
  });
});

describe("the guardian of the top tower", () => {
  const tower = GUARDIAN.tower;
  const from = tower - W;

  /** one human (hero 0 by default) and one bot beside them; the human holds a key */
  const ready = (hero = 0) => {
    const s = newGame("TEST");
    act(s, TOKENS[0], { t: "join" });
    act(s, TOKENS[0], { t: "bot", hero: 1 });
    act(s, TOKENS[0], { t: "start" });
    const seat = s.players.findIndex((p) => !p.bot);
    const me = s.players[seat];
    const bot = s.players.find((p) => p.bot)!;
    me.hero = hero;
    bot.hero = hero === 0 ? 1 : 0; // two distinct characters at the table
    me.sword = 0;
    bot.sword = 0;
    s.turn = seat;
    s.phase = "move";
    s.steps = 3;
    me.pos = from;
    me.key = 1;
    s.cells[from] = cell("hall", N | E | S | WEST);
    return { s, me, bot, seat };
  };

  /** summon the golem and give it a known, harmless intent */
  const summoned = (hero = 0, intent: Intent = "claw") => {
    const r = ready(hero);
    act(r.s, r.me.token, { t: "go", to: tower });
    r.s.fight!.intent = intent;
    return r;
  };

  /** the bot plays its card, which is what closes the round */
  const settleRound = (s: State) => tick(s, s.busy + 5000);

  it("summons the guardian instead of handing over the flag", () => {
    const { s, me } = ready();
    act(s, me.token, { t: "go", to: tower });
    expect(s.phase).toBe("fight");
    expect(s.fight?.tower).toBe(tower);
    expect(s.fight?.hp).toBe(guardianHp(2));
    expect(["claw", "slam", "stomp"]).toContain(s.fight!.intent); // it telegraphs a move
    expect(s.cells[tower]!.flag).toBe(-1);
    expect(me.key).toBe(1); // the key is only spent if the table wins
  });

  it("waits for every card, then resolves the round", () => {
    const { s, me } = summoned();
    act(s, me.token, { t: "fight", move: "strike" });
    expect(s.phase).toBe("fight"); // the bot has not played yet, so nothing happens
    expect(s.fight!.round).toBe(1);
    settleRound(s);
    expect(s.fight!.hp).toBe(guardianHp(2) - 4); // two heroes striking, two damage each
    expect(s.fight!.round).toBe(2);
    expect(s.fight!.picks.every((m) => m === null)).toBe(true); // a fresh hand
    expect(s.fight!.intent).toBeDefined();
  });

  it("spends a sword for two extra damage", () => {
    const { s, me } = summoned();
    me.sword = 1;
    act(s, me.token, { t: "fight", move: "strike" });
    settleRound(s);
    expect(s.fight!.hp).toBe(guardianHp(2) - 6); // 4 with the sword, 2 from the bot
    expect(me.sword).toBe(0);
  });

  it("leaves a guarding hero alone and claws the one who struck", () => {
    const { s, me, bot } = summoned(0, "claw");
    const mine = me.gem + me.key;
    const theirs = bot.gem + bot.key + bot.sword;
    act(s, me.token, { t: "fight", move: "guard" });
    settleRound(s);
    expect(me.gem + me.key).toBe(mine); // guarded, so nothing lost
    expect(bot.gem + bot.key + bot.sword).toBe(theirs - 1); // it struck, and paid
  });

  it("repairs itself when it stomps", () => {
    const { s, me } = summoned(0, "stomp");
    act(s, me.token, { t: "fight", move: "strike" });
    settleRound(s);
    expect(s.fight!.hp).toBe(guardianHp(2) - 4 + 2);
  });

  it("claims the tower for the hero who summoned it", () => {
    const { s, me, seat } = summoned();
    s.fight!.hp = 2;
    act(s, me.token, { t: "fight", move: "strike" });
    settleRound(s);
    expect(s.fight).toBeNull();
    // a storm on the wheel can clear a tower straight after, so check the claim itself
    expect(s.events.some((e) => e.t === "flag" && e.i === tower && e.p === seat)).toBe(true);
    // a "keys" spin on the wheel can hand one straight back, so check the spend, not the balance
    expect(s.events.some((e) => e.t === "item" && e.k === "key" && e.n === -1 && e.p === seat)).toBe(true);
  });

  it("drives you back out if the table cannot finish it", () => {
    // the bots keep playing after the fight, so read the repel off the log instead of the live state
    const { s, me, seat } = summoned(0, "stomp");
    s.fight!.hp = 999;
    for (let k = 0; k < GUARDIAN.rounds && s.fight; k++) {
      act(s, me.token, { t: "fight", move: "guard" });
      settleRound(s);
    }
    const repel = s.events.find((e) => e.t === "repel" && e.tower === tower);
    expect(repel).toBeTruthy();
    expect(s.events.some((e) => e.t === "move" && e.p === seat && e.to === from)).toBe(true);
    expect(s.events.some((e) => e.t === "flag" && e.i === tower)).toBe(false);
    expect(s.cells[tower]!.flag).toBe(-1);
  });

  it("lets a seated hero play while the turn marker sits on someone else", () => {
    // the guardian may be summoned by any seat, so the hand cannot depend on whose turn it is
    const { s, me, seat } = summoned();
    s.turn = (seat + 1) % s.players.length;
    act(s, me.token, { t: "fight", move: "strike" });
    expect(s.fight!.picks[seat]).toBe("strike");
  });

  it("registers a special card that came in over the wire", () => {
    // the API boundary used to drop "special", so the Rally card was clickable and dead
    const { s, me, seat } = summoned(0, "stomp");
    const action = parseAction({ t: "fight", move: "special" });
    expect(action).toEqual({ t: "fight", move: "special" });
    act(s, me.token, action!);
    expect(s.fight!.picks[seat]).toBe("special");
  });

  it("takes one choice per hero per round", () => {
    const { s, me, seat } = summoned();
    act(s, me.token, { t: "fight", move: "guard" });
    act(s, me.token, { t: "fight", move: "strike" });
    expect(s.fight!.picks[seat]).toBe("guard");
  });

  it("gives each character its own third card", () => {
    // Rally: every strike hits one harder
    const rally = summoned(0);
    act(rally.s, rally.me.token, { t: "fight", move: "special" });
    settleRound(rally.s);
    expect(rally.s.fight!.hp).toBe(guardianHp(2) - 3); // the rally does no damage itself: the bot's strike hits for 3

    // Cleave: three damage, no sword spent (a stomp is chosen so the claw cannot pocket the sword)
    const cleave = summoned(1, "stomp");
    cleave.me.sword = 1;
    act(cleave.s, cleave.me.token, { t: "fight", move: "special" });
    settleRound(cleave.s);
    expect(cleave.s.fight!.hp).toBe(guardianHp(2) - 5 + 2);
    expect(cleave.me.sword).toBe(1);

    // Ward: nobody loses an item even though nobody guarded
    const ward = summoned(2, "slam");
    const pocket = ward.me.gem + ward.me.key;
    act(ward.s, ward.me.token, { t: "fight", move: "special" });
    settleRound(ward.s);
    expect(ward.me.gem + ward.me.key).toBe(pocket);

    // Feint: the telegraph fizzles, so a stomp cannot heal
    const feint = summoned(3, "stomp");
    act(feint.s, feint.me.token, { t: "fight", move: "special" });
    settleRound(feint.s);
    expect(feint.s.fight!.hp).toBe(guardianHp(2) - 2); // the feint does no damage, and blocks the mend
  });
});

describe("who gets a hand in the encounter", () => {
  const tower = GUARDIAN.tower;

  /** a three-seat table where the golem is summoned by a seat that is not the human's */
  const table = () => {
    const s = newGame("TEST");
    act(s, TOKENS[0], { t: "join" });
    act(s, TOKENS[0], { t: "bot", hero: 1 });
    act(s, TOKENS[0], { t: "bot", hero: 2 });
    act(s, TOKENS[0], { t: "start" });
    const seat = s.players.findIndex((p) => !p.bot);
    const me = s.players[seat];
    me.pos = tower - W;
    me.key = 1;
    s.cells[tower - W] = cell("hall", N | E | S | WEST);
    s.turn = seat; // the hero has to be able to step in before the marker moves on
    return { s, me, seat };
  };

  it("offers a card to a seated hero whose turn it is not", () => {
    const { s, me, seat } = table();
    s.phase = "move";
    s.steps = 3;
    act(s, me.token, { t: "go", to: tower });
    expect(s.phase).toBe("fight");
    // the marker moves on, as it does when a bot is the one who summoned it
    s.turn = (seat + 1) % s.players.length;
    const mine = view(s, me.token, 1);
    expect(mine.me).toBe(seat);
    expect(canPlay(mine)).toBe(true);
    expect(waitingOn(mine)).toContain(me.hero);
  });

  it("takes the card away once it has been played", () => {
    const { s, me } = table();
    s.phase = "move";
    s.steps = 3;
    act(s, me.token, { t: "go", to: tower });
    act(s, me.token, { t: "fight", move: "guard" });
    expect(canPlay(view(s, me.token, 2))).toBe(false);
  });

  it("counts a Rally on every strike at the table, not just the hero's own", () => {
    const { s, me, seat } = table();
    me.hero = 0; // Rally
    s.players.filter((p) => p.bot).forEach((p) => { p.hero = p.hero === 0 ? 2 : p.hero; p.sword = 0; });
    me.sword = 0;
    s.phase = "move";
    s.steps = 3;
    act(s, me.token, { t: "go", to: tower });
    s.fight!.intent = "stomp"; // so the mend cannot muddy the arithmetic
    const hp = s.fight!.hp;
    act(s, me.token, { t: "fight", move: "special" });
    tick(s, s.busy + 5000); // both bots strike
    const hits = s.events.filter((e) => e.t === "hit").map((e) => (e as { dmg: number }).dmg);
    expect(hits).toEqual([3, 3]); // two strikes of two, each one harder
    expect(s.fight!.hp).toBe(Math.min(s.fight!.max, hp - 6) + 2);
    expect(seat).toBeGreaterThanOrEqual(0);
  });

  it("shows a guard turning the guardian away", () => {
    const { s, me } = table();
    s.phase = "move";
    s.steps = 3;
    act(s, me.token, { t: "go", to: tower });
    s.fight!.intent = "claw";
    const seat = s.players.findIndex((p) => !p.bot);
    act(s, me.token, { t: "fight", move: "guard" });
    tick(s, s.busy + 5000);
    expect(s.events.some((e) => e.t === "safe" && e.p === seat)).toBe(true);
  });

  it("gives a spectator no hand at all", () => {
    const { s } = table();
    s.phase = "move";
    s.steps = 3;
    act(s, s.players.find((p) => !p.bot)!.token, { t: "go", to: tower });
    const watcher = view(s, "z".repeat(16), 3);
    expect(watcher.me).toBe(-1);
    expect(canPlay(watcher)).toBe(false);
  });
});
