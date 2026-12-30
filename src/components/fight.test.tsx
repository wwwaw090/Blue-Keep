import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Fight } from "./Overlays";
import { GUARDIAN, HEROES, SPECIALS, W, act, newGame, view, type State } from "@/game/engine";

const TOKENS = ["a", "b", "c"].map((c) => c.repeat(16));

/** a three-seat table with the golem summoned and the turn marker on a bot */
function encounter(): { s: State; seat: number; me: ReturnType<typeof view> } {
  const s = newGame("TEST");
  act(s, TOKENS[0], { t: "join" });
  act(s, TOKENS[0], { t: "bot", hero: 1 });
  act(s, TOKENS[0], { t: "bot", hero: 2 });
  act(s, TOKENS[0], { t: "start" });
  const seat = s.players.findIndex((p) => !p.bot);
  const me = s.players[seat];
  me.pos = GUARDIAN.tower - W;
  me.key = 1;
  s.cells[GUARDIAN.tower - W] = { r: "hall", d: 15, it: [], flag: -1 };
  s.turn = seat;
  s.phase = "move";
  s.steps = 3;
  act(s, me.token, { t: "go", to: GUARDIAN.tower });
  // a bot walked in, so the turn marker is not on the human when the cards are dealt
  s.turn = (seat + 1) % s.players.length;
  return { s, seat, me: view(s, me.token, 1) };
}

const html = (v: ReturnType<typeof view>) => renderToStaticMarkup(<Fight view={v} pops={[]} onMove={() => {}} />);

describe("the encounter panel", () => {
  it("deals a hand to a seated hero whose turn it is not", () => {
    const { me } = encounter();
    const page = html(me);
    expect(page).toContain("Strike");
    expect(page).toContain("Guard");
    expect(page).toContain(SPECIALS[me.players[me.me].hero].name);
    expect(page).not.toContain("Waiting for");
    // the side-on staging: the stage, the party on the left, the golem turned to face it
    expect(page).toContain("fight-stage");
    // the party stands on its real sprites, under real names
    expect(page).toContain(`/art/hero-${me.players[me.me].hero}.png`);
    expect(page).not.toMatch(/src="\/hero-\d\.png"/);
    expect(page).toContain(HEROES[me.players[me.me].hero].name);
    expect(page).toContain("fight-hand");
    expect(page).toContain("-scale-x-100");
  });

  it("shows only the table to a spectator", () => {
    const { s } = encounter();
    const page = html(view(s, "z".repeat(16), 2));
    expect(page).toContain("Watching");
    expect(page).not.toContain("Strike");
  });

  it("does not trip over a hero number with no seat behind it", () => {
    // waitingOn hands back hero numbers, not seat indexes: a table holding hero 4 crashed the stage
    const { s, seat } = encounter();
    const others = s.players.map((_, i) => i).filter((i) => i !== seat);
    s.players[seat]!.hero = 3;
    s.players[others[0]!]!.hero = 0;
    s.players[others[1]!]!.hero = 1;
    const page = html(view(s, s.players[seat]!.token, 4));
    expect(page).toContain(HEROES[3].name);
    expect(page).toContain("Still to play");
  });

  it("name-tags a support card so a Rally reads as a buff", () => {
    const { s, seat, me } = encounter();
    s.players[seat].hero = 0; // Rally
    s.fight!.picks[seat] = "special";
    const page = renderToStaticMarkup(<Fight view={view(s, s.players[seat].token, 1)} pops={[{ id: 1, side: "hero", p: seat, tone: "buff", text: "RALLY" }]} onMove={() => {}} />);
    expect(page).toContain("RALLY"); // the pop over the hero
    expect(page).toContain(SPECIALS[0].name); // and the card standing on the table
  });

  it("telegraphs the guardian's next move", () => {
    const { s, me } = encounter();
    expect(html(me)).toContain(GUARDIAN.name);
    expect(["Claw", "Slam", "Stomp"].some((n) => html(me).includes(n))).toBe(true);
    expect(s.fight).not.toBeNull();
  });
});
