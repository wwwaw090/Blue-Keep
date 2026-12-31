import { H, W, type Action } from "./engine";

/**
 * The HTTP boundary: nothing from a request body becomes an `Action` until it is
 * checked here. A client is not trusted to send a well-shaped object — `{ t: "pick",
 * n: "toString" }` used to reach `ROOMS[options[n]]` and throw.
 */
export const validToken = (t: unknown): t is string => typeof t === "string" && /^[a-z0-9]{16,64}$/.test(t);

export const validCode = (c: unknown): c is string => typeof c === "string" && /^[A-Z]{4}$/.test(c);

const int = (v: unknown, lo: number, hi: number): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null;

export function parseAction(input: unknown): Action | null {
  if (!input || typeof input !== "object") return null;
  const a = input as Record<string, unknown>;
  switch (a.t) {
    case "join":
    case "start":
    case "roll":
    case "end":
    case "again":
    case "leave":
      return { t: a.t };
    case "hero": {
      const hero = int(a.hero, 0, 3);
      return hero === null ? null : { t: "hero", hero };
    }
    case "bot": {
      const hero = int(a.hero, 0, 3);
      return hero === null ? null : { t: "bot", hero };
    }
    case "go": {
      const to = int(a.to, 0, W * H - 1);
      return to === null ? null : { t: "go", to };
    }
    case "pick": {
      // index into the three drafted rooms, and a doorway bitmask
      const n = int(a.n, 0, 2);
      const d = int(a.d, 0, 15);
      return n === null || d === null ? null : { t: "pick", n, d };
    }
    case "fight": {
      // every card in the hand: strike, guard, and the character's own special
      const move = a.move === "strike" || a.move === "guard" || a.move === "special" ? a.move : null;
      return move === null ? null : { t: "fight", move };
    }
    case "emote": {
      const e = int(a.e, 0, 3);
      return e === null ? null : { t: "emote", e };
    }
    default:
      return null;
  }
}
