"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Action, Ev, View, WheelKind } from "./engine";
import { say, sfx } from "./audio";
import { SPECIALS } from "./engine";

export type Fx =
  | { k: "dice"; p: number; dice: number[]; rolling: boolean }
  | { k: "wheel"; kind: WheelKind; stage: number }
  | { k: "turn"; p: number }
  | { k: "ready"; p: number };
export interface Floater { id: number; at: number; icon: string; n: number }
/** a number or a word that pops over the encounter: damage, an item lost, a card's buff */
export interface Pop { id: number; side: "foe" | "hero"; p?: number; text: string; tone: "hit" | "loss" | "gain" | "buff" }

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function getToken() {
  let t = "";
  try { t = localStorage.getItem("bk-token") ?? ""; } catch { /* private mode */ }
  if (!t) {
    t = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    try { localStorage.setItem("bk-token", t); } catch { /* private mode */ }
  }
  return t;
}

export function useGame(code: string | null, first: View | null, onGone: () => void) {
  const [shown, setShown] = useState<View | null>(first);
  const [playing, setPlaying] = useState(false);
  const [offline, setOffline] = useState(false);
  const [refused, setRefused] = useState(false);
  const [fx, setFx] = useState<Fx | null>(null);
  const [floats, setFloats] = useState<Floater[]>([]);
  const [bubbles, setBubbles] = useState<Record<number, number>>({});
  const [shake, setShake] = useState(false);

  const cur = useRef<View | null>(first);
  const queue = useRef<View[]>([]);
  const running = useRef(false);
  const version = useRef(first?.v ?? 0);
  const lastEv = useRef(first?.seq ?? 0);
  const sending = useRef(false);

  const [pops, setPops] = useState<Pop[]>([]);
  const popId = useRef(0);
  const pop = useCallback((side: Pop["side"], text: string, tone: Pop["tone"], p?: number) => {
    const id = ++popId.current;
    setPops((x) => [...x, { id, side, text, tone, p }]);
    setTimeout(() => setPops((x) => x.filter((y) => y.id !== id)), 1150);
  }, []);

  const float = useCallback((id: number, at: number, icon: string, n: number) => {
    setFloats((f) => [...f, { id, at, icon, n }]);
    setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), 1300);
  }, []);

  const play = useCallback(async (e: Ev) => {
    const edit = (f: (v: View) => void) => {
      const next = structuredClone(cur.current!);
      f(next);
      cur.current = next;
      setShown(next);
    };
    const me = cur.current!.me;
    switch (e.t) {
      case "turn":
        edit((v) => { v.turn = e.p; v.phase = "roll"; v.steps = 0; });
        if (e.p === me) { sfx("turn"); say("yourturn"); }
        setFx({ k: "turn", p: e.p });
        await sleep(e.p === me ? 850 : 450);
        setFx(null);
        break;
      case "roll": {
        sfx("dice");
        setFx({ k: "dice", p: e.p, dice: e.dice, rolling: true });
        await sleep(850);
        setFx({ k: "dice", p: e.p, dice: e.dice, rolling: false });
        await sleep(600);
        setFx(null);
        if (e.dice.length > 1) edit((v) => { v.steps = e.dice[0] + e.dice[1]; v.phase = "move"; });
        break;
      }
      case "move":
        sfx(e.warp ? "portal" : "step");
        edit((v) => { v.players[e.p].pos = e.to; v.steps = Math.max(0, v.steps - 1); });
        await sleep(290);
        break;
      case "draft":
        sfx("cards");
        if (e.p === me) say("choose");
        break;
      case "place":
        sfx("place");
        edit((v) => { v.cells[e.i] = e.cell; v.draft = null; v.phase = "move"; });
        await sleep(450);
        break;
      case "item":
        edit((v) => {
          v.players[e.p][e.k] += e.n;
          const c = v.cells[e.at];
          if (c && e.n > 0 && v.players[e.p].pos === e.at) c.it = [];
        });
        if (e.n > 0) sfx(e.k);
        float(e.id, e.at, e.k, e.n);
        await sleep(190);
        break;
      case "steps":
        edit((v) => { v.steps = Math.max(0, v.steps + e.n); });
        sfx(e.trap ? "trap" : "boots");
        float(e.id, cur.current!.players[e.p].pos, e.trap ? "trap" : "boots", e.n);
        await sleep(350);
        break;
      case "flag":
        edit((v) => { const c = v.cells[e.i]; if (c) c.flag = e.p; });
        sfx("capture"); say("tower");
        await sleep(1200);
        break;
      case "ready":
        say("throne");
        setFx({ k: "ready", p: e.p });
        await sleep(1500);
        setFx(null);
        break;
      case "ghost":
        sfx("ghost");
        edit((v) => { v.ghost = e.to; });
        await sleep(e.p >= 0 ? 900 : 350);
        break;
      case "wheel": {
        setFx({ k: "wheel", kind: e.k, stage: 0 });
        await sleep(60);
        setFx({ k: "wheel", kind: e.k, stage: 1 });
        for (let gap = 60; gap < 420; gap *= 1.14) { sfx("tick", 0.4); await sleep(gap); }
        setFx({ k: "wheel", kind: e.k, stage: 2 });
        say("w-" + e.k);
        await sleep(1200);
        setFx(null);
        break;
      }
      case "loot":
        edit((v) => { const c = v.cells[e.i]; if (c) c.it = e.it; });
        sfx("gem", 0.35);
        await sleep(200);
        break;
      case "collapse":
        sfx("quake"); setShake(true);
        await sleep(350);
        edit((v) => { v.cells[e.i] = null; });
        await sleep(400);
        setShake(false);
        break;
      case "storm":
        sfx("wind");
        edit((v) => { const c = v.cells[e.i]; if (c) c.flag = -1; });
        await sleep(700);
        break;
      case "swap":
        sfx("portal");
        edit((v) => { const p = v.players; [p[e.a].pos, p[e.b].pos] = [p[e.b].pos, p[e.a].pos]; });
        await sleep(600);
        break;
      case "win":
        sfx("win", 0.8); setTimeout(() => say("crowned"), 900);
        await sleep(700);
        break;
      case "guardian":
        sfx("quake"); say("tower");
        edit((v) => {
          v.phase = "fight";
          v.fight = { tower: e.tower, by: e.by, from: v.players[e.by].pos, hp: e.hp, max: e.max, round: e.round, intent: e.intent, picks: v.players.map(() => null) };
        });
        await sleep(900);
        break;
      case "pick": {
        edit((v) => { if (v.fight) v.fight.picks[e.p] = e.move; });
        const pl = cur.current!.players[e.p];
        if (e.move === "special") pop("hero", SPECIALS[pl.hero].name.toUpperCase(), "buff", e.p);
        else if (e.p !== me) sfx(e.move === "strike" ? "sword" : "click", 0.25);
        break;
      }
      case "hit":
        sfx("sword", 0.5);
        pop("foe", `-${e.dmg}`, "hit");
        await sleep(220);
        break;
      case "wound":
        edit((v) => { if (v.fight) v.fight.hp = e.hp; });
        sfx("trap", 0.4);
        setShake(true);
        setTimeout(() => setShake(false), 320);
        await sleep(360);
        break;
      case "claw":
        sfx("lose");
        pop("hero", "−1 item", "loss", e.p);
        await sleep(320);
        break;
      case "safe":
        sfx("click", 0.3);
        pop("hero", "blocked", "buff", e.p);
        await sleep(200);
        break;
      case "round":
        edit((v) => { if (v.fight) { v.fight.round = e.round; v.fight.intent = e.intent; v.fight.picks = v.players.map(() => null); } });
        break;
      case "mend":
        edit((v) => { if (v.fight) v.fight.hp = e.hp; });
        sfx("gem", 0.5);
        pop("foe", "+2", "gain");
        await sleep(260);
        break;
      case "slain":
        sfx("win", 0.7);
        edit((v) => { v.fight = null; v.phase = "move"; });
        await sleep(900);
        break;
      case "repel":
        sfx("lose");
        edit((v) => { v.fight = null; v.phase = "move"; });
        await sleep(700);
        break;
      case "emote":
        sfx("emote");
        setBubbles((b) => ({ ...b, [e.p]: e.e }));
        setTimeout(() => setBubbles((b) => { const n = { ...b }; delete n[e.p]; return n; }), 2200);
        break;
    }
  }, [float, pop]);

  const receive = useCallback(async (v: View) => {
    if (v.v < version.current) return;
    version.current = v.v;
    queue.current.push(v);
    if (running.current) return;
    running.current = true;
    while (queue.current.length) {
      const next = queue.current.shift()!;
      const fresh = next.events.filter((e) => e.id > lastEv.current);
      lastEv.current = Math.max(lastEv.current, next.seq);
      const was = cur.current;
      const skip = !was || was.phase === "lobby" || next.phase === "lobby" || document.hidden || fresh.length > 50;
      if (!skip && fresh.length) {
        setPlaying(true);
        for (const e of fresh) await play(e);
      } else if (skip && was?.phase === "lobby" && next.phase !== "lobby") {
        sfx("capture", 0.4);
        if (next.turn === next.me && next.phase === "roll") say("yourturn");
      }
      cur.current = next;
      setShown(next);
    }
    setPlaying(false);
    running.current = false;
  }, [play]);

  const goneRef = useRef(onGone);
  useEffect(() => { goneRef.current = onGone; });

  useEffect(() => {
    if (!code) return;
    let stop = false, fails = 0;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const res = await fetch(`/api/games/${code}?v=${version.current}`, { headers: { "x-token": getToken() }, cache: "no-store" });
        if (stop) return;
        if (res.status === 404) { goneRef.current(); return; }
        if (!res.ok) throw new Error();
        if (res.status === 200) void receive(await res.json());
        fails = 0; setOffline(false);
      } catch { if (++fails > 2) setOffline(true); }
      if (!stop) timer = setTimeout(poll, document.hidden ? 2500 : 600);
    };
    void poll();
    return () => { stop = true; clearTimeout(timer); };
  }, [code, receive]);

  const send = useCallback(async (action: Action) => {
    if (!code || sending.current) return;
    sending.current = true;
    try {
      const res = await fetch(`/api/games/${code}`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: getToken(), action }),
      });
      if (res.ok) void receive(await res.json());
      // a refused move used to vanish without a trace, which is how a whole card went dead
      else if (res.status === 400) { setRefused(true); setTimeout(() => setRefused(false), 2400); }
    } catch { /* the poll reports connection trouble */ }
    sending.current = false;
  }, [code, receive]);

  return { shown, playing, offline, refused, fx, floats, bubbles, shake, pops, send };
}
