import { describe, expect, it } from "vitest";
import { parseAction, validCode, validToken } from "./action";

describe("parseAction", () => {
  it("accepts the actions the client actually sends", () => {
    expect(parseAction({ t: "roll" })).toEqual({ t: "roll" });
    expect(parseAction({ t: "go", to: 13 })).toEqual({ t: "go", to: 13 });
    expect(parseAction({ t: "pick", n: 2, d: 5 })).toEqual({ t: "pick", n: 2, d: 5 });
    expect(parseAction({ t: "hero", hero: 3 })).toEqual({ t: "hero", hero: 3 });
    expect(parseAction({ t: "emote", e: 0 })).toEqual({ t: "emote", e: 0 });
  });

  it("lets every card in the encounter hand through", () => {
    // a dropped "special" here is a card that looks playable and does nothing when clicked
    expect(parseAction({ t: "fight", move: "strike" })).toEqual({ t: "fight", move: "strike" });
    expect(parseAction({ t: "fight", move: "guard" })).toEqual({ t: "fight", move: "guard" });
    expect(parseAction({ t: "fight", move: "special" })).toEqual({ t: "fight", move: "special" });
    expect(parseAction({ t: "fight", move: "cheat" })).toBeNull();
    expect(parseAction({ t: "fight" })).toBeNull();
  });

  it("rejects the payload that used to throw inside the rules", () => {
    // these reach ROOMS[options[n]] in the engine, which is why the boundary validates
    expect(parseAction({ t: "pick", n: "toString", d: 5 })).toBeNull();
    expect(parseAction({ t: "pick", n: "__proto__", d: 5 })).toBeNull();
    expect(parseAction({ t: "pick", n: 0.5, d: 5 })).toBeNull();
    expect(parseAction({ t: "pick", n: 0, d: 16 })).toBeNull();
    expect(parseAction({ t: "pick", n: -1, d: 5 })).toBeNull();
    expect(parseAction({ t: "pick", n: 0, d: "x" })).toBeNull();
  });

  it("rejects out-of-range coordinates and unknown actions", () => {
    expect(parseAction({ t: "go", to: 63 })).toBeNull();
    expect(parseAction({ t: "go", to: -1 })).toBeNull();
    expect(parseAction({ t: "go", to: "1" })).toBeNull();
    expect(parseAction({ t: "hero", hero: 4 })).toBeNull();
    expect(parseAction({ t: "emote", e: 9 })).toBeNull();
    expect(parseAction({ t: "nope" })).toBeNull();
    expect(parseAction(null)).toBeNull();
    expect(parseAction("roll")).toBeNull();
    expect(parseAction([])).toBeNull();
  });

  it("does not let a prototype key through", () => {
    for (const t of ["constructor", "toString", "__proto__", "hasOwnProperty"]) {
      expect(parseAction({ t })).toBeNull();
    }
  });
});

describe("validToken", () => {
  it("accepts what the browser generates", () => {
    expect(validToken("0123456789abcdef")).toBe(true);
    expect(validToken("a".repeat(64))).toBe(true);
  });
  it("rejects anything else", () => {
    expect(validToken("")).toBe(false);
    expect(validToken("short")).toBe(false);
    expect(validToken("A".repeat(16))).toBe(false);
    expect(validToken("a".repeat(65))).toBe(false);
    expect(validToken(null)).toBe(false);
    expect(validToken(42)).toBe(false);
  });
});

describe("validCode", () => {
  it("accepts the four-letter codes the server hands out", () => {
    expect(validCode("BCDF")).toBe(true);
  });
  it("rejects everything else", () => {
    expect(validCode("bcd")).toBe(false);
    expect(validCode("BCDFG")).toBe(false);
    expect(validCode("ABC1")).toBe(false);
    expect(validCode(undefined)).toBe(false);
  });
});
