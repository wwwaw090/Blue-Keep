"""Cuts the source sheets in art-src/ into game sprites and draws the UI textures.

pip install pillow numpy
python3 tools/make_art.py
"""
import math, os
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(__file__), "..")
SRC, OUT = os.path.join(ROOT, "art-src"), os.path.join(ROOT, "public", "art")
os.makedirs(OUT, exist_ok=True)
COL = [(214, 69, 48), (52, 120, 214), (62, 160, 66), (240, 184, 48)]


def key(name, green=False):
    im = np.array(Image.open(f"{SRC}/{name}.png").convert("RGB")).astype(int)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    spill = (g - np.maximum(r, b)) if green else (np.minimum(r, b) - g)
    # only strongly keyed pixels vanish; edge pixels are de-spilled below
    bg = (g > 170) & (spill > 110) if green else (r > 170) & (b > 170) & (spill > 120)
    # shave one pixel so no coloured halo remains
    pad = np.pad(bg, 1, constant_values=True)
    grow = pad[1:-1, 1:-1] | pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
    a = np.where(grow, 0, 255)
    return Image.fromarray(np.dstack([im, a]).astype(np.uint8), "RGBA")


def fit(im, h=None, box=None):
    im = im.crop(im.getchannel("A").getbbox())
    s = h / im.height if h else box / max(im.size)
    im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.BOX)
    if box:
        c = Image.new("RGBA", (box, box)); c.paste(im, ((box - im.width) // 2, (box - im.height) // 2)); return c
    return im


def save(im, name):
    im.save(f"{OUT}/{name}.png", optimize=True)


def cells(im, cols, rows):
    w, h = im.width / cols, im.height / rows
    return [im.crop((round(x * w), round(y * h), round((x + 1) * w), round((y + 1) * h))) for y in range(rows) for x in range(cols)]


# ---- figures, items, buildings
for i, c in enumerate(cells(key("heroes"), 4, 1)): save(fit(c, h=220), f"hero-{i}")
items = [fit(c, box=96) for c in cells(key("items", True), 4, 2)]
for n, c in zip("gem key sword boots crown ghost chest lock".split(), items): save(c, n)
for n, c in zip(["tower", "throne"], cells(key("towers"), 2, 1)): save(fit(c, h=260), n)
save(fit(key("logo"), h=230), "logo")

# ---- rooms
names = ["hall garden closet kitchen armory cellar", "treasury portal trap casino library crown-room",
         "courtyard foyer bedroom crypt attic corridor"]
for n, ns in enumerate(names):
    for name, c in zip(ns.split(), cells(Image.open(f"{SRC}/rooms{n+1}.png").convert("RGB"), 3, 2)):
        m = 10
        save(c.crop((m, m, c.width - m, c.height - m)).resize((224, 224), Image.BOX).quantize(160), f"room-{name}")
for n in ("title", "table"):
    save(Image.open(f"{SRC}/{n}.png").convert("RGB").quantize(200), n)


def px(w, h, scale, draw):
    """draw at low-res, then blow up for chunky pixels"""
    im = Image.new("RGBA", (w, h)); draw(ImageDraw.Draw(im)); return im.resize((w * scale, h * scale), Image.NEAREST)


# ---- doorway (north side; rotated in css). Carpeted gap through the wall
def door(d):
    d.rectangle((0, 0, 23, 13), fill=(38, 24, 20)); d.rectangle((2, 0, 21, 13), fill=(120, 74, 40))
    d.rectangle((4, 0, 19, 13), fill=(196, 140, 74))
    for y in (3, 8): d.line((4, y, 19, y), fill=(150, 100, 52))
    for x in (0, 21): d.rectangle((x, 0, x + 2, 13), fill=(255, 208, 92)); d.point((x, 13), fill=(160, 100, 30))
save(px(24, 14, 3, door), "door")


# ---- blueprint cell
def blue(d):
    d.rectangle((0, 0, 55, 55), fill=(29, 74, 150))
    for k in range(0, 56, 8): d.line((k, 0, k, 55), fill=(40, 92, 174)); d.line((0, k, 55, k), fill=(40, 92, 174))
    d.rectangle((0, 0, 55, 55), outline=(120, 172, 236))
    for x in (0, 52):
        for y in (0, 52): d.rectangle((x, y, x + 3, y + 3), fill=(190, 220, 255))
save(px(56, 56, 4, blue), "blueprint")


# ---- 9-slice panel + buttons
def panel(fill, inner, edge, hi):
    def f(d):
        d.rectangle((2, 0, 29, 31), fill=(20, 14, 26)); d.rectangle((0, 2, 31, 29), fill=(20, 14, 26))
        d.rectangle((2, 2, 29, 29), fill=edge); d.rectangle((2, 2, 29, 3), fill=hi)
        d.rectangle((4, 4, 27, 27), fill=(20, 14, 26)); d.rectangle((5, 5, 26, 26), fill=fill)
        d.rectangle((5, 5, 26, 5), fill=inner)
        for x in (2, 27):
            for y in (2, 27): d.rectangle((x, y, x + 2, y + 2), fill=hi)
    return f
save(px(32, 32, 3, panel((24, 40, 84), (44, 70, 130), (178, 126, 48), (255, 214, 110))), "panel")
save(px(32, 32, 3, panel((236, 214, 166), (255, 240, 204), (122, 76, 40), (196, 140, 74))), "parchment")


def button(top, bot, hi):
    def f(d):
        d.rectangle((1, 0, 22, 23), fill=(20, 14, 26)); d.rectangle((0, 1, 23, 22), fill=(20, 14, 26))
        d.rectangle((1, 1, 22, 18), fill=top); d.rectangle((1, 19, 22, 22), fill=bot)
        d.rectangle((2, 1, 21, 2), fill=hi)
    return f
save(px(24, 24, 3, button((240, 184, 48), (176, 112, 24), (255, 232, 140))), "btn-gold")
save(px(24, 24, 3, button((58, 124, 214), (30, 70, 140), (140, 196, 255))), "btn-blue")

# ---- flags
for i, c in enumerate(COL):
    dk, lt = tuple(int(v * .65) for v in c), tuple(min(255, int(v * 1.25) + 20) for v in c)
    def flag(d):
        d.rectangle((2, 1, 4, 31), fill=(20, 14, 26)); d.rectangle((3, 2, 3, 30), fill=(222, 190, 120)); d.rectangle((2, 0, 4, 2), fill=(255, 214, 80))
        d.polygon([(5, 2), (25, 4), (20, 9), (25, 15), (5, 17)], fill=(20, 14, 26))
        d.polygon([(5, 4), (21, 5), (17, 9), (21, 13), (5, 15)], fill=c)
        d.line((5, 4, 20, 5), fill=lt); d.line((5, 14, 20, 13), fill=dk); d.line((12, 5, 12, 14), fill=dk)
    save(px(28, 32, 4, flag), f"flag-{i}")
def slot(d):
    for y in range(2, 31, 3): d.point((3, y), fill=(150, 180, 230))
    for a in range(5, 24, 3):
        d.point((a, 4), fill=(150, 180, 230)); d.point((a, 15), fill=(150, 180, 230))
    d.point((21, 7), fill=(150, 180, 230)); d.point((21, 12), fill=(150, 180, 230))
save(px(28, 32, 4, slot), "flag-empty")

# ---- dice
P = {1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8]}
for n, pips in P.items():
    def die(d):
        d.rectangle((1, 0, 22, 23), fill=(20, 14, 26)); d.rectangle((0, 1, 23, 22), fill=(20, 14, 26))
        d.rectangle((1, 1, 22, 22), fill=(250, 244, 226)); d.rectangle((1, 20, 22, 22), fill=(204, 186, 150)); d.rectangle((20, 1, 22, 22), fill=(222, 206, 174))
        for p in pips:
            x, y = 4 + p % 3 * 5, 4 + p // 3 * 5
            d.rectangle((x + 1, y, x + 2, y + 3), fill=(34, 60, 120)); d.rectangle((x, y + 1, x + 3, y + 2), fill=(34, 60, 120))
    save(px(24, 24, 4, die), f"die-{n}")

# ---- small glyphs drawn as pixel maps
def glyph(name, rows, pal, scale=6):
    im = Image.new("RGBA", (len(rows[0]), len(rows)))
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch in pal: im.putpixel((x, y), pal[ch])
    save(im.resize((im.width * scale, im.height * scale), Image.NEAREST), name)
K, W_, G_ = (20, 14, 26, 255), (255, 255, 255, 255), (255, 214, 80, 255)
pal = {"#": K, "o": W_, "g": G_, "r": (230, 74, 60, 255), "b": (90, 200, 255, 255), "s": (90, 100, 130, 255), "t": (140, 150, 180, 255)}
glyph("next", ["##....##....", "#o#...#o#...", "#oo#..#oo#..", "#ooo#.#ooo#.", "#oooo##oooo#", "#ooo#.#ooo#.", "#oo#..#oo#..", "#o#...#o#...", "##....##...."], pal)
glyph("rotate", ["...######...", "..#oooooo#.#", ".#oo####oo##", "#oo#...#ooo#", "#oo#..#oooo#", "#oo#...#####", "#oo#....###.", "#oo#...#oo#.", ".#oo####oo#.", "..#oooooo#..", "...######..."], pal)
glyph("plus", ["..####..", "..#gg#..", "###gg###", "#gggggg#", "#gggggg#", "###gg###", "..#gg#..", "..####.."], pal)
glyph("sound-on", ["....##......", "...#o#..#...", "####o#...#..", "#ooo#.#..#..".replace("#ooo#.", "#oooo#")[:12], "#oooo#.#..#.", "#oooo#.#..#.", "#oooo##..#..", "####o#...#..", "...#o#..#...", "....##......"], pal)
glyph("sound-off", ["....##......", "...#o#......", "####o#r...r.", "#oooo#.r.r..", "#oooo#..r...", "#oooo#..r...", "#oooo#.r.r..", "####o#r...r.", "...#o#......", "....##......"], pal)
glyph("help", ["..#####..", ".#ggggg#.", "#gg###gg#", "###..#gg#", "...##gg#.", "...#gg#..", "...####..", "...#gg#..", "...#gg#..", "...####.."], pal)
glyph("swap", ["......##....", "......#b#...", "#######bb#..", "#bbbbbbbbb#.", "#######bb#..", "...##.#b#...", "..#g#.##....", ".#gg#######.", "#ggggggggg#.", ".#gg#######.", "..#g#.......", "...##......."], pal)
glyph("storm", ["...######...", "..#oooooo#..", ".#oooooooo#.", "#oottoooott#", "#tttttttttt#", ".##########.", "...#gg#.....", "..#ggg###...", "..###gg#....", "...#gg#.....", "...#g#......", "...##......."], pal)
glyph("quake", [".####..####.", "#tttt##tttt#", "#ttt#..#ttt#", "#ttt##..#tt#", "#tttt#.#ttt#", "#ttt#..#ttt#", "#tt#..#tttt#", "#ttt#..#ttt#", "#tttt#.#ttt#", "#ssss#.#sss#", ".####...###."], pal)
glyph("trap", ["...#....#...", "..#o#..#o#..", "..#o#..#o#..", ".#oot##oot#.", ".#oot##oot#.", "#ootttootts#", "############", "#rrrrrrrrrr#", "############"], pal)

# ---- emote faces
FACE = ["..########..", ".#gggggggg#.", "#gggggggggg#", "#gggggggggg#", "#gggggggggg#", "#gggggggggg#", "#gggggggggg#", "#gggggggggg#", "#gggggggggg#", "#gggggggggg#", ".#gggggggg#.", "..########.."]
def face(i, marks):
    rows = [list(r) for r in FACE]
    for ch, pts in marks.items():
        for x, y in pts: rows[y][x] = ch
    glyph(f"face-{i}", ["".join(r) for r in rows], pal)
face(0, {"#": [(2, 4), (3, 3), (4, 4), (7, 4), (8, 3), (9, 4), *[(x, 6) for x in range(3, 9)], (3, 7), (8, 7), (4, 9), (5, 9), (6, 9), (7, 9)], "r": [(x, 7) for x in range(4, 8)] + [(x, 8) for x in range(4, 8)]})
face(1, {"r": [(x, y) for y in (2, 5, 6) for x in range(2, 10)], "#": [(2, 3), (3, 4), (4, 4), (9, 3), (8, 4), (7, 4), (3, 5), (8, 5), (4, 8), (5, 8), (6, 8), (7, 8), (3, 9), (8, 9)]})
face(2, {"#": [(3, 4), (3, 5), (8, 4), (8, 5), (4, 8), (5, 8), (6, 8), (7, 8), (3, 9), (8, 9)], "b": [(3, 6), (3, 7), (2, 7), (2, 8), (8, 6), (8, 7), (9, 7), (9, 8)]})
face(3, {"#": [*[(x, 4) for x in range(1, 11)], *[(x, 5) for x in (2, 3, 4, 7, 8, 9)], (4, 8), (5, 9), (6, 9), (7, 8), (8, 7)], "o": [(3, 5), (8, 5)]})

# ---- event wheel (8 wedges, first centred at 12 o'clock, clockwise)
S = 176
order = ["gem", "quake", "key", "ghost", "chest", "swap", "boots", "storm"]
wc = [(226, 96, 160), (84, 92, 122), (236, 178, 52), (102, 72, 160), (186, 104, 48), (46, 150, 190), (72, 160, 82), (48, 82, 156)]
wh = Image.new("RGBA", (S, S)); d = ImageDraw.Draw(wh)
d.ellipse((0, 0, S - 1, S - 1), fill=(20, 14, 26)); d.ellipse((3, 3, S - 4, S - 4), fill=(214, 156, 56)); d.ellipse((9, 9, S - 10, S - 10), fill=(20, 14, 26))
for i, c in enumerate(wc):
    d.pieslice((11, 11, S - 12, S - 12), i * 45 - 112.5, i * 45 - 67.5, fill=c, outline=(20, 14, 26))
    a = math.radians(i * 45 - 67.5); x, y = S / 2 + 81 * math.cos(a), S / 2 + 81 * math.sin(a); d.rectangle((x - 2, y - 2, x + 2, y + 2), fill=(255, 240, 180))
wh = wh.resize((S * 4, S * 4), Image.NEAREST)
for i, n in enumerate(order):
    ic = Image.open(f"{OUT}/{n}.png").convert("RGBA"); s = 112 / max(ic.size)
    ic = ic.resize((round(ic.width * s), round(ic.height * s)), Image.NEAREST).rotate(-i * 45, expand=True)
    a = math.radians(i * 45 - 90); x, y = S * 2 + 218 * math.cos(a), S * 2 + 218 * math.sin(a)
    wh.alpha_composite(ic, (round(x - ic.width / 2), round(y - ic.height / 2)))
d = ImageDraw.Draw(wh); d.ellipse((S * 2 - 52, S * 2 - 52, S * 2 + 52, S * 2 + 52), fill=(20, 14, 26)); d.ellipse((S * 2 - 42, S * 2 - 42, S * 2 + 42, S * 2 + 42), fill=(255, 214, 80))
save(wh, "wheel")
