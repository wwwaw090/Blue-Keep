"""Synthesises every sound effect, the music loop and the narration.

pip install numpy lameenc piper-tts
python3 tools/make_audio.py [path/to/voice.onnx]   (voice is optional)
"""
import os, sys
import numpy as np
import lameenc

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "audio")
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(46)


def save(name, x, sr=SR, peak=0.8, rate=96):
    x = np.asarray(x, float)
    x = x / (np.abs(x).max() + 1e-9) * peak
    e = lameenc.Encoder()
    e.set_bit_rate(rate); e.set_in_sample_rate(sr); e.set_channels(1); e.set_quality(3)
    data = e.encode((x * 32767).astype(np.int16).tobytes()) + e.flush()
    open(os.path.join(OUT, name + ".mp3"), "wb").write(bytes(data))


def T(d): return np.arange(int(SR * d)) / SR
def hz(n): return 440 * 2 ** ((n - 69) / 12)


def tone(f0, d, f1=None, kind="sq", decay=5, attack=.004):
    t = T(d)
    f = np.linspace(f0, f1 or f0, len(t))
    p = np.cumsum(f) / SR
    w = {"sq": np.sign(np.sin(2 * np.pi * p)) * .6,
         "tri": 2 * np.abs(2 * (p % 1) - 1) - 1,
         "sin": np.sin(2 * np.pi * p),
         "bell": np.sin(2 * np.pi * p) + .5 * np.sin(2 * np.pi * p * 2.76) * np.exp(-t * 9)}[kind]
    return w * np.exp(-t * decay) * np.minimum(1, t / attack)


def noise(d, decay=20, smooth=1):
    n = rng.uniform(-1, 1, int(SR * d))
    if smooth > 1:
        n = np.convolve(n, np.ones(smooth) / smooth, "same") * smooth ** .5
    return n * np.exp(-T(d) * decay)


def mix(d, *parts):
    out = np.zeros(int(SR * d))
    for at, x, g in parts:
        i = int(at * SR); x = x[:max(0, len(out) - i)]
        out[i:i + len(x)] += x * g
    return out


def arp(notes, gap, d=.3, kind="sq", decay=8):
    return mix(gap * len(notes) + d, *[(i * gap, tone(hz(n), d, kind=kind, decay=decay), .5) for i, n in enumerate(notes)])


def echo(x, delay=.12, g=.35, n=3):
    out = np.zeros(len(x) + int(SR * delay * n))
    for k in range(n + 1):
        i = int(SR * delay * k); out[i:i + len(x)] += x * g ** k
    return out


# ---- effects
save("click", mix(.08, (0, tone(900, .05, 600, decay=50), .6)), peak=.4)
save("step", mix(.14, (0, noise(.08, 60, 12), .7), (0, tone(170, .1, 90, "sin", 35), 1)), peak=.6)
save("dice", mix(1.0, *[(t, noise(.06, 70, 3) + mix(.06, (0, tone(f, .05, kind="tri", decay=60), .8)), g)
     for t, f, g in [(0, 900, .5), (.09, 1100, .6), (.17, 800, .6), (.27, 1200, .7), (.38, 950, .7), (.52, 1050, .8), (.68, 700, .9), (.8, 600, 1)]]))
save("place", mix(.7, (0, tone(90, .3, 160, "tri", 3), .25), (.22, noise(.3, 14, 30), 1), (.22, tone(120, .35, 45, "sin", 10), 1.3), (.3, arp([72, 79], .07), .25)))
save("cards", mix(.5, *[(i * .11, noise(.09, 35, 2) * np.linspace(0, 1, int(SR * .09)) * 2, .6) for i in range(3)]), peak=.45)
save("gem", echo(arp([84, 88, 91, 96], .055, .3, "bell")), peak=.6)
save("key", mix(.6, (0, tone(2100, .2, kind="bell", decay=18), .5), (.07, tone(2600, .2, kind="bell", decay=18), .5), (.16, tone(1900, .4, kind="bell", decay=9), .7)), peak=.55)
save("sword", mix(.7, (0, noise(.2, 12, 2), .5), (.03, tone(1800, .6, 2300, "bell", 6), .5), (.03, tone(3150, .6, kind="sin", decay=7), .3)), peak=.6)
save("boots", arp([67, 72, 76, 79, 84], .05, .18), peak=.5)
save("trap", mix(.6, (0, noise(.12, 30), .8), (.02, tone(300, .5, 60, "sq", 5), .8), (.1, tone(220, .4, 50, "sq", 6), .5)))
t = T(1.3)
save("ghost", echo(np.sin(2 * np.pi * np.cumsum(520 + 160 * np.sin(2 * np.pi * 1.4 * t) + 18 * np.sin(2 * np.pi * 7 * t)) / SR) * np.sin(np.pi * t / 1.3) ** 1.5, .15), peak=.6)
save("portal", echo(mix(.7, (0, tone(200, .6, 1500, "tri", 3), .6), (0, tone(303, .6, 2200, "sin", 3), .5))), peak=.6)
save("clash", mix(.9, (0, noise(.12, 30), 1), (0, tone(1250, .7, kind="bell", decay=7), .6), (.02, tone(1720, .7, kind="bell", decay=6), .5), (.0, tone(110, .2, 60, "sin", 14), 1)))
save("tick", tone(1500, .04, 900, "sq", 90), peak=.35)
save("quake", mix(1.5, (0, noise(1.5, 2, 90), 1.4), *[(rng.uniform(0, .9), noise(.15, 25, 20), .8) for _ in range(9)]), peak=.85)
save("capture", echo(mix(1.5, *[(a, tone(hz(n), d, kind="sq", decay=3) + tone(hz(n + 7), d, kind="tri", decay=3), .4)
     for a, n, d in [(0, 60, .16), (.15, 64, .16), (.3, 67, .16), (.45, 72, .9)]], (.45, noise(.4, 9), .25))), peak=.7)
save("lose", arp([64, 63, 62, 58], .14, .35), peak=.55)
save("turn", echo(arp([76, 83], .12, .5, "bell", 5)), peak=.6)
save("wind", noise(1.4, .2, 24) * np.sin(np.pi * T(1.4) / 1.4) ** 2 * (1 + .5 * np.sin(2 * np.pi * 2.3 * T(1.4))), peak=.6)
save("emote", mix(.16, (0, tone(500, .14, 1100, "tri", 14), 1)), peak=.5)
mel = [(0, 67), (.15, 67), (.3, 67), (.45, 72), (.8, 70), (.95, 72), (1.25, 76), (1.6, 79)]
save("win", echo(mix(3.4, *[(a, tone(hz(n), .5, decay=4) + tone(hz(n - 5), .5, kind="tri", decay=3), .35) for a, n in mel],
     *[(1.9, tone(hz(n), 1.4, kind="tri", decay=1.6), .4) for n in (60, 64, 67, 72, 84)], (1.9, noise(.8, 5), .25))), peak=.8)

# ---- music: slow, mysterious manor waltz, seamless loop
beat = .46
bars = [(45, [69, 72, 76]), (41, [69, 72, 77]), (43, [67, 71, 74]), (40, [68, 71, 76]),
        (45, [69, 72, 76]), (38, [69, 74, 77]), (40, [68, 71, 74]), (45, [69, 72, 76])] * 2
lead = [81, None, 84, 83, 81, 77, 79, None, 74, 76, None, None, 81, None, 84, 86, 84, 81, 80, 76, 80, 81, None, None,
        88, None, 86, 84, 81, 84, 83, 79, 83, 80, None, 76, 84, 83, 81, 86, 81, 77, 76, 80, 83, 81, None, None]
L = int(len(bars) * 3 * beat * SR); buf = np.zeros(L)


def put(at, x, g):
    idx = (int(at * SR) + np.arange(len(x))) % L
    np.add.at(buf, idx, x * g)


for b, (root, ch) in enumerate(bars):
    s = b * 3 * beat
    put(s, tone(hz(root), 1.3, kind="tri", decay=1.8, attack=.02), .55)
    for k in (1, 2):
        for n in ch:
            put(s + k * beat, tone(hz(n - 12), .5, kind="tri", decay=6, attack=.01), .13)
    for n in ch:
        put(s, tone(hz(n - 12), 2.4, kind="sin", decay=.9, attack=.5), .06)
for i, n in enumerate(lead):
    if n:
        x = tone(hz(n), 1.4, kind="bell", decay=3.2, attack=.008)
        put(i * beat, x, .2); put(i * beat + .32, x, .07); put(i * beat + .64, x, .03)
save("music", buf, peak=.6, rate=80)

# ---- narration
LINES = {
    "welcome": "Welcome... to Blue Keep.", "yourturn": "Your turn.", "choose": "Choose a room.",
    "tower": "A tower is claimed!", "steal": "The tower has fallen!", "throne": "Three flags! To the throne!",
    "crowned": "Long live the ruler of Blue Keep!", "duel": "Duel!",
    "w-gems": "Gems for everyone!", "w-keys": "Keys for everyone!", "w-loot": "Treasure appears!",
    "w-ghost": "The ghost is hungry.", "w-quake": "A room crumbles!", "w-swap": "Trade places!",
    "w-boots": "Swift feet for all!", "w-storm": "A storm takes a flag!",
}
if len(sys.argv) > 1:
    from piper import PiperVoice
    v = PiperVoice.load(sys.argv[1])
    for k, text in LINES.items():
        ch = list(v.synthesize(text))
        x = np.concatenate([c.audio_float_array for c in ch]); sr = ch[0].sample_rate
        x = np.concatenate([x, np.zeros(int(sr * .5))])
        d = int(sr * .11); y = x.copy()          # light hall reverb
        for m, g in ((1, .22), (2, .12), (3, .06)):
            y[d * m:] += x[:-d * m] * g
        save("say-" + k, y, sr=sr, peak=.9, rate=64)
