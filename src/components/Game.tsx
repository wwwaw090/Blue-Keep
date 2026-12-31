"use client";
import { useCallback, useEffect, useState } from "react";
import { GUARDIAN, HEROES, SPECIALS, flagsOf, needOf, type Action, type View } from "@/game/engine";
import { setMuted, sfx, say, unlock } from "@/game/audio";
import { getToken, useGame } from "@/game/useGame";
import { Board, HUE } from "./Board";
import { Draft, Fight, FxLayer, Help, Icon, Victory } from "./Overlays";

async function api(path: string, body: object): Promise<View | null> {
  try {
    const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: getToken(), ...body }) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
const setUrl = (code: string | null, push = false) => {
  const url = code ? `?room=${code}` : location.pathname;
  if (push) history.pushState(null, "", url);
  else history.replaceState(null, "", url);
};

function SoundButton() {
  const [off, setOff] = useState(false);
  return (
    <button type="button" aria-label={off ? "Sound on" : "Sound off"} className="btn blue small" onClick={() => { setMuted(!off); setOff(!off); }}>
      <Icon n={off ? "sound-off" : "sound-on"} className="h-6" />
    </button>
  );
}

export default function Game() {
  const [first, setFirst] = useState<View | null>(null);

  useEffect(() => {
    const on = () => unlock();
    addEventListener("pointerdown", on);
    addEventListener("keydown", on);
    const code = new URLSearchParams(location.search).get("room");
    if (code) void api(`/api/games/${encodeURIComponent(code)}`, { action: { t: "join" } }).then((v) => (v ? setFirst(v) : setUrl(null)));
    // the room is in the URL, so Back should leave the table rather than the whole site
    const pop = () => { if (!new URLSearchParams(location.search).get("room")) setFirst(null); };
    addEventListener("popstate", pop);
    return () => {
      removeEventListener("pointerdown", on);
      removeEventListener("keydown", on);
      removeEventListener("popstate", pop);
    };
  }, []);

  const enter = (v: View) => { setUrl(v.code, true); setFirst(v); };
  const home = useCallback(() => { setUrl(null); setFirst(null); }, []);
  return first ? <Table key={first.code} first={first} home={home} /> : <Home enter={enter} />;
}

function Home({ enter }: { enter: (v: View) => void }) {
  const [code, setCode] = useState("");
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);
  const go = async (path: string, body: object) => {
    sfx("click"); setBusy(true); setBad(false);
    const v = await api(path, body);
    setBusy(false);
    if (v) { enter(v); setTimeout(() => say("welcome"), 500); } else { sfx("lose"); setBad(true); }
  };
  return (
    <main className="scene title flex flex-col items-center justify-between gap-6 px-4 pb-[6vh] pt-[5vh]">
      <h1 className="w-full max-w-3xl"><img src="/art/logo.png" alt="Blue Keep" className="px float-logo mx-auto w-full" /></h1>
      <div className="flex items-end justify-center gap-1 sm:gap-5">
        {[0, 1, 2, 3].map((h) => (
          <figure key={h} className="flex flex-col items-center">
            <Icon n={`hero-${h}`} className="bob mx-0.5 h-[min(17vh,29vw)] sm:h-[22vh]" />
            <figcaption className="mt-1 text-[11px] font-bold uppercase tracking-widest sm:text-sm" style={{ color: HUE[h] }}>{HEROES[h].name}</figcaption>
          </figure>
        ))}
      </div>
      <div className={`panel flex flex-wrap items-center justify-center gap-3 ${bad ? "quake-once" : ""}`}>
        <button type="button" disabled={busy} className="btn gold text-2xl" onClick={() => go("/api/games", { solo: true })}>Play</button>
        <button type="button" disabled={busy} className="btn blue text-2xl" onClick={() => go("/api/games", {})}>Host</button>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (code.length === 4) void go(`/api/games/${code}`, { action: { t: "join" } }); }}>
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4))} placeholder="CODE" aria-label="Game code" autoComplete="off" className="code" />
          <button type="submit" disabled={busy || code.length < 4} className="btn blue text-2xl">Join</button>
        </form>
      </div>
    </main>
  );
}

function Lobby({ view, send, home }: { view: View; send: (a: Action) => void; home: () => void }) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    sfx("click");
    const url = `${location.origin}/?room=${view.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true); setTimeout(() => setCopied(false), 1500);
    } catch { prompt("Link", url); }
  };
  return (
    <main className="scene title flex flex-col items-center justify-center gap-[4vh] px-3">
      <button type="button" onClick={share} className="panel cursor-pointer text-center" aria-label={`Copy invite link for game ${view.code}`}>
        <div className="text-6xl font-bold tracking-[.2em] text-white [text-indent:.2em] sm:text-7xl">{view.code}</div>
        <div className="text-lg text-[#ffd66e]">{copied ? "Copied!" : "Copy invite link"}</div>
      </button>
      <div className="grid grid-cols-4 gap-2 sm:gap-5">
        {[0, 1, 2, 3].map((h) => {
          const k = view.players.findIndex((p) => p.hero === h);
          const p = view.players[k], me = k >= 0 && k === view.me;
          return (
            <div key={h} className={`panel relative flex flex-col items-center gap-1 px-1.5 pt-1.5 ${me ? "ring-4" : ""}`} style={{ filter: me ? `drop-shadow(0 0 12px ${HUE[h]})` : undefined, ...(me ? { borderColor: HUE[h] } : {}) }}>
              <button type="button" disabled={!!p || view.me < 0} aria-label={`Play as ${HEROES[h].name}`} onClick={() => { sfx("click"); send({ t: "hero", hero: h }); }} className={p ? "" : "cursor-pointer"}>
                <Icon n={`hero-${h}`} className={`h-[13vh] sm:h-[24vh] ${p ? "bob" : "opacity-35 brightness-50 hover:opacity-80"}`} />
              </button>
              <div className="text-center leading-none">
                <div className="text-lg font-bold" style={{ color: HUE[h] }}>{HEROES[h].name}</div>
                <div className="text-[10px] uppercase tracking-[.18em] text-white/45">{HEROES[h].title}</div>
                <div className="mt-1 hidden text-[11px] leading-tight text-white/75 sm:block">
                  <b className="text-[#ffd66e]">{SPECIALS[h].name}</b> · {SPECIALS[h].blurb.toLowerCase()}
                </div>
              </div>
              <div className="grid h-11 place-items-center text-xl font-bold" style={{ color: HUE[h] }}>
                {me ? "You" : p && !p.bot ? <Icon n="crown" className="h-9" /> : view.host ? (
                  <button type="button" className={`btn small ${p ? "gold" : "blue"}`} aria-label={p ? "Remove bot" : "Add bot"} onClick={() => { sfx("click"); send({ t: "bot", hero: h }); }}>
                    <span className="text-lg">{p ? "Bot ×" : "+ Bot"}</span>
                  </button>
                ) : p ? "Bot" : null}
              </div>
            </div>
          );
        })}
      </div>
      <p className="max-w-md text-center text-sm text-white/60">
        Tap a champion to play them{view.host ? " · use + Bot to fill the other seats" : ""}
      </p>
      <div className="flex items-center gap-3">
        <button type="button" className="btn blue text-2xl" onClick={() => { send({ t: "leave" }); home(); }}>Back</button>
        {view.host
          ? <button type="button" disabled={view.players.length < 2} className="btn gold pulse-btn text-3xl" onClick={() => { sfx("click"); send({ t: "start" }); }}>Start</button>
          : <Icon n="die-5" className="tumble-slow h-14" />}
      </div>
    </main>
  );
}

function PlayerCard({ view, p }: { view: View; p: number }) {
  const pl = view.players[p], turn = view.turn === p && view.phase !== "over";
  const flags = flagsOf(view, p);
  return (
    <div className={`panel tight flex min-w-0 flex-col items-center gap-1 transition-transform landscape:flex-row landscape:gap-2 ${turn ? "scale-[1.04]" : "opacity-80"}`} style={turn ? { filter: `drop-shadow(0 0 9px ${HUE[pl.hero]})` } : undefined}>
      <Icon n={`hero-${pl.hero}`} className="h-12 landscape:h-[clamp(44px,10vh,92px)]" />
      <div className="min-w-0">
        <div className="text-center text-[11px] font-bold leading-tight landscape:text-left" style={{ color: HUE[pl.hero] }}>{HEROES[pl.hero].name}</div>
        <div className="flex">
          {Array.from({ length: Math.max(needOf(view), flags) }, (_, i) => <Icon key={i} n={i < flags ? `flag-${pl.hero}` : "flag-empty"} className="h-5 landscape:h-[clamp(24px,4.6vh,42px)]" />)}
        </div>
        <div className="mt-1 hidden items-center gap-2 text-lg font-bold text-white landscape:flex">
          {(["gem", "key", "sword"] as const).map((k) => <span key={k} className={`flex items-center ${pl[k] ? "" : "opacity-30"}`}><Icon n={k} className="h-6" />{pl[k]}</span>)}
        </div>
      </div>
    </div>
  );
}

function Table({ first, home }: { first: View; home: () => void }) {
  const { shown, playing, offline, refused, fx, floats, bubbles, shake, pops, send } = useGame(first.code, first, home);
  const [help, setHelp] = useState(false);
  const view = shown!;
  const mine = view.me >= 0 && view.turn === view.me && !playing;
  const inGame = view.phase !== "lobby";

  useEffect(() => {
    if (!inGame) return;
    try {
      if (localStorage.getItem("bk-help")) return;
      localStorage.setItem("bk-help", "1");
    } catch { return; }
    const t = setTimeout(() => setHelp(true), 300);
    return () => clearTimeout(t);
  }, [inGame]);

  const canRoll = mine && view.phase === "roll";
  const roll = useCallback(() => { sfx("click"); void send({ t: "roll" }); }, [send]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.code === "Space" && canRoll && !help) { e.preventDefault(); roll(); } };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [canRoll, help, roll]);
  const go = useCallback((to: number) => void send({ t: "go", to }), [send]);

  if (!inGame) return <Lobby view={view} send={send} home={home} />;
  const pl = view.players[view.me];
  const cur = view.players[view.turn];

  return (
    <main className="scene tabletop grid grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] gap-1 p-2 landscape:grid-cols-[clamp(150px,17vw,230px)_minmax(0,1fr)_clamp(120px,14vw,200px)] landscape:grid-rows-1 landscape:p-3">
      <aside className="flex justify-center gap-1 landscape:flex-col landscape:justify-center landscape:gap-3">
        {view.players.map((p, i) => <PlayerCard key={p.hero} view={view} p={i} />)}
      </aside>

      <Board view={view} mine={mine} floats={floats} bubbles={bubbles} shake={shake} onGo={go} />

      <aside className="z-20 flex flex-wrap items-center justify-between gap-2 landscape:flex-col landscape:flex-nowrap landscape:justify-between">
        <div className="flex gap-1">
          <button type="button" aria-label="Help" className="btn blue small" onClick={() => { sfx("click"); setHelp(true); }}><Icon n="help" className="h-6" /></button>
          <SoundButton />
          <button type="button" aria-label="Leave game" className="btn blue small" onClick={() => { if (confirm("Leave game?")) { void send({ t: "leave" }); home(); } }}><span className="text-xl leading-6">×</span></button>
        </div>

        {pl && (
            <div className="flex gap-1 landscape:order-last">
              {[0, 1, 2, 3].map((e) => <button key={e} type="button" aria-label={`Emote ${e + 1}`} onClick={() => void send({ t: "emote", e })} className="cursor-pointer transition-transform hover:-translate-y-1"><Icon n={`face-${e}`} className="h-9" /></button>)}
            </div>
        )}

        <div className="flex items-center gap-2 landscape:my-auto landscape:flex-col landscape:gap-4">
          {canRoll ? (
            <button type="button" aria-label="Roll dice" onClick={roll} className="dice-btn flex cursor-pointer">
              <Icon n="die-5" className="h-14 -rotate-6 landscape:h-[clamp(52px,6vw,84px)]" /><Icon n="die-3" className="h-14 rotate-6 landscape:h-[clamp(52px,6vw,84px)]" />
            </button>
          ) : (
            <div className={`panel tight flex items-center gap-2 ${view.phase === "roll" ? "opacity-60" : ""}`} aria-label={`${view.steps} steps left`}>
              <Icon n="boots" className="h-10 landscape:h-[clamp(40px,5vw,68px)]" />
              <b key={view.steps} className="land min-w-9 text-center text-4xl text-white landscape:text-6xl">{view.steps}</b>
            </div>
          )}
          <button type="button" aria-label="End turn" disabled={!(mine && view.phase === "move")} onClick={() => { sfx("click"); void send({ t: "end" }); }} className="btn gold"><Icon n="next" className="h-7" /></button>
          {!cur.bot && view.phase !== "over" && view.phase !== "fight" && (
            <div className="hidden h-3 w-32 border-2 border-black bg-black/60 landscape:block">
              <div key={view.deadline} className="h-full origin-left" style={{ background: HUE[cur.hero], animation: `drain ${Math.max(1, view.deadline - view.now)}ms linear forwards` }} />
            </div>
          )}
        </div>

        {pl && (
          <div className="flex flex-col items-center gap-2">
            <div className="panel tight flex gap-2 text-2xl font-bold text-white landscape:gap-3">
              {(["gem", "key", "sword"] as const).map((k) => (
                <span key={k} className={`flex items-center landscape:flex-col ${pl[k] ? "" : "opacity-35"}`}><Icon n={k} className="h-7 landscape:h-10" /><b key={pl[k]} className="land">{pl[k]}</b></span>
              ))}
            </div>
          </div>
        )}
      </aside>

      {view.phase === "fight" && view.fight && (
        <Fight view={view} pops={pops} onMove={(move) => { sfx("click"); void send({ t: "fight", move }); }} />
      )}
      {view.phase === "draft" && view.draft && !playing && <Draft key={view.draft.cell} view={view} mine={mine} onPick={(n, d) => { sfx("click"); void send({ t: "pick", n, d }); }} />}
      <p className="sr-only" role="status">
        {view.phase === "over"
          ? `${HEROES[view.players[view.winner]?.hero ?? 0].name} wins in round ${view.round}`
          : view.phase === "fight" && view.fight
            ? `${GUARDIAN.name}: ${view.fight.hp} of ${view.fight.max} left, round ${view.fight.round} of ${GUARDIAN.rounds}.`
            : `Round ${view.round}. ${HEROES[cur.hero].name}'s turn.`}
      </p>
      <FxLayer fx={fx} view={view} />
      {view.phase === "over" && !playing && <Victory view={view} onAgain={() => void send({ t: "again" })} onHome={home} />}
      {help && <Help need={needOf(view)} onClose={() => { sfx("click"); setHelp(false); }} />}
      {offline && <div className="fixed left-1/2 top-3 z-50 -translate-x-1/2"><div className="panel tight text-white">Reconnecting…</div></div>}
      {refused && <div className="fixed left-1/2 top-3 z-50 -translate-x-1/2"><div className="panel tight text-white">That move did not go through — tap it again</div></div>}
    </main>
  );
}
