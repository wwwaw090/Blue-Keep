"use client";
import { useEffect, useRef, useState } from "react";
import { DIRS, GUARDIAN, INTENTS, ROOMS, SPECIALS, WHEEL, dirBetween, needOf, rotations, type Intent, type Move, type View } from "@/game/engine";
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
 * The guardian encounter. There is no clock: everyone plays a card and the round resolves
 * as soon as the last one lands. The golem telegraphs its next move above its head, so the
 * table can answer it with a guard, a ward or a feint.
 */
const INTENT_ICON: Record<Intent, string> = { claw: "sword", slam: "quake", stomp: "gem" };
const SPECIAL_ICON: Record<number, string> = { 0: "crown", 1: "sword", 2: "lock", 3: "ghost" };

function Card({ icon, name, blurb, disabled, onClick }: { icon: string; name: string; blurb: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} aria-label={`${name}: ${blurb}`}
      className={`parchment card flex w-[26vw] max-w-40 flex-col items-center gap-1 p-2 ${disabled ? "brightness-75 saturate-50" : "cursor-pointer"}`}>
      <Icon n={icon} className="h-9 sm:h-12" />
      <b className="text-center text-sm leading-tight text-[#4a2c18] sm:text-lg">{name}</b>
      <span className="text-center text-[10px] leading-tight text-[#4a2c18]/80 sm:text-xs">{blurb}</span>
    </button>
  );
}

export function Fight({ view, mine, onMove }: { view: View; mine: boolean; onMove: (m: Move) => void }) {
  const f = view.fight!;
  const me = view.players[view.me];
  const minePick = mine ? f.picks[view.me] : null;
  const waiting = view.players.filter((_, i) => !f.picks[i]);
  const hp = Math.round((f.hp / f.max) * 100);
  const intent = INTENTS[f.intent];
  return (
    <div className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-black/75 py-3">
      <div className="panel flex w-[min(94vw,52rem)] flex-col gap-2 p-3 sm:gap-3 sm:p-4" role="dialog"
        aria-label={`${GUARDIAN.name}, ${f.hp} of ${f.max} health, round ${f.round}`}>
        {/* the guardian, with the move it is about to make floating over its head */}
        <div className="relative flex justify-center pt-9">
          <div className="intent absolute left-1/2 top-0 flex w-max max-w-[92%] -translate-x-1/2 items-center gap-2 border-2 border-black bg-[#101a33] px-2 py-1">
            <Icon n={INTENT_ICON[f.intent]} className="h-6" />
            <b className="text-[#ffd66e]">{intent.name}</b>
            <span className="hidden text-sm text-white/75 sm:inline">{intent.blurb}</span>
          </div>
          <img src="/art/golem.png" alt={GUARDIAN.name} draggable={false} className={`px h-32 sm:h-44 ${f.intent === "stomp" ? "guardian-mend" : "guardian-ready"}`} />
        </div>

        <div className="flex items-center gap-2">
          <div className="h-5 flex-1 border-2 border-black bg-black/60">
            <div className="h-full bg-[#d8483f] transition-[width] duration-300" style={{ width: `${hp}%` }} />
          </div>
          <span className="land shrink-0 text-lg text-white">{f.hp}/{f.max}</span>
          <span className="shrink-0 text-sm text-white/70">Round {f.round}/{GUARDIAN.rounds}</span>
        </div>

        {/* who is at the table, and the card each of them has played */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {view.players.map((p, i) => {
            const pick = f.picks[i];
            return (
              <div key={i} className={`flex flex-col items-center gap-0.5 border-2 px-2 py-1 ${pick ? "border-[#ffd66e] bg-black/40" : "border-white/15 bg-black/20"}`}>
                <Icon n={`face-${p.hero}`} className={`h-8 ${pick ? "" : "opacity-60"}`} />
                <Icon n={pick === "guard" ? "door" : pick === "special" ? SPECIAL_ICON[p.hero] : pick === "strike" ? "sword" : "panel"}
                  className={`h-4 ${pick ? "" : "opacity-15"}`} />
                <span className={`text-[10px] leading-none ${i === view.me ? "text-[#ffd66e]" : "text-white/60"}`}>H{p.hero + 1}</span>
              </div>
            );
          })}
        </div>

        {mine && !minePick ? (
          <div className="flex items-start justify-center gap-2">
            <Card icon="sword" name="Strike" blurb="2 damage · a sword makes it 4" disabled={false} onClick={() => onMove("strike")} />
            <Card icon="door" name="Guard" blurb="Keeps you out of its reach" disabled={false} onClick={() => onMove("guard")} />
            <Card icon={SPECIAL_ICON[me.hero]} name={SPECIALS[me.hero].name} blurb={SPECIALS[me.hero].blurb} disabled={false} onClick={() => onMove("special")} />
          </div>
        ) : (
          <p className="text-center text-lg text-white/80">
            {minePick
              ? "Card played — waiting for the table"
              : waiting.length
                ? `Waiting for ${waiting.map((p) => `Hero ${p.hero + 1}`).join(", ")}`
                : "Resolving…"}
          </p>
        )}
      </div>
    </div>
  );
}
