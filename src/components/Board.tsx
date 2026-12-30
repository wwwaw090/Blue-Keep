"use client";
import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ANY, H, ROOMS, THRONE, W, flagsOf, needOf, pathTo, reach, wingOf, type View } from "@/game/engine";
import type { Floater } from "@/game/useGame";
import { Room, shownDoors } from "./Room";

const TILT = 24;

function Stand({ i, dx = 0.5, dy = 0.9, h, children, move, z = 1 }: { i: number; dx?: number; dy?: number; h: number; children: ReactNode; move?: boolean; z?: number }) {
  const style: CSSProperties = {
    left: `calc(var(--c) * ${(i % W) + dx})`, top: `calc(var(--c) * ${Math.floor(i / W) + dy})`, height: `calc(var(--c) * ${h})`,
    transform: `translate(-50%, -100%) translateZ(${z}px) rotateX(-${TILT}deg)`, transformOrigin: "50% 100%",
    transition: move ? "left .27s ease-in-out, top .27s ease-in-out" : undefined,
  };
  return <div className="pointer-events-none absolute flex justify-center" style={style}>{children}</div>;
}

interface Props {
  view: View; mine: boolean; floats: Floater[]; bubbles: Record<number, number>; shake: boolean; onGo: (to: number) => void;
}

function BoardView({ view, mine, floats, bubbles, shake, onGo }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [c, setC] = useState(60);
  const [hover, setHover] = useState(-1);
  useEffect(() => {
    const el = box.current!;
    const fit = () => setC(Math.max(30, Math.floor(Math.min((el.clientWidth - 8) / (W + 0.75), (el.clientHeight - 12) / (H * 0.95 + 0.7)))));
    fit();
    const o = new ResizeObserver(fit);
    o.observe(el);
    return () => o.disconnect();
  }, []);

  const { cells, players } = view;
  const active = mine && view.phase === "move";
  // the movement helpers take the subset of a state a board has, so no cast is needed
  const spots = useMemo(() => (active ? reach(view, view.me, view.steps).dist : null), [active, view]);
  const trail = useMemo(
    () => (active && hover >= 0 ? pathTo(view, view.me, hover, view.steps) ?? [] : []),
    [active, hover, view],
  );
  const best = Math.max(0, ...players.map((_, p) => flagsOf(view, p)));
  const need = needOf(view);

  return (
    <div ref={box} className="board-wrap grid size-full min-h-0 place-items-center overflow-visible" style={{ perspective: 1500 }}>
      <div className={shake ? "quake" : ""} style={{ transformStyle: "preserve-3d" }}>
        <div className="board relative" style={{ "--c": `${c}px`, width: c * W, height: c * H, transform: `translateY(${c * 0.12}px) rotateX(${TILT}deg)` } as CSSProperties}>
          <div className="board-edge" />
          {cells.map((cell, i) => {
            const d = spots?.get(i);
            const onTrail = trail.includes(i);
            return (
              <button
                key={i}
                type="button"
                aria-label={cell ? ROOMS[cell.r].name : "Unbuilt room"}
                disabled={d === undefined}
                onPointerEnter={(e) => e.pointerType === "mouse" && setHover(i)}
                onPointerLeave={() => setHover(-1)}
                onClick={() => { setHover(-1); onGo(i); }}
                className={`absolute block ${d !== undefined ? "cursor-pointer" : ""}`}
                style={{ left: (i % W) * c, top: Math.floor(i / W) * c, width: c, height: c }}
              >
                <img src="/art/blueprint.png" alt="" draggable={false} className="px absolute inset-0 size-full" />
                {!cell && (() => {
                  const wing = wingOf(view, i);
                  const own = wing === view.me;
                  const hue = wing === ANY ? "#ffd66e" : HUE[players[wing]?.hero ?? 0];
                  return <span className="absolute inset-0" style={{ background: hue, opacity: own ? 0.22 : wing === ANY ? 0.12 : 0.08 }} />;
                })()}
                {cell && cell.owner !== undefined && cell.owner >= 0 && (
                  <span className="absolute inset-0" style={{ boxShadow: `inset 0 0 0 ${c * 0.04}px ${HUE[players[cell.owner]?.hero ?? 0]}55` }} />
                )}
                {cell && (
                  <span key={cell.r} className="room-in absolute inset-0 block">
                    <Room room={cell.r} doors={shownDoors(cells, i, cell)} />
                  </span>
                )}
                {cell && cell.flag >= 0 && <span className="absolute inset-0" style={{ boxShadow: `inset 0 0 0 ${c * 0.07}px ${HUE[players[cell.flag]?.hero ?? 0]}` }} />}
                {d !== undefined && <span className={`absolute inset-0 ${cell ? "spot" : "spot-new"}`} />}
                {d !== undefined && !cell && <img src="/art/plus.png" alt="" className="px pulse absolute left-[32%] top-[32%] size-[36%]" />}
                {onTrail && <span className="absolute left-[38%] top-[38%] size-[24%] border-2 border-black bg-white" />}
                {view.phase === "draft" && view.draft?.cell === i && <span className="spot-new absolute inset-0" />}
              </button>
            );
          })}

          {cells.map((cell, i) => {
            if (!cell) return null;
            if (cell.r === "courtyard") {
              const hero = cell.flag >= 0 ? players[cell.flag]?.hero : -1;
              return (
                <Stand key={i} i={i} dy={0.68} h={1.12}>
                  <img src="/art/tower.png" alt="" className="px h-full max-w-none" />
                  {hero >= 0
                    ? <img key={hero} src={`/art/flag-${hero}.png`} alt="" className="px flag-in absolute bottom-[84%] left-[42%] h-[52%] max-w-none" />
                    : <img src="/art/key.png" alt="" className="px bob absolute bottom-[96%] h-[30%] max-w-none" />}
                </Stand>
              );
            }
            if (i === THRONE) {
              const open = best >= need;
              return (
                <Stand key={i} i={i} dy={0.8} h={1.25}>
                  <img src="/art/throne.png" alt="" className={`px h-full max-w-none ${open ? "glow" : ""}`} />
                  {!open && <img src="/art/lock.png" alt="" className="px absolute bottom-[12%] h-[42%] max-w-none" />}
                </Stand>
              );
            }
            return cell.it.map((it, k) => (
              <Stand key={`${i}-${k}`} i={i} dx={0.5 + (k - (cell.it.length - 1) / 2) * 0.3} dy={0.7} h={0.42}>
                <img src={`/art/${it}.png`} alt="" className="px bob h-full max-w-none" />
              </Stand>
            ));
          })}

          <Stand i={view.ghost} dx={view.ghost === THRONE ? 0.86 : 0.74} dy={0.6} h={0.55} move>
            <img src="/art/ghost.png" alt="" className="px bob h-full max-w-none opacity-90" />
          </Stand>

          {players.map((p, k) => {
            const mates = players.filter((o) => o.pos === p.pos);
            const at = mates.indexOf(p) - (mates.length - 1) / 2;
            const turn = view.turn === k && view.phase !== "over";
            return (
              <Stand key={p.hero} i={p.pos} dx={0.5 + at * 0.34} dy={0.94} h={1.02} move z={2}>
                <span className="absolute -bottom-[4%] h-[14%] w-[70%] rounded-[50%] bg-black/45" />
                <img key={p.pos} src={`/art/hero-${p.hero}.png`} alt="" className={`px hop relative h-full max-w-none ${turn ? "turn-glow" : ""}`} />
                {turn && <span className="arrow absolute -top-[26%]" style={{ borderTopColor: HUE[p.hero] }} />}
                {bubbles[k] !== undefined && <img src={`/art/face-${bubbles[k]}.png`} alt="" className="px pop absolute bottom-full h-[60%] max-w-none" />}
              </Stand>
            );
          })}

          {floats.map((f) => (
            <Stand key={f.id} i={f.at} dy={0.1} h={0.45} z={30}>
              <span className="float-up flex items-center gap-1 text-[calc(var(--c)*.36)] font-bold text-white [text-shadow:0_2px_0_#000,2px_0_0_#000,-2px_0_0_#000,0_-2px_0_#000]">
                {f.n > 0 ? "+" : "−"}{Math.abs(f.n)}
                <img src={`/art/${f.icon}.png`} alt="" className="px h-[calc(var(--c)*.42)] max-w-none" />
              </span>
            </Stand>
          ))}
        </div>
      </div>
    </div>
  );
}
export const HUE = ["#e5533a", "#3f8cf0", "#4fbf54", "#f7c23c"];
export const Board = memo(BoardView);
