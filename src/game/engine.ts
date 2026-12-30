// Blue Keep rules. Pure functions over a JSON state: the server runs them, the client reuses `reach`.

export const W = 9;
export const H = 7;
export const THRONE = 31; // centre
export const TOWERS = [13, 49, 28, 34]; // top, bottom, left, right
export const STARTS = [0, 62, 8, 54];
/**
 * The first guardian of the keep. Its tower cannot be claimed by walking in any more: the
 * whole table fights it together, in real time, and the hero who summoned it gets the flag.
 */
export const GUARDIAN = { name: "Stone Golem", tower: TOWERS[0], per: 9, rounds: 6 };
/**
 * The golem's health grows with the table, so a full party of swords cannot end it in one
 * round and a pair cannot finish it without using theirs. At nine health per hero a fight
 * runs three or four hands, which is long enough to read the telegraph and answer it.
 */
export const guardianHp = (players: number) => GUARDIAN.per * Math.max(2, players);
/** how long after the last animation a seat left to a bot starts choosing */
const PICK_MS = 400;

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

export interface Cell { r: string; d: number; it: Loot[]; flag: number }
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
  | { t: "flag"; i: number; p: number }
  | { t: "guardian"; tower: number; by: number; hp: number; max: number; round: number; intent: Intent }
  | { t: "pick"; p: number; move: Move; sword: boolean }
  | { t: "hit"; p: number; dmg: number; sword: boolean }
  | { t: "wound"; hp: number; max: number; dmg: number }
  | { t: "claw"; p: number }
  /** a guard (or a Ward) turned the guardian away, so the card visibly did something */
  | { t: "safe"; p: number }
  | { t: "round"; tower: number; round: number; intent: Intent }
  | { t: "mend"; hp: number; max: number }
  | { t: "slain"; tower: number; by: number }
  | { t: "repel"; tower: number; p: number }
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

/** what a hero does in one round of the encounter */
export type Move = "strike" | "guard" | "special";

/** the attack the golem has telegraphed for this round */
export type Intent = "claw" | "slam" | "stomp";

export const INTENTS: Record<Intent, { name: string; blurb: string }> = {
  claw: { name: "Claw", blurb: "One hero who did not guard loses an item" },
  slam: { name: "Slam", blurb: "Every hero who did not guard loses an item" },
  stomp: { name: "Stomp", blurb: "The golem knits itself back together: +2 health" },
};

/** the third card, one per hero: the thing only that character can do */
export const SPECIALS: Record<number, { name: string; blurb: string }> = {
  0: { name: "Rally", blurb: "Every strike this round hits one harder" },
  1: { name: "Cleave", blurb: "Three damage, and it costs no sword" },
  2: { name: "Ward", blurb: "Nobody loses an item this round" },
  3: { name: "Feint", blurb: "The golem's intent fizzles" },
};

/** who sits in each seat: the lobby, the table and the encounter all name the same four */
export const HEROES: Record<number, { name: string; title: string; blurb: string }> = {
  0: { name: "Vesper", title: "the Fox", blurb: "A duellist in a scarlet cloak, and she fights better with an audience." },
  1: { name: "Merrit", title: "the Owl", blurb: "Has already read this fight, and it ends badly for the golem." },
  2: { name: "Pip", title: "the Frog", blurb: "Lantern in hand and herbs in pocket, keeping the whole table standing." },
  3: { name: "Jasper", title: "the Cat", blurb: "Never fights fair, and never lets anyone pocket the cutlery." },
};

export interface Fight {
  /** the tower the guardian holds */
  tower: number;
  /** the seat that summoned it, which claims the tower if the table wins */
  by: number;
  /** where that hero stood before stepping in, so a retreat has somewhere to go */
  from: number;
  hp: number;
  max: number;
  round: number;
  /** what the golem will do at the end of this round, telegraphed to the whole table */
  intent: Intent;
  /** one choice per seat, filled in as people act; the round resolves when all are in */
  picks: (Move | null)[];
}

export interface State {
  code: string;
  phase: "lobby" | "roll" | "move" | "draft" | "fight" | "over";
  players: Player[];
  turn: number;
  round: number;
  steps: number;
  bonus: number;
  dice: number[];
  cells: (Cell | null)[];
  ghost: number;
  used: number[];
  draft: { cell: number; from: number; options: string[] } | null;
  /** the encounter in progress, or null */
  fight: Fight | null;
  winner: number;
  events: Ev[];
  seq: number;
  busy: number;
  deadline: number;
}

const DUR: Record<string, number> = {
  roll: 1500, move: 300, place: 500, flag: 1300, wheel: 4300, ghost: 900,
  steps: 350, item: 200, collapse: 700, storm: 700, swap: 600, loot: 200, turn: 500, win: 1000,
  guardian: 1400, pick: 120, hit: 260, wound: 500, claw: 420, round: 500, slain: 1600, repel: 1200,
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
    cells: [], ghost: THRONE, used: [], draft: null, fight: null, winner: -1,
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
};

export const flagsOf = (s: Pick<BoardState, "cells">, p: number) => s.cells.filter((c) => c?.flag === p).length;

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

/** every square the player can walk to with the given steps */
export function reach(s: BoardState, p: number, max: number) {
  const from = s.players[p].pos;
  const dist = new Map<number, number>([[from, 0]]);
  const prev = new Map<number, number>();
  const queue = [from];
  while (queue.length) {
    const i = queue.shift()!, d = dist.get(i)!;
    const c = s.cells[i];
    if (d >= max || !c || (i !== from && i === THRONE)) continue;
    const next: number[] = [];
    for (let k = 0; k < 4; k++) {
      const j = step(i, k);
      if (j < 0) continue;
      if (!s.cells[j]) { if (c.d & DIRS[k].bit) next.push(j); }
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

// ---- the guardian encounter
// One guardian holds one tower. Walking in with a key summons it instead of claiming the
// tower, and then the table plays a hand of cards together: every seat picks strike, guard
// or their own special, the round resolves the moment the last card is played, and the
// golem's next move is telegraphed above its head so everyone can answer it.

function rollIntent(): Intent {
  const r = rnd(10);
  return r < 4 ? "claw" : r < 7 ? "slam" : "stomp";
}

function summon(s: State, tower: number, by: number, from: number) {
  const hp = guardianHp(s.players.length);
  const intent = rollIntent();
  s.phase = "fight";
  s.fight = { tower, by, from, hp, max: hp, round: 1, intent, picks: s.players.map(() => null) };
  emit(s, { t: "guardian", tower, by, hp, max: hp, round: 1, intent });
  s.deadline = Math.max(Date.now(), s.busy) + TURN_MS;
}

/** a seat's choice for this round; one per round, and only while the fight is on */
function choose(s: State, p: number, move: Move) {
  const f = s.fight;
  if (!f || f.picks[p]) return;
  f.picks[p] = move;
  emit(s, { t: "pick", p, move, sword: move === "strike" && s.players[p].sword > 0 });
}

/** a seat the bots play: a bot, or a human who has walked away from the table */
const auto = (pl: Player) => pl.bot || pl.away;

/** the round is over as soon as every seat has played a card */
function maybeResolve(s: State) {
  if (s.fight && s.fight.picks.every(Boolean)) resolveFight(s);
}

const holdsItem = (pl: Player) => pl.gem + pl.key + pl.sword > 0;

function fightTick(s: State, now: number): boolean {
  const f = s.fight!;
  let changed = false;
  // the turn clock still applies: a seat that sits out its minute is played by the bots,
  // which is what stops an encounter waiting forever on someone who walked away
  if (now >= s.deadline) {
    s.players.forEach((pl, p) => {
      if (!f.picks[p] && !auto(pl)) { pl.away = true; changed = true; }
    });
  }
  if (now >= s.busy + PICK_MS) {
    s.players.forEach((pl, p) => {
      if (!f.picks[p] && auto(pl)) { choose(s, p, "strike"); changed = true; }
    });
  }
  if (changed) maybeResolve(s);
  return changed;
}

function resolveFight(s: State) {
  const f = s.fight!;
  const hero = (p: number) => s.players[p].hero;
  const played = (n: number) => f.picks.some((m, p) => m === "special" && hero(p) === n);
  const rally = played(0), ward = played(2), feint = played(3);

  let dmg = 0;
  f.picks.forEach((move, p) => {
    if (move === "strike") {
      const sword = s.players[p].sword > 0;
      if (sword) gain(s, p, "sword", -1);
      const hit = 2 + (sword ? 2 : 0) + (rally ? 1 : 0);
      dmg += hit;
      emit(s, { t: "hit", p, dmg: hit, sword });
    } else if (move === "special" && hero(p) === 1) {
      const hit = 3 + (rally ? 1 : 0);
      dmg += hit;
      emit(s, { t: "hit", p, dmg: hit, sword: false });
    }
  });
  f.hp = Math.max(0, f.hp - dmg);
  emit(s, { t: "wound", hp: f.hp, max: f.max, dmg });

  if (f.hp === 0) {
    // the table wins: the hero who summoned it claims the tower outright
    const c = s.cells[f.tower]!;
    const pl = s.players[f.by];
    if (pl.key > 0) gain(s, f.by, "key", -1);
    c.flag = f.by;
    s.fight = null;
    s.phase = "move";
    s.steps = 0; // a capture is the climax of a turn
    emit(s, { t: "slain", tower: f.tower, by: f.by });
    emit(s, { t: "flag", i: f.tower, p: f.by });
    if (flagsOf(s, f.by) === needOf(s)) emit(s, { t: "ready", p: f.by });
    settle(s);
    return;
  }

  // the telegraphed move lands, unless a feint talks it out of the room
  if (!feint) {
    if (f.intent === "stomp") {
      if (!ward) {
        f.hp = Math.min(f.max, f.hp + 2);
        emit(s, { t: "mend", hp: f.hp, max: f.max });
      }
    } else {
      const safe = (p: number) => ward || f.picks[p] === "guard";
      const open = s.players.map((_, p) => p).filter((p) => !safe(p) && holdsItem(s.players[p]));
      const targets = f.intent === "slam" ? open : open.length ? [pick(open)] : [];
      targets.forEach((p) => { emit(s, { t: "claw", p }); takeOne(s, p, -1); });
      // a guard that held, or that shut a slam on everyone, is worth seeing: the card did something
      s.players.forEach((pl, p) => {
        if (f.picks[p] === "guard" && holdsItem(pl)) emit(s, { t: "safe", p });
      });
    }
  }

  if (f.round >= GUARDIAN.rounds) {
    // the table could not finish it: the summoner is driven back out of the tower
    const pl = s.players[f.by];
    f.hp = f.max;
    s.fight = null;
    s.phase = "move";
    s.steps = 0;
    pl.pos = f.from;
    emit(s, { t: "repel", tower: f.tower, p: f.by });
    emit(s, { t: "move", p: f.by, to: pl.pos, warp: false });
    settle(s);
    return;
  }

  f.round++;
  f.intent = rollIntent();
  f.picks = s.players.map(() => null);
  emit(s, { t: "round", tower: f.tower, round: f.round, intent: f.intent });
  s.deadline = Math.max(Date.now(), s.busy) + TURN_MS;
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
    // a key claims an empty tower; a tower someone already holds stays theirs, because
    // nobody fights over the keep any more
    if (c.flag === -1 && pl.key > 0 && i === GUARDIAN.tower) {
      summon(s, i, p, from);
      return false;
    }
    if (c.flag === -1 && pl.key > 0) {
      gain(s, p, "key", -1);
      c.flag = p;
      emit(s, { t: "flag", i, p });
      if (flagsOf(s, p) === needOf(s)) emit(s, { t: "ready", p });
      s.steps = 0; // a capture is the climax of a turn
    }
    return s.steps > 0;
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
  const entry = DIRS[dirBetween(dr.cell, dr.from)].bit;
  const rots = rotations(r, entry);
  const d = rots.includes(doors) ? doors : rots[0];
  if (ROOMS[r].cost) gain(s, p, "gem", -ROOMS[r].cost);
  s.cells[dr.cell] = { r, d, it: [...(ROOMS[r].loot ?? [])], flag: -1 };
  emit(s, { t: "place", i: dr.cell, cell: { r, d, it: [...(ROOMS[r].loot ?? [])], flag: -1 } });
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
  s.phase = "roll"; s.steps = 0; s.used = [];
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
  beginTurn(s);
}

// ---- bots

function plan(s: State, p: number): { first: number; cost: number } | null {
  const me = s.players[p];
  const goal = (i: number): number => {
    const c = s.cells[i];
    if (flagsOf(s, p) >= needOf(s)) return i === THRONE ? 0 : -1;
    if (c?.r === "courtyard" && c.flag !== p) {
      if (c.flag >= 0) return 6; // held by someone else: nothing to win here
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
      if (i === THRONE) continue;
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
      if (c && (s.cells[j] ? !isOpen(s.cells, i, k) : !(c.d & DIRS[k].bit))) continue;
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

type Schedulable = Pick<State, "phase" | "busy" | "deadline" | "turn" | "fight"> & { players: { bot: boolean; away?: boolean }[] };

export function dueAt(s: Schedulable): number {
  if (s.phase === "lobby" || s.phase === "over") return NEVER;
  if (s.phase === "fight" && s.fight) {
    // the round resolves the moment the last card is played, so there is no fight clock:
    // what is scheduled here is a seat the bots play still owing a card, or the turn clock
    // expiring on a human who has gone quiet
    const open = s.fight.picks.map((m, p) => (m ? null : s.players[p])).filter(Boolean);
    if (!open.length) return NEVER;
    return open.some((pl) => pl!.bot || pl!.away) ? s.busy + PICK_MS : s.deadline;
  }
  const ready = s.busy + (s.phase === "draft" ? 1300 : 450);
  const cur = s.players[s.turn];
  return cur.bot ? ready : Math.max(ready, s.deadline + 1);
}

/** whether `tick` would change anything at `now` — the cheap question the poll path asks */
export const due = (s: Schedulable, now: number) => now >= dueAt(s);

/** moves bots and absent players along; returns true when something changed */
export function tick(s: State, now: number) {
  if (!due(s, now)) return false;
  if (s.phase === "fight") return fightTick(s, now);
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
  | { t: "fight"; move: Move }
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
    if (a.t === "again") { s.phase = "lobby"; s.cells = []; s.fight = null; s.winner = -1; }
    return;
  }
  // an encounter is played at once, not in turn order: anyone may choose any time
  if (s.phase === "fight") {
    if (a.t === "fight") { choose(s, p, a.move); maybeResolve(s); }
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

/**
 * Whether this caller has a card left to play in the encounter. Whose turn it is must not
 * come into it: any seat may be the one that summoned the guardian, and the hand belongs to
 * every seated hero. A spectator (`me === -1`) never has one.
 */
export const canPlay = (v: View) => v.phase === "fight" && !!v.fight && v.me >= 0 && !v.fight.picks[v.me];

/** the heroes the encounter is still waiting on, by hero number */
export const waitingOn = (v: View) => (v.fight ? v.players.filter((_, i) => !v.fight!.picks[i]).map((p) => p.hero) : []);
