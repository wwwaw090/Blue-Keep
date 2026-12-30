"use client";
import { useEffect, useRef, useState } from "react";
import { DIRS, GUARDIAN, HEROES, INTENTS, ROOMS, SPECIALS, WHEEL, canPlay, dirBetween, needOf, rotations, waitingOn, type Intent, type Move, type View } from "@/game/engine";
import type { Pop } from "@/game/useGame";
import type { Fx } from "@/game/useGame";
import { sfx } from "@/game/audio";
import { HUE } from "./Board";
import { Room } from "./Room";

export const Icon = ({ n, className = "" }: { n: string; className?: string }) => (
  <img src={`/art/${n}.png`} alt="" draggable={false} className={`px max-w-none ${className}`} />
);

function Die({ n, rolling, size = "size-24" }: { n: number; rolling: boolean; size?: string }) {
  const [face, setFace] = useState(n);
  useEffect(() => {
    if (!rolling) return;
    const t = setInterval(() => setFace(1 + Math.floor(Math.random() * 6)), 75);
    return () => clearInterval(t);
  }, [rolling]);
  return <Icon n={`die-${rolling ? face : n}`} className={`${size} ${rolling ? "tumble" : "land"}`} />;
}

export function FxLayer({ fx, view }: { fx: Fx | null; view: View }) {
  if (!fx) return null;
  const hero = (p: number) => view.players[p]?.hero ?? 0;
  if (fx.k === "turn")
    return (
      <div className="pointer-events-none fixed inset-0 z-40 grid place-items-center">
        <div className="slide-by flex w-full items-center justify-center py-2" style={{ background: `linear-gradient(90deg,transparent,${HUE[hero(fx.p)]}dd,transparent)` }}>
          <Icon n={`hero-${hero(fx.p)}`} className="h-32" />
          {fx.p === view.me && <Icon n="die-6" className="h-16" />}
        </div>
      </div>
    );
  if (fx.k === "dice")
    return (
      <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center gap-4">
        {fx.dice.map((n, i) => <Die key={i} n={n} rolling={fx.rolling} />)}
      </div>
    );
  if (fx.k === "ready")
    return (
      <div className="pointer-events-none fixed inset-0 z-40 grid place-items-center bg-black/50">
        <div className="pop flex items-end gap-3">
          <Icon n={`hero-${hero(fx.p)}`} className="h-36" />
          {Array.from({ length: needOf(view) }, (_, i) => <Icon key={i} n={`flag-${hero(fx.p)}`} className="h-20" />)}
          <Icon n="next" className="h-12 self-center" />
          <Icon n="throne" className="glow h-44" />
        </div>
      </div>
    );
  const idx = WHEEL.indexOf(fx.kind);
  const icon = ["gem", "quake", "key", "ghost", "chest", "swap", "boots", "storm"][idx];
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/60">
      <div className="relative size-[min(80vw,64vh)]">
        <img src="/art/wheel.png" alt="" className="px size-full" style={{ transform: `rotate(${fx.stage ? 1440 - idx * 45 : 0}deg)`, transition: "transform 3s cubic-bezier(.12,.7,.2,1)" }} />
        <span className="arrow absolute -top-5 left-1/2 -translate-x-1/2 scale-150" style={{ borderTopColor: "#fff", animation: "none" }} />
        {fx.stage === 2 && <div className="absolute inset-0 grid place-items-center"><Icon n={icon} className="pop h-[45%] drop-shadow-[0_0_20px_#fff]" /></div>}
      </div>
    </div>
  );
}

function Perks({ room }: { room: string }) {
  const r = ROOMS[room];
  const out: { i: string; n?: string }[] = (r.loot ?? []).map((l) => ({ i: l }));
  if (r.effect === "boots") out.push({ i: "boots", n: `+${r.n}` });
  if (r.effect === "trap") out.push({ i: "boots", n: "−2" });
  if (r.effect === "dice") out.push({ i: "boots", n: "+" }, { i: "die-5" });
  if (r.effect === "portal") out.push({ i: "swap" });
  if (r.effect === "ghost") out.push({ i: "ghost" });
  return (
    <div className="flex h-9 items-center justify-center gap-1 text-xl font-bold text-[#4a2c18] sm:h-11">
      {out.map((o, k) => <span key={k} className="flex items-center">{o.n}<Icon n={o.i} className="h-8 sm:h-10" /></span>)}
    </div>
  );
}

export function Draft({ view, mine, onPick }: { view: View; mine: boolean; onPick: (n: number, d: number) => void }) {
  const dr = view.draft!;
  const side = dirBetween(dr.cell, dr.from);
  const entry = DIRS[side]?.bit ?? 0;
  const pl = view.players[view.turn];
  const [turns, setTurns] = useState([0, 0, 0]);
  const edge = ["left-1/2 top-0 -translate-x-1/2 -translate-y-1/3", "right-0 top-1/2 translate-x-1/3 -translate-y-1/2", "bottom-0 left-1/2 -translate-x-1/2 translate-y-1/4", "left-0 top-1/2 -translate-x-1/3 -translate-y-1/2"][side];
  return (
    <div className={`fixed inset-0 z-30 flex items-center justify-center gap-2 sm:gap-7 ${mine ? "bg-[#060c1ecc]" : "pointer-events-none"}`}>
      {dr.options.map((room, n) => {
        const def = ROOMS[room];
        const rots = rotations(room, entry);
        const d = rots[turns[n] % rots.length];
        const poor = def.cost > pl.gem;
        return (
          <div key={room} className={`deal flex flex-col items-center gap-3 ${mine ? "" : "scale-75 opacity-90"}`} style={{ animationDelay: `${n * 90}ms` }}>
            <button type="button" disabled={!mine || poor} onClick={() => onPick(n, d)} aria-label={`Build ${def.name}, costs ${def.cost} gems`}
              className={`parchment card relative w-[29vw] max-w-56 ${poor ? "brightness-50 saturate-50" : "cursor-pointer"}`}>
              <div className="relative aspect-square w-full">
                <Room room={room} doors={d} />
                <Icon n={`hero-${pl.hero}`} className={`absolute z-10 h-[34%] ${edge}`} />
              </div>
              <div className="pt-1 text-center text-sm font-bold leading-tight text-[#4a2c18] sm:text-xl">{def.name}</div>
              <Perks room={room} />
              <div className="absolute -right-2 -top-3 flex">
                {Array.from({ length: def.cost }, (_, k) => <Icon key={k} n="gem" className="-ml-3 h-9 sm:h-12" />)}
              </div>
            </button>
            {mine && (
              <button type="button" aria-label="Rotate room" onClick={() => { sfx("click"); setTurns((t) => t.map((x, k) => (k === n ? x + 1 : x))); }}
                className={`btn blue ${rots.length > 1 ? "" : "invisible"}`}><Icon n="rotate" className="h-7" /></button>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function Help({ need, onClose }: { need: number; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  // a dialog that cannot be dismissed by keyboard is a trap
  useEffect(() => close.current?.focus(), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [onClose]);

  const rows: [string, string[]][] = [
    ["Roll. Walk.", ["die-5", "next", "boots"]],
    ["Step out. Build.", ["blueprint", "next", "room-garden"]],
    ["Key takes tower.", ["key", "tower", "flag-0"]],
    [`${need} flags. Throne. Win!`, [...Array(need).fill("flag-0"), "next", "throne"]],
  ];
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={onClose}
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-[#060c1ee0] p-4">
      <div onClick={(e) => e.stopPropagation()} className="flex w-full max-w-3xl flex-col items-center gap-4">
        <h2 id="help-title" className="sr-only">How to play</h2>
        <div className="grid w-full grid-cols-2 gap-3 sm:gap-5">
          {rows.map(([text, icons], i) => (
            <div key={text} className="parchment deal flex flex-col items-center gap-3" style={{ animationDelay: `${i * 130}ms` }}>
              <div className="flex h-20 items-center justify-center gap-1 sm:h-32 sm:gap-3">
                {icons.map((n, k) => <Icon key={k} n={n} className={n === "next" ? "h-6 sm:h-9" : icons.length > 3 && n !== "throne" ? "h-9 sm:h-16" : "h-14 sm:h-24"} />)}
              </div>
              <div className="text-center text-base font-bold text-[#4a2c18] sm:text-2xl">{text}</div>
            </div>
          ))}
        </div>
        <button ref={close} type="button" onClick={onClose} className="btn blue text-xl">Close</button>
      </div>
    </div>
  );
}

export function Victory({ view, onAgain, onHome }: { view: View; onAgain: () => void; onHome: () => void }) {
  const hero = view.players[view.winner]?.hero ?? 0;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="victory-title" className="fixed inset-0 z-40 grid place-items-center overflow-hidden bg-[#060c1ed0]">
      <h2 id="victory-title" className="sr-only">Hero {hero + 1} wins</h2>
      {Array.from({ length: 46 }, (_, i) => (
        <span key={i} className="confetti" style={{ left: `${(i * 37) % 100}%`, background: HUE[i % 4], animationDelay: `${(i % 12) * 0.23}s`, animationDuration: `${2.4 + (i % 5) * 0.4}s` }} />
      ))}
      <div className="pop flex flex-col items-center">
        <div className="relative flex h-[56vh] max-h-[460px] items-end justify-center">
          <Icon n="throne" className="glow h-full" />
          <Icon n={`hero-${hero}`} className="absolute bottom-[8%] h-[58%]" />
        </div>
        <div className="mt-5 flex gap-4">
          {view.me >= 0 && <button type="button" onClick={onAgain} className="btn gold text-2xl">Again</button>}
          <button type="button" onClick={onHome} className="btn blue text-2xl">Home</button>
        </div>
      </div>
    </div>
  );
}

/**
 * The guardian encounter, staged side-on: the party lines up on the left, the guardian holds
 * the right with its telegraphed move floating above its head, and the hand fans along the
 * bottom. There is no clock — the round resolves the moment the last card is played.
 */
const INTENT_ICON: Record<Intent, string> = { claw: "sword", slam: "quake", stomp: "gem" };
const SPECIAL_ICON: Record<number, string> = { 0: "crown", 1: "sword", 2: "lock", 3: "ghost" };
const TONE: Record<Pop["tone"], string> = {
  hit: "text-[#ffd66e] text-4xl sm:text-5xl",
  loss: "text-[#ff7b7b] text-lg",
  gain: "text-[#7fe08a] text-2xl",
  buff: "text-[#8fd6ff] text-sm tracking-wide",
};

function Card({ move, icon, name, blurb, kind, played, disabled, fan, onClick }: {
  move: Move; icon: string; name: string; blurb: string; kind: string; played: boolean; disabled: boolean; fan: string; onClick: () => void;
}) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} aria-label={`${name}: ${blurb}`}
      className={`fcard parchment card relative flex w-[27vw] max-w-36 flex-col items-center gap-1 p-2 sm:w-36 ${disabled ? "brightness-[.8] saturate-[.6]" : "cursor-pointer"} ${played ? "ring-4 ring-[#ffd66e]" : ""}`}
      style={{ ["--r" as string]: fan }}>
      <Icon n={icon} className="h-8 sm:h-11" />
      <b className="text-center text-sm leading-tight text-[#4a2c18] sm:text-lg">{name}</b>
      <span className="text-center text-[10px] leading-tight text-[#4a2c18]/80">{blurb}</span>
      <span className="mt-0.5 w-full border-t-2 border-[#4a2c18]/25 pt-0.5 text-center text-[9px] uppercase tracking-[.16em] text-[#4a2c18]/70">{kind}</span>
      {played && <span className="absolute -top-3 rounded bg-[#ffd66e] px-1 text-[10px] font-bold text-[#2a1a0c]">PLAYED</span>}
    </button>
  );
}

export function Fight({ view, onMove, pops }: { view: View; onMove: (m: Move) => void; pops: Pop[] }) {
  const f = view.fight!;
  const playable = canPlay(view);
  const mine = view.me >= 0 ? f.picks[view.me] : null;
  const waiting = waitingOn(view);
  const hp = Math.max(0, Math.round((f.hp / f.max) * 100));
  const intent = INTENTS[f.intent];
  // the support cards already on the table, so a Rally is visible before the round even lands
  const support = f.picks
    .map((m, p) => (m === "special" ? { p, hero: view.players[p].hero } : null))
    .filter((x): x is { p: number; hero: number } => !!x && x.hero !== 1)
    .map((x) => ({ ...x, card: SPECIALS[x.hero] }));
  const over = (side: Pop["side"], p?: number) =>
    pops
      .filter((x) => x.side === side && (p === undefined || x.p === p))
      .map((x) => <span key={x.id} className={`fight-pop absolute left-1/2 top-2 -translate-x-1/2 whitespace-nowrap font-bold drop-shadow-[2px_2px_0_#000] ${TONE[x.tone]}`}>{x.text}</span>);

  return (
    <div className="fight-stage fixed inset-0 z-40 flex flex-col overflow-hidden" role="dialog"
      aria-label={`${GUARDIAN.name}, ${f.hp} of ${f.max} health, round ${f.round}`}>
      {/* the move the guardian is about to make, over the field */}
      <div className="flex justify-end px-3 pt-2 sm:px-8">
        <div className="intent flex w-max max-w-[80%] items-center gap-2 border-2 border-black bg-[#101a33] px-2 py-1">
          <Icon n={INTENT_ICON[f.intent]} className="h-6" />
          <b className="text-[#ffd66e]">{intent.name}</b>
          <span className="hidden text-sm text-white/75 sm:inline">{intent.blurb}</span>
        </div>
      </div>

      <div className="relative flex flex-1 items-end justify-between gap-2 px-2 pb-1 sm:px-8">
        {/* the party, each hero under whatever card they have played */}
        <div className="flex items-end gap-0.5 sm:gap-3">
          {view.players.map((p, i) => {
            const pick = f.picks[i];
            return (
              <figure key={i} className="relative flex flex-col items-center">
                {over("hero", i)}
                <img src={`/art/hero-${p.hero}.png`} alt={HEROES[p.hero].name} draggable={false}
                  className={`px h-24 sm:h-36 ${pick ? "" : "opacity-70"} ${i === view.me ? "drop-shadow-[0_0_10px_#ffd66e]" : ""}`} />
                <figcaption className={`mt-1 flex items-center gap-1 border-2 px-1.5 py-0.5 ${pick ? "border-[#ffd66e] bg-black/50" : "border-white/15"}`}>
                  <Icon n={pick === "guard" ? "door" : pick === "special" ? SPECIAL_ICON[p.hero] : pick === "strike" ? "sword" : "panel"}
                    className={`h-3.5 ${pick ? "" : "opacity-20"}`} />
                  <span className={`text-[11px] font-bold leading-none ${i === view.me ? "text-[#ffd66e]" : "text-white/70"}`}>{HEROES[p.hero].name}</span>
                </figcaption>
              </figure>
            );
          })}
        </div>

        {/* the guardian */}
        <div className="relative flex w-[46%] max-w-[22rem] flex-col items-end">
          {over("foe")}
          <img src="/art/golem.png" alt={GUARDIAN.name} draggable={false}
            className={`px h-36 -scale-x-100 sm:h-56 ${f.intent === "stomp" ? "guardian-mend" : "guardian-ready"}`} />
          <div className="w-full">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm text-white/70">Round {f.round}/{GUARDIAN.rounds}</span>
              <b className="land text-lg text-white drop-shadow-[2px_2px_0_#000] sm:text-2xl">{f.hp} / {f.max}</b>
            </div>
            <div className="h-4 w-full border-2 border-black bg-black/70">
              <div className="h-full bg-gradient-to-r from-[#ff8a3d] to-[#d8483f] transition-[width] duration-500" style={{ width: `${hp}%` }} />
            </div>
            <div className="text-right text-sm text-white/70">{GUARDIAN.name}</div>
          </div>
        </div>
      </div>

      {/* the floor, and the hand */}
      <div className="fight-floor px-1 pb-2 pt-2">
        {view.me >= 0 && <div className="fight-hand flex items-end justify-center gap-1 sm:gap-3">
          <Card move="strike" icon="sword" name="Strike" kind="Attack" blurb="2 damage · a sword makes it 4" fan="-7deg"
            played={mine === "strike"} disabled={!playable} onClick={() => onMove("strike")} />
          <Card move="guard" icon="door" name="Guard" kind="Guard" blurb="Keeps you out of its reach" fan="0deg"
            played={mine === "guard"} disabled={!playable} onClick={() => onMove("guard")} />
          {view.me >= 0 && (
            <Card move="special" icon={SPECIAL_ICON[view.players[view.me].hero]} name={SPECIALS[view.players[view.me].hero].name}
              kind="Skill" blurb={SPECIALS[view.players[view.me].hero].blurb} fan="7deg"
              played={mine === "special"} disabled={!playable} onClick={() => onMove("special")} />
          )}
        </div>}
        {support.length > 0 && (
          <div className="mt-1 flex flex-wrap justify-center gap-1">
            {support.map((x) => (
              <span key={x.p} className="intent-in flex items-center gap-1 border-2 border-black bg-[#101a33] px-2 py-0.5 text-xs text-white/85">
                <Icon n={SPECIAL_ICON[x.hero]} className="h-4" />
                <b className="text-[#ffd66e]">{x.card.name}</b>
                <span className="hidden sm:inline">{x.card.blurb.toLowerCase()}</span>
                <span className={x.p === view.me ? "text-[#ffd66e]" : "text-white/50"}>· {HEROES[x.hero].name}</span>
              </span>
            ))}
          </div>
        )}
        <p className="mt-1 text-center text-sm text-white/75">
          {view.me < 0
            ? "Watching"
            : mine
              ? "Card played — the rest of the table is choosing"
              : waiting.length
                ? `Still to play: ${waiting.map((h) => view.players[h].hero).map((h) => HEROES[h].name).join(", ")}`
                : "Resolving…"}
        </p>
      </div>
    </div>
  );
}
