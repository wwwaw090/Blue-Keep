"use client";
// Small Web Audio mixer: effects overlap, narration queues, music loops underneath.

const SFX = "click step dice place cards gem key sword boots trap ghost portal clash tick quake capture lose turn wind emote win".split(" ");
const SAY = "welcome yourturn choose tower steal throne crowned duel w-gems w-keys w-loot w-ghost w-quake w-swap w-boots w-storm".split(" ").map((s) => "say-" + s);

let ctx: AudioContext | null = null;
let master: GainNode;
let musicGain: GainNode;
const buffers = new Map<string, AudioBuffer>();
let speechEnd = 0;
let muted = false;

async function load(name: string) {
  try {
    const res = await fetch(`/audio/${name}.mp3`);
    buffers.set(name, await ctx!.decodeAudioData(await res.arrayBuffer()));
  } catch { /* a missing sound never blocks the game */ }
}

/** browsers only allow sound after a click, so this runs on the first one */
export function unlock() {
  if (ctx) { if (ctx.state === "suspended") void ctx.resume(); return; }
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 1;
  master.connect(ctx.destination);
  musicGain = ctx.createGain();
  musicGain.gain.value = 0.16;
  musicGain.connect(master);
  void Promise.all([...SFX, ...SAY].map(load));
  void load("music").then(() => {
    const b = buffers.get("music");
    if (!b) return;
    const src = ctx!.createBufferSource();
    src.buffer = b; src.loop = true; src.loopStart = 0.03; src.loopEnd = b.duration - 0.03;
    src.connect(musicGain); src.start();
  });
}

function start(name: string, vol: number, at = 0) {
  const b = buffers.get(name);
  if (!ctx || !b) return 0;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = b; g.gain.value = vol;
  src.connect(g); g.connect(master);
  src.start(at);
  return b.duration;
}

export const sfx = (name: string, vol = 0.55) => void start(name, vol);

export function say(name: string) {
  if (!ctx) return;
  const at = Math.max(ctx.currentTime, speechEnd);
  if (at - ctx.currentTime > 1.6) return; // skip rather than narrate the past
  const d = start("say-" + name, 1, at);
  if (!d) return;
  speechEnd = at + d - 0.35;
  musicGain.gain.setTargetAtTime(0.07, at, 0.1);
  musicGain.gain.setTargetAtTime(0.16, speechEnd, 0.4);
}

export function setMuted(m: boolean) {
  muted = m;
  if (ctx) master.gain.value = m ? 0 : 1;
}
