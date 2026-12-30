// Blue Keep rules. Pure functions over a JSON state: the server runs them, the client reuses `reach`.

export const W = 9;
export const H = 7;
export const THRONE = 31; // centre
export const TOWERS = [13, 49, 28, 34]; // top, bottom, left, right
export const STARTS = [0, 62, 8, 54];
/** the middle row and column: shared ground, and where every tower and the throne stand */
export const CX = (W - 1) / 2;
export const CY = (H - 1) / 2;
export const ANY = -1;
/** flags needed for the throne: 3, or 2 in a full or long-running game */
export const needOf = (s: { players: unknown[]; round: number }) => (s.players.length > 3 || s.round > 12 ? 2 : 3);

export const N = 1, E = 2, S = 4, WEST = 8;
export const DIRS = [
  { bit: N, dx: 0, dy: -1, opp: S },
  { bit: E, dx: 1, dy: 0, opp: WEST },
  { bit: S, dx: 0, dy: 1, opp: N },
  { bit: WEST, dx: -1, dy: 0, opp: E },
];

export type Item = "gem" | "key" | "sword";
export type Loot = Item | "chest";
export type Effect = "boots" | "trap" | "dice" | "portal" | "ghost";

export interface RoomDef {
  name: string;
  doors: number;
  cost: number;
  weight: number;
  loot?: Loot[];
  effect?: Effect;
  n?: number;
}

const DEAD = N, STRAIGHT = N | S, CORNER = N | E, TEE = N | E | WEST, CROSS = 15;

export const ROOMS: Record<string, RoomDef> = {
  hall: { name: "Hall", doors: CROSS, cost: 0, weight: 9 },
  corridor: { name: "Corridor", doors: STRAIGHT, cost: 0, weight: 7 },
  garden: { name: "Garden", doors: TEE, cost: 0, weight: 7, loot: ["gem"] },
  bedroom: { name: "Bedroom", doors: CORNER, cost: 0, weight: 4, effect: "boots", n: 1 },
  closet: { name: "Key Closet", doors: DEAD, cost: 0, weight: 5, loot: ["key"] },
  cellar: { name: "Cellar", doors: DEAD, cost: 0, weight: 4, loot: ["gem", "gem"] },
  attic: { name: "Attic", doors: DEAD, cost: 0, weight: 3, loot: ["chest"] },
  trap: { name: "Trap", doors: CROSS, cost: 0, weight: 4, effect: "trap", n: -2 },
  crypt: { name: "Crypt", doors: CROSS, cost: 0, weight: 3, effect: "ghost" },
  kitchen: { name: "Kitchen", doors: TEE, cost: 1, weight: 4, effect: "boots", n: 2 },
  library: { name: "Library", doors: TEE, cost: 1, weight: 5, loot: ["key"] },
  armory: { name: "Armory", doors: CORNER, cost: 1, weight: 5, loot: ["sword"] },
  casino: { name: "Casino", doors: TEE, cost: 2, weight: 3, effect: "dice" },
  portal: { name: "Portal", doors: TEE, cost: 1, weight: 5, effect: "portal" },
  treasury: { name: "Treasury", doors: CORNER, cost: 2, weight: 4, loot: ["chest", "chest"] },
  foyer: { name: "Foyer", doors: CROSS, cost: 0, weight: 0 },
  courtyard: { name: "Tower", doors: CROSS, cost: 0, weight: 0 },
  "crown-room": { name: "Throne", doors: CROSS, cost: 0, weight: 0 },
};
const SPECIAL = new Set(["foyer", "courtyard", "crown-room"]);

export const WHEEL = ["gems", "quake", "keys", "ghost", "loot", "swap", "boots", "storm"] as const;
export type WheelKind = (typeof WHEEL)[number];

export interface Cell { r: string; d: number; it: Loot[]; flag: number; owner?: number }
export interface Player {
  hero: number;
  bot: boolean;
  token: string;
  away: boolean;
  pos: number;
  gem: number;
  key: number;
  sword: number;
}
export type Ev = { id: number } & (
  | { t: "turn"; p: number }
  | { t: "roll"; p: number; dice: number[] }
  | { t: "move"; p: number; to: number; warp?: boolean }
  | { t: "draft"; p: number }
  | { t: "place"; i: number; cell: Cell }
  | { t: "item"; p: number; k: Item; n: number; at: number }
  | { t: "steps"; p: number; n: number; trap?: boolean }
  | { t: "duel"; a: number; b: number; da: number; db: number; sa: boolean; sb: boolean; win: number }
  | { t: "flag"; i: number; p: number; steal: boolean }
  | { t: "ghost"; to: number; p: number }
  | { t: "wheel"; k: WheelKind }
  | { t: "loot"; i: number; it: Loot[] }
  | { t: "collapse"; i: number }
  | { t: "storm"; i: number }
  | { t: "swap"; a: number; b: number }
  | { t: "ready"; p: number }
  | { t: "win"; p: number }
  | { t: "emote"; p: number; e: number }
);
type NewEv = Ev extends infer X ? (X extends Ev ? Omit<X, "id"> : never) : never;

export interface State {
  code: string;
  phase: "lobby" | "roll" | "move" | "draft" | "over";
  players: Player[];
  turn: number;
  round: number;
  steps: number;
  bonus: number;
  dice: number[];
  cells: (Cell | null)[];
  ghost: number;
  /** the square each seat entered the keep through, which fixes the wings */
  entrances: number[];
  used: number[];
  fought: number[];
  draft: { cell: number; from: number; options: string[] } | null;
  winner: number;
  events: Ev[];
  seq: number;
  busy: number;
  deadline: number;
}

const DUR: Record<string, number> = {
  roll: 1500, move: 300, place: 500, duel: 2900, flag: 1300, wheel: 4300, ghost: 900,
  steps: 350, item: 200, collapse: 700, storm: 700, swap: 600, loot: 200, turn: 500, win: 1000,
};
const TURN_MS = 60_000;

const rnd = (n: number) => Math.floor(Math.random() * n);
const pick = <T,>(a: T[]) => a[rnd(a.length)];
const d6 = () => 1 + rnd(6);

function emit(s: State, e: NewEv) {
  s.events.push({ ...e, id: ++s.seq } as Ev);
  if (s.events.length > 80) s.events.splice(0, s.events.length - 80);
  s.busy = Math.max(s.busy, Date.now()) + (DUR[e.t] ?? 0);
}

export function newGame(code: string): State {
  return {
    code, phase: "lobby", players: [], turn: 0, round: 1, steps: 0, bonus: 0, dice: [1, 1],
    cells: [], ghost: THRONE, entrances: [], used: [], fought: [], draft: null, winner: -1,
    events: [], seq: 0, busy: 0, deadline: 0,
  };
}

const newPlayer = (hero: number, token: string, bot: boolean): Player =>
  ({ hero, token, bot, away: false, pos: 0, gem: 2, key: 1, sword: 0 });

/**
 * What the movement helpers actually read: the board, who is standing where, and the
 * round. `State` and the public `View` both satisfy it, so the client can reuse them
 * without casting a `View` to a `State`.
 */
export type BoardState = {
  cells: (Cell | null)[];
  players: { pos: number; key: number }[];
  round: number;
  entrances: number[];
};

export const flagsOf = (s: Pick<BoardState, "cells">, p: number) => s.cells.filter((c) => c?.flag === p).length;

/**
 * Whose wing a square stands in: the seat that entered the keep through that quarter, or
 * ANY for the shared cross. A quarter nobody entered is shared ground like the cross, so
 * a two-player table may build almost anywhere while a full one keeps four homes.
 */
export function wingOf(s: Pick<BoardState, "entrances">, i: number) {
  const x = i % W, y = Math.floor(i / W);
  if (x === CX || y === CY) return ANY;
  for (let p = 0; p < s.entrances.length; p++) {
    const ex = s.entrances[p] % W, ey = Math.floor(s.entrances[p] / W);
    if (x < CX === ex < CX && y < CY === ey < CY) return p;
  }
  return ANY;
}

/** a player builds in their own wing, and on the shared cross with everyone else */
const inWing = (s: Pick<BoardState, "entrances">, p: number, i: number) => {
  const w = wingOf(s, i);
  return w === ANY || w === p;
};

/**
 * True when the hero has nothing to do from the room they are standing in: no open doorway
 * into a room they may enter, and no empty square beside them they may build on. A hero who
 * walks deep into a rival's wing lands here, so the rule below lets them dig out. Empty
 * doorways are counted on their own instead of by wing, since those are what the escape opens.
 */
function stuck(s: BoardState, p: number) {
  const pos = s.players[p].pos, c = s.cells[pos];
  if (!c) return false;
  let doorway = 0;
  for (let k = 0; k < 4; k++) {
    const j = step(pos, k);
    if (j < 0) continue;
    if (s.cells[j]) {
      if (isOpen(s.cells, pos, k) && j !== THRONE && !hostile(s, p, j)) return false;
    } else if (c.d & DIRS[k].bit) {
      if (inWing(s, p, j)) return false;
      doorway++;
    }
  }
  return doorway > 0;
}

/**
 * A player builds in their own wing and on the shared cross. The one exception is a hero
 * boxed in with nowhere to go: they may always dig out through their own doorways, even
 * into another player's wing, so that no turn can ever end without a legal build.
 */
export const mayBuild = (s: BoardState, p: number, i: number) => {
  if (inWing(s, p, i)) return true;
  if (s.cells[i] || !stuck(s, p)) return false;
  const pos = s.players[p].pos, c = s.cells[pos];
  return !!c && DIRS.some((_, k) => step(pos, k) === i && c.d & DIRS[k].bit);
};

function step(i: number, k: number) {
  const x = (i % W) + DIRS[k].dx, y = Math.floor(i / W) + DIRS[k].dy;
  return x < 0 || y < 0 || x >= W || y >= H ? -1 : y * W + x;
}
export function dirBetween(a: number, b: number) {
  return DIRS.findIndex((_, k) => step(a, k) === b);
}
/**
 * A doorway on either side of a shared wall is enough to walk through. Towers and the
 * throne carry no doorways of their own (see `start`), so they only open where a room
 * opens onto them.
 */
export function isOpen(cells: (Cell | null)[], a: number, k: number) {
  const j = step(a, k), A = cells[a], B = j < 0 ? null : cells[j];
  return !!A && !!B && !!((A.d & DIRS[k].bit) | (B.d & DIRS[k].opp));
}

export function rotations(room: string, entry: number) {
  const out: number[] = [];
  let m = ROOMS[room].doors;
  for (let i = 0; i < 4; i++) {
    if (m & entry && !out.includes(m)) out.push(m);
    m = ((m << 1) & 15) | (m >> 3);
  }
  return out;
}

const hostile = (s: BoardState, p: number, i: number) => {
  const c = s.cells[i];
  return c?.r === "courtyard" && c.flag !== p && (c.flag >= 0 || s.players[p].key > 0);
};

/** every square the player can walk to with the given steps */
export function reach(s: BoardState, p: number, max: number) {
  const from = s.players[p].pos;
  const dist = new Map<number, number>([[from, 0]]);
  const prev = new Map<number, number>();
  const queue = [from];
  while (queue.length) {
    const i = queue.shift()!, d = dist.get(i)!;
    const c = s.cells[i];
    if (d >= max || !c || (i !== from && (i === THRONE || hostile(s, p, i)))) continue;
    const next: number[] = [];
    for (let k = 0; k < 4; k++) {
      const j = step(i, k);
      if (j < 0) continue;
      if (!s.cells[j]) { if (c.d & DIRS[k].bit && mayBuild(s, p, j)) next.push(j); }
      else if (isOpen(s.cells, i, k)) next.push(j);
    }
    if (c.r === "portal") s.cells.forEach((o, j) => { if (o?.r === "portal" && j !== i) next.push(j); });
    for (const j of next) {
      if (dist.has(j) || (j === THRONE && flagsOf(s, p) < needOf(s))) continue;
      dist.set(j, d + 1); prev.set(j, i); queue.push(j);
    }
  }
  dist.delete(from);
  return { dist, prev };
}

export function pathTo(s: BoardState, p: number, to: number, max: number) {
  const { dist, prev } = reach(s, p, max);
  if (!dist.has(to)) return null;
  const path: number[] = [];
  for (let i = to; i !== s.players[p].pos; i = prev.get(i)!) path.unshift(i);
  return path;
}

/** Nobody may ever be walled in: knock through a wall if a player has nowhere new to go. */
function keepPlayersOpen(s: State) {
  for (const pl of s.players) {
    for (let guard = 0; guard < 70; guard++) {
      const seen = new Set([pl.pos]), q = [pl.pos];
      let frontier = false;
      while (q.length) {
        const i = q.pop()!, c = s.cells[i]!;
        for (let k = 0; k < 4; k++) {
          const j = step(i, k);
          if (j < 0) continue;
          if (!s.cells[j]) { if (c.d & DIRS[k].bit) frontier = true; }
          else if (!seen.has(j) && isOpen(s.cells, i, k)) { seen.add(j); q.push(j); }
        }
        if (c.r === "portal") s.cells.forEach((o, j) => { if (o?.r === "portal" && !seen.has(j)) { seen.add(j); q.push(j); } });
      }
      if (frontier) break;
      const walls: [number, number][] = [];
      for (const i of seen) for (let k = 0; k < 4; k++) {
        const j = step(i, k);
        if (j >= 0 && !seen.has(j)) walls.push([i, k]);
      }
      if (!walls.length) break;
      const [i, k] = pick(walls);
      s.cells[i]!.d |= DIRS[k].bit;
      // open the far side too, so the hallway exists on both sides of the wall
      const far = step(i, k);
      if (far >= 0 && s.cells[far]) s.cells[far]!.d |= DIRS[k].opp;
      emit(s, { t: "place", i, cell: { ...s.cells[i]!, it: [...s.cells[i]!.it] } });
    }
  }
}

/**
 * Nor may an objective be sealed off. Towers and the throne carry no doors of their own,
 * so four rooms built facing away from one would make it unreachable — and the game
 * unwinnable. While a neighbour is still unbuilt the board can still open it, so this
 * only acts once a goal is fully enclosed.
 */
function keepGoalsOpen(s: State) {
  for (const goal of [...TOWERS, THRONE]) {
    if (!s.cells[goal]) continue;
    const sides: [number, number][] = [];
    for (let k = 0; k < 4; k++) {
      const j = step(goal, k);
      if (j >= 0) sides.push([k, j]);
    }
    if (!sides.length) continue;
    if (sides.some(([, j]) => !s.cells[j])) continue; // still buildable, leave it alone
    if (sides.some(([k]) => isOpen(s.cells, goal, k))) continue; // already open somewhere
    const [k, j] = pick(sides);
    s.cells[j]!.d |= DIRS[k].opp;
    s.cells[goal]!.d |= DIRS[k].bit;
    emit(s, { t: "place", i: j, cell: { ...s.cells[j]!, it: [...s.cells[j]!.it] } });
  }
}

/** keeps the board playable: nobody walled in, no objective sealed off */
export function stabilise(s: State) {
  keepPlayersOpen(s);
  keepGoalsOpen(s);
}

function gain(s: State, p: number, k: Item, n: number, at = s.players[p].pos) {
  s.players[p][k] += n;
  emit(s, { t: "item", p, k, n, at });
}

function takeOne(s: State, victim: number, thief: number) {
  const v = s.players[victim];
  const have = (["gem", "key", "sword"] as Item[]).filter((k) => v[k] > 0);
  if (!have.length) return;
  const k = pick(have);
  gain(s, victim, k, -1);
  if (thief >= 0) gain(s, thief, k, 1);
}

function builtRooms(s: State) {
  return s.cells.flatMap((c, i) => (c && !SPECIAL.has(c.r) ? [i] : []));
}

function haunt(s: State, p: number, stays: boolean) {
  const spots = builtRooms(s).filter((i) => !s.players.some((o) => o.pos === i));
  s.ghost = stays || !spots.length ? s.players[p].pos : pick(spots);
  emit(s, { t: "ghost", to: s.players[p].pos, p });
  takeOne(s, p, -1);
  if (s.ghost !== s.players[p].pos) emit(s, { t: "ghost", to: s.ghost, p: -1 });
}

function duel(s: State, a: number, b: number) {
  const A = s.players[a], B = s.players[b];
  const da = d6(), db = d6(), sa = A.sword > 0, sb = B.sword > 0;
  if (sa) A.sword--;
  if (sb) B.sword--;
  const win = da + (sa ? 2 : 0) > db + (sb ? 2 : 0) ? a : b;
  emit(s, { t: "duel", a, b, da, db, sa, sb, win });
  return win === a;
}

/** returns false when the walk is interrupted */
function enter(s: State, p: number, i: number): boolean {
  const pl = s.players[p], from = pl.pos, c = s.cells[i]!;
  s.steps--;
  pl.pos = i;
  const warp = dirBetween(from, i) < 0;
  emit(s, { t: "move", p, to: i, warp });

  if (i === THRONE) {
    s.phase = "over"; s.winner = p;
    emit(s, { t: "win", p });
    return false;
  }
  if (c.r === "courtyard") {
    if (c.flag === -1 && pl.key > 0) {
      gain(s, p, "key", -1);
      c.flag = p;
      emit(s, { t: "flag", i, p, steal: false });
      if (flagsOf(s, p) === needOf(s)) emit(s, { t: "ready", p });
      s.steps = 0; // a capture is the climax of a turn
    } else if (c.flag >= 0 && c.flag !== p) {
      if (duel(s, p, c.flag)) {
        c.flag = p;
        emit(s, { t: "flag", i, p, steal: true });
        if (flagsOf(s, p) === needOf(s)) emit(s, { t: "ready", p });
      s.steps = 0; // a capture is the climax of a turn
      } else {
        pl.pos = from; s.steps = 0;
        emit(s, { t: "move", p, to: from });
        return false;
      }
    }
    return s.steps > 0;
  }
  if (c.r !== "foyer") {
    const rival = s.players.findIndex((o, k) => k !== p && o.pos === i && !s.fought.includes(k) && o.gem + o.key + o.sword + pl.gem + pl.key + pl.sword > 0);
    if (rival >= 0) {
      s.fought.push(rival);
      if (duel(s, p, rival)) takeOne(s, rival, p); else takeOne(s, p, rival);
    }
  }
  if (s.ghost === i) haunt(s, p, false);
  for (const it of c.it) {
    if (it === "chest") { gain(s, p, pick(["gem", "key", "sword"]), 1); gain(s, p, pick(["gem", "key"]), 1); }
    else gain(s, p, it, 1);
  }
  c.it = [];
  const def = ROOMS[c.r];
  if (def.effect && !s.used.includes(i)) {
    s.used.push(i);
    if (def.effect === "boots") { s.steps += def.n!; emit(s, { t: "steps", p, n: def.n! }); }
    if (def.effect === "trap") { s.steps = Math.max(0, s.steps + def.n!); emit(s, { t: "steps", p, n: def.n!, trap: true }); }
    if (def.effect === "dice") { const n = d6(); s.steps += n; emit(s, { t: "roll", p, dice: [n] }); emit(s, { t: "steps", p, n }); }
    if (def.effect === "ghost") haunt(s, p, true);
  }
  return s.steps > 0;
}

function deal(): string[] {
  const draw = (pool: string[]) => {
    let r = Math.random() * pool.reduce((a, k) => a + ROOMS[k].weight, 0);
    return pool.find((k) => (r -= ROOMS[k].weight) < 0) ?? pool[0];
  };
  const all = Object.keys(ROOMS).filter((k) => ROOMS[k].weight > 0);
  const free = draw(all.filter((k) => ROOMS[k].cost === 0 && ROOMS[k].doors !== DEAD));
  const b = draw(all.filter((k) => k !== free));
  const c = draw(all.filter((k) => k !== free && k !== b));
  return [free, b, c].sort((x, y) => ROOMS[x].cost - ROOMS[y].cost);
}

function goTo(s: State, p: number, to: number) {
  const path = pathTo(s, p, to, s.steps);
  if (!path) return;
  for (const i of path) {
    if (!s.cells[i]) {
      if (s.steps < 1) break;
      s.draft = { cell: i, from: s.players[p].pos, options: deal() };
      s.phase = "draft";
      emit(s, { t: "draft", p });
      return;
    }
    if (!enter(s, p, i)) break;
  }
  settle(s);
}

function build(s: State, p: number, n: number, doors: number) {
  const dr = s.draft;
  const r = dr?.options[n];
  if (!dr || !r || ROOMS[r].cost > s.players[p].gem) return;
  if (!mayBuild(s, p, dr.cell)) return;
  const entry = DIRS[dirBetween(dr.cell, dr.from)].bit;
  const rots = rotations(r, entry);
  const d = rots.includes(doors) ? doors : rots[0];
  if (ROOMS[r].cost) gain(s, p, "gem", -ROOMS[r].cost);
  const cell: Cell = { r, d, it: [...(ROOMS[r].loot ?? [])], flag: -1, owner: p };
  s.cells[dr.cell] = cell;
  emit(s, { t: "place", i: dr.cell, cell });
  s.draft = null;
  s.phase = "move";
  enter(s, p, dr.cell);
  if (s.winner < 0) stabilise(s);
  settle(s);
}

function settle(s: State) {
  if (s.phase === "move" && s.steps <= 0) endTurn(s);
}

function beginTurn(s: State) {
  s.phase = "roll"; s.steps = 0; s.used = []; s.fought = [];
  emit(s, { t: "turn", p: s.turn });
  s.deadline = s.busy + (s.players[s.turn].away ? 4000 : TURN_MS);
}

function endTurn(s: State) {
  s.turn++;
  if (s.turn >= s.players.length) {
    s.turn = 0; s.round++; s.bonus = 0;
    spin(s);
  }
  beginTurn(s);
}

function spin(s: State) {
  const k = pick([...WHEEL]);
  emit(s, { t: "wheel", k });
  if (k === "gems" || k === "keys") s.players.forEach((_, p) => gain(s, p, k === "gems" ? "gem" : "key", 1));
  if (k === "boots") s.bonus = 3;
  if (k === "loot") {
    const spots = builtRooms(s).filter((i) => !s.cells[i]!.it.length && !s.players.some((o) => o.pos === i));
    for (const it of ["key", "chest", "sword", "gem"] as Loot[]) {
      if (!spots.length) break;
      const i = spots.splice(rnd(spots.length), 1)[0];
      s.cells[i]!.it = [it];
      emit(s, { t: "loot", i, it: [it] });
    }
  }
  if (k === "ghost") {
    const most = Math.max(...s.players.map((_, p) => flagsOf(s, p)));
    haunt(s, pick(s.players.flatMap((_, p) => (flagsOf(s, p) === most ? [p] : []))), true);
  }
  if (k === "quake") {
    const spots = builtRooms(s).filter((i) => !s.players.some((o) => o.pos === i));
    if (spots.length) {
      const i = pick(spots);
      s.cells[i] = null;
      if (s.ghost === i) s.ghost = THRONE;
      emit(s, { t: "collapse", i });
      stabilise(s);
    }
  }
  if (k === "swap") {
    const a = rnd(s.players.length), b = (a + 1 + rnd(s.players.length - 1)) % s.players.length;
    [s.players[a].pos, s.players[b].pos] = [s.players[b].pos, s.players[a].pos];
    emit(s, { t: "swap", a, b });
  }
  if (k === "storm") {
    const flags = TOWERS.filter((i) => s.cells[i]!.flag >= 0);
    if (flags.length) {
      const i = pick(flags);
      s.cells[i]!.flag = -1;
      emit(s, { t: "storm", i });
    }
  }
}

/** the doorways of a cell that face the inside of the board */
const edgeDoors = (i: number) => DIRS.reduce((m, d, k) => (step(i, k) >= 0 ? m | d.bit : m), 0);

function start(s: State) {
  s.players.sort((a, b) => a.hero - b.hero);
  s.cells = Array(W * H).fill(null);
  const make = (r: string, doors: number): Cell => ({ r, d: doors, it: [], flag: -1 });
  // Towers and the throne start with no doorways of their own: one opens only where a
  // neighbouring room has a hallway pointing at it, so a wall between you and a tower
  // really is a wall.
  s.cells[THRONE] = make("crown-room", 0);
  TOWERS.forEach((i) => (s.cells[i] = make("courtyard", 0)));
  s.players.forEach((p, k) => {
    Object.assign(p, newPlayer(p.hero, p.token, p.bot), { pos: STARTS[k] });
    // a foyer in the corner still needs both of its inside walls open to start
    s.cells[STARTS[k]] = make("foyer", edgeDoors(STARTS[k]));
  });
  s.turn = rnd(s.players.length);
  // a rotated order keeps the event wheel at the end of a full round
  s.players = [...s.players.slice(s.turn), ...s.players.slice(0, s.turn)];
  // small compensation for going later
  s.players.forEach((p, k) => { p.gem += k ? 1 : 0; p.sword += k ? 1 : 0; });
  Object.assign(s, { turn: 0, round: 1, bonus: 0, winner: -1, draft: null, ghost: THRONE });
  // each seat's wing is the quarter it came in through
  s.entrances = s.players.map((p) => p.pos);
  beginTurn(s);
}

// ---- bots

function plan(s: State, p: number): { first: number; cost: number } | null {
  const me = s.players[p];
  const danger = s.players.some((_, k) => k !== p && flagsOf(s, k) >= needOf(s));
  const goal = (i: number): number => {
    const c = s.cells[i];
    if (flagsOf(s, p) >= needOf(s)) return i === THRONE ? 0 : -1;
    if (c?.r === "courtyard" && c.flag !== p) {
      if (c.flag >= 0) return danger && flagsOf(s, c.flag) >= needOf(s) ? 0 : 4 - Math.min(2, me.sword * 2);
      return me.key ? 0 : -1;
    }
    if (!me.key && c && (c.it.includes("key") || c.it.includes("chest"))) return 0;
    if (!me.key && !c) return 5;
    return -1;
  };
  const cost = Array(W * H).fill(Infinity) as number[];
  const first = Array(W * H).fill(-1) as number[];
  const done = new Set<number>();
  cost[me.pos] = 0;
  let best: { first: number; cost: number } | null = null;
  for (;;) {
    let i = -1;
    cost.forEach((c, j) => { if (!done.has(j) && c < Infinity && (i < 0 || c < cost[i])) i = j; });
    if (i < 0) break;
    done.add(i);
    if (i !== me.pos) {
      const g = goal(i);
      if (g >= 0 && (!best || cost[i] + g < best.cost)) best = { first: first[i], cost: cost[i] + g };
      if (i === THRONE || hostile(s, p, i)) continue;
    }
    const c = s.cells[i];
    const go = (j: number) => {
      if (j === THRONE && flagsOf(s, p) < needOf(s)) return;
      const o = s.cells[j];
      const w = cost[i] + (o ? (o.r === "trap" ? 2.5 : o.r === "crypt" || j === s.ghost ? 2 : 1) : 1.3) + Math.random() * 0.01;
      if (w < cost[j]) { cost[j] = w; first[j] = i === me.pos ? j : first[i]; }
    };
    for (let k = 0; k < 4; k++) {
      const j = step(i, k);
      if (j < 0) continue;
      if (c && (s.cells[j] ? !isOpen(s.cells, i, k) : !(c.d & DIRS[k].bit) || !mayBuild(s, p, j))) continue;
      go(j);
    }
    if (c?.r === "portal") s.cells.forEach((o, j) => { if (o?.r === "portal" && j !== i) go(j); });
  }
  return best;
}

function botAct(s: State) {
  const p = s.turn, me = s.players[p];
  if (s.phase === "roll") return roll(s);
  if (s.phase === "draft") {
    const dr = s.draft!;
    const entry = DIRS[dirBetween(dr.cell, dr.from)].bit;
    let best = { n: 0, d: 0, v: -Infinity };
    const home = me.pos;
    dr.options.forEach((r, n) => {
      const def = ROOMS[r];
      if (def.cost > me.gem) return;
      for (const d of rotations(r, entry)) {
        s.cells[dr.cell] = { r, d, it: [], flag: -1 };
        me.pos = dr.cell;
        const way = plan(s, p);
        me.pos = home;
        s.cells[dr.cell] = null;
        let v = -(way?.cost ?? 14) * 1.3 - def.cost * 0.6 + Math.random();
        for (const l of def.loot ?? []) v += l === "gem" ? 0.8 : l === "sword" ? 1.5 : me.key ? 2 : 6;
        if (def.effect === "boots") v += def.n! * 0.8;
        if (def.effect === "trap" || def.effect === "ghost") v -= 2;
        if (def.effect === "dice") v += 2.5;
        if (v > best.v) best = { n, d, v };
      }
    });
    return build(s, p, best.n, best.d);
  }
  if (s.phase === "move") {
    const way = plan(s, p);
    const before = s.seq;
    if (way) goTo(s, p, way.first);
    if (s.seq === before) endTurn(s);
  }
}

function roll(s: State) {
  s.dice = [d6(), d6()];
  s.steps = s.dice[0] + s.dice[1];
  s.phase = "move";
  emit(s, { t: "roll", p: s.turn, dice: s.dice });
  if (s.bonus) { s.steps += s.bonus; emit(s, { t: "steps", p: s.turn, n: s.bonus }); }
}

/**
 * When the current player is due to move: bots act once the animation queue drains,
 * humans once their turn clock runs out. `NEVER` means "nothing is scheduled".
 */
export const NEVER = 253402300799000; // 9999-12-31T23:59:59Z, a legal timestamptz

type Schedulable = Pick<State, "phase" | "busy" | "deadline" | "turn"> & { players: { bot: boolean }[] };

export function dueAt(s: Schedulable): number {
  if (s.phase === "lobby" || s.phase === "over") return NEVER;
  const ready = s.busy + (s.phase === "draft" ? 1300 : 450);
  const cur = s.players[s.turn];
  return cur.bot ? ready : Math.max(ready, s.deadline + 1);
}

/** whether `tick` would change anything at `now` — the cheap question the poll path asks */
export const due = (s: Schedulable, now: number) => now >= dueAt(s);

/** moves bots and absent players along; returns true when something changed */
export function tick(s: State, now: number) {
  if (!due(s, now)) return false;
  const cur = s.players[s.turn];
  if (!cur.bot) cur.away = true;
  botAct(s);
  return true;
}

export type Action =
  | { t: "join" }
  | { t: "hero"; hero: number }
  | { t: "bot"; hero: number }
  | { t: "start" }
  | { t: "roll" }
  | { t: "go"; to: number }
  | { t: "pick"; n: number; d: number }
  | { t: "end" }
  | { t: "emote"; e: number }
  | { t: "again" }
  | { t: "leave" };

export function act(s: State, token: string, a: Action) {
  const p = s.players.findIndex((x) => !x.bot && x.token === token);
  const free = [0, 1, 2, 3].filter((h) => !s.players.some((x) => x.hero === h));
  if (a.t === "join") {
    if (p >= 0 || s.phase !== "lobby") return;
    if (free.length) s.players.push(newPlayer(free[0], token, false));
    return;
  }
  if (p < 0) return;
  const me = s.players[p];
  const host = s.players.findIndex((x) => !x.bot) === p;
  me.away = false;

  if (a.t === "emote") { if (a.e >= 0 && a.e < 4 && s.phase !== "lobby") { const b = s.busy; emit(s, { t: "emote", p, e: Math.floor(a.e) }); s.busy = b; } return; }
  if (a.t === "leave") {
    if (s.phase === "lobby") {
      s.players.splice(p, 1);
    } else { me.bot = true; me.token = ""; }
    return;
  }
  if (s.phase === "lobby") {
    if (a.t === "hero" && free.includes(a.hero)) me.hero = a.hero;
    if (a.t === "bot" && host) {
      const b = s.players.findIndex((x) => x.bot && x.hero === a.hero);
      if (b >= 0) s.players.splice(b, 1);
      else if (free.includes(a.hero)) s.players.push(newPlayer(a.hero, "", true));
    }
    if (a.t === "start" && host && s.players.length > 1) start(s);
    return;
  }
  if (s.phase === "over") {
    if (a.t === "again") { s.phase = "lobby"; s.cells = []; s.entrances = []; s.winner = -1; }
    return;
  }
  if (p !== s.turn) return;
  if (a.t === "roll" && s.phase === "roll") roll(s);
  else if (a.t === "go" && s.phase === "move") goTo(s, p, a.to);
  else if (a.t === "pick" && s.phase === "draft") build(s, p, a.n, a.d);
  else if (a.t === "end" && s.phase === "move") endTurn(s);
  else return;
  if (!s.players[s.turn].away && s.turn === p) s.deadline = Math.max(s.busy, Date.now()) + TURN_MS;
}

export type View = Omit<State, "players"> & { players: Omit<Player, "token">[]; me: number; host: boolean; now: number; v: number };

export function view(s: State, token: string, v: number): View {
  const me = s.players.findIndex((x) => !x.bot && x.token === token);
  return {
    ...s,
    players: s.players.map(({ token: _t, ...rest }) => rest),
    me, v, now: Date.now(),
    host: me >= 0 && s.players.findIndex((x) => !x.bot) === me,
  };
}
