#!/usr/bin/env python3
"""
ULTRON banner source.

Run this file to rebuild .github/assets/banner.png (1280x640, drawn at 2x).
Edit SPEC for the name, colours, tagline, badges and hero motif.
Needs Pillow, and the Windows fonts named in FONT_DIR (change them on another OS).

  python make_banner.py
"""

import math
import os
import random

from PIL import Image, ImageDraw, ImageFilter, ImageFont

SPEC = {
    "repo": "ULTRON",
    "github": "Ansh-2007-hub/ULTRON",
    "name": "ULTRON",
    "label": "HOLOGRAPHIC INTERFACE",
    "tag": "An orb that listens, speaks, and follows your hands.",
    "accent": "#FFB020",
    "accent2": "#FF7A45",
    "motif": "orb",
    "index": "AUDIO \u00b7 VISION \u00b7 MOTION",
    "badges": [
        [
            "NX",
            "Next.js 16"
        ],
        [
            "3JS",
            "three.js"
        ],
        [
            "MP",
            "MediaPipe"
        ],
        [
            "TS",
            "TypeScript"
        ]
    ]
}

S = 2
W, H = 1280, 640

FONT_DIR = "C:/Windows/Fonts"
F_WORD = os.path.join(FONT_DIR, "bahnschrift.ttf")
F_BOLD = os.path.join(FONT_DIR, "segoeuib.ttf")
F_REG = os.path.join(FONT_DIR, "segoeui.ttf")
F_LIGHT = os.path.join(FONT_DIR, "segoeuisl.ttf")
F_MONO = os.path.join(FONT_DIR, "consolab.ttf")
F_MONO_R = os.path.join(FONT_DIR, "consola.ttf")


def hexc(c, a=255):
    c = c.lstrip("#")
    return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), a)


class Canvas:
    def __init__(self):
        # RGB base: ImageDraw with an RGBA ink alpha-blends into an RGB image.
        self.img = Image.new("RGB", (W * S, H * S), (5, 8, 12))
        self.d = ImageDraw.Draw(self.img, "RGBA")
        self.texts = []
        self.track = True

    def layer(self):
        return Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))

    def paste(self, layer, blur=0):
        if blur:
            layer = layer.filter(ImageFilter.GaussianBlur(blur * S))
        self.img.paste(layer, (0, 0), layer)
        self.d = ImageDraw.Draw(self.img, "RGBA")

    # geometry helpers (all inputs in 1280x640 space)
    def rect(self, box, fill=None, radius=0, outline=None, width=1, d=None):
        dd = d or self.d
        b = [box[0] * S, box[1] * S, box[2] * S, box[3] * S]
        w = max(1, int(round(width * S)))
        if radius:
            dd.rounded_rectangle(b, radius=radius * S, fill=fill, outline=outline, width=w)
        else:
            dd.rectangle(b, fill=fill, outline=outline, width=w)

    def ellipse(self, box, fill=None, outline=None, width=1, d=None):
        dd = d or self.d
        b = [box[0] * S, box[1] * S, box[2] * S, box[3] * S]
        dd.ellipse(b, fill=fill, outline=outline, width=max(1, int(round(width * S))))

    def line(self, pts, fill, width=1, d=None):
        dd = d or self.d
        p = [(x * S, y * S) for x, y in pts]
        dd.line(p, fill=fill, width=max(1, int(round(width * S))), joint="curve")

    def arc(self, box, start, end, fill, width=1, d=None):
        dd = d or self.d
        b = [box[0] * S, box[1] * S, box[2] * S, box[3] * S]
        dd.arc(b, start, end, fill=fill, width=max(1, int(round(width * S))))

    def polygon(self, pts, fill=None, outline=None, width=1, d=None):
        dd = d or self.d
        p = [(x * S, y * S) for x, y in pts]
        dd.polygon(p, fill=fill, outline=outline)
        if outline and width:
            dd.line(p + [p[0]], fill=outline, width=max(1, int(round(width * S))), joint="curve")

    def font(self, path, size):
        return ImageFont.truetype(path, int(round(size * S)))

    def text(self, xy, s, path, size, fill, anchor="ls", tracking=0, d=None):
        dd = d or self.d
        f = self.font(path, size)
        x, y = xy[0] * S, xy[1] * S
        if tracking:
            track = tracking * S
            total = sum(f.getlength(ch) for ch in s) + track * max(0, len(s) - 1)
            if anchor[0] == "m":
                x -= total / 2
            elif anchor[0] == "r":
                x -= total
            for ch in s:
                dd.text((x, y), ch, font=f, fill=fill, anchor="l" + anchor[1])
                x += f.getlength(ch) + track
            return total
        dd.text((x, y), s, font=f, fill=fill, anchor=anchor)
        if self.track:
            bx = f.getbbox(s, anchor=anchor)
            self.texts.append((s, (x + bx[0]) / S, (y + bx[1]) / S,
                               (x + bx[2]) / S, (y + bx[3]) / S))
        return f.getlength(s)


def fit(cv, s, path, start, minimum, maxw, tracking=0):
    size = start
    while size > minimum:
        f = cv.font(path, size)
        w = f.getlength(s) + tracking * max(0, len(s) - 1) * S
        if w <= maxw * S:
            return size
        size -= 2
    return minimum


def background(cv, accent, accent2):
    # fast vertical gradient: build one column, then stretch it
    top = (5, 8, 12)
    bot = (10, 16, 23)
    col = Image.new("RGB", (1, H * S))
    cpx = col.load()
    for y in range(H * S):
        t = y / (H * S - 1)
        cpx[0, y] = (int(top[0] + (bot[0] - top[0]) * t),
                     int(top[1] + (bot[1] - top[1]) * t),
                     int(top[2] + (bot[2] - top[2]) * t))
    cv.img.paste(col.resize((W * S, H * S)), (0, 0))
    cv.d = ImageDraw.Draw(cv.img, "RGBA")

    # accent glow behind the hero
    glow = cv.layer()
    gd = ImageDraw.Draw(glow, "RGBA")
    gd.ellipse([880 * S, 40 * S, 1420 * S, 600 * S], fill=hexc(accent, 58))
    gd.ellipse([960 * S, 120 * S, 1340 * S, 520 * S], fill=hexc(accent2, 30))
    cv.paste(glow, blur=70)

    # grid
    grid = cv.layer()
    gd = ImageDraw.Draw(grid, "RGBA")
    for x in range(0, W + 1, 32):
        gd.line([(x * S, 0), (x * S, H * S)], fill=(255, 255, 255, 9), width=1)
    for y in range(0, H + 1, 32):
        gd.line([(0, y * S), (W * S, y * S)], fill=(255, 255, 255, 9), width=1)
    cv.paste(grid)

    # vignette
    vig = cv.layer()
    vd = ImageDraw.Draw(vig, "RGBA")
    vd.ellipse([-320 * S, -260 * S, (W + 320) * S, (H + 260) * S], fill=(0, 0, 0, 0))
    vd.rectangle([0, 0, W * S, H * S], fill=None)
    mask = Image.new("L", (W * S, H * S), 0)
    md = ImageDraw.Draw(mask)
    md.ellipse([-220 * S, -200 * S, (W + 220) * S, (H + 200) * S], fill=255)
    dark = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 120))
    vig.paste(dark, (0, 0), mask.point(lambda v: 255 - v))
    cv.paste(vig, blur=40)

    # grain
    rnd = random.Random(7)
    grain = cv.layer()
    gd = ImageDraw.Draw(grain, "RGBA")
    for _ in range(1400):
        x = rnd.randrange(0, W * S)
        y = rnd.randrange(0, H * S)
        gd.point((x, y), fill=(255, 255, 255, 10))
    cv.paste(grain)


def frame(cv, accent):
    cv.rect((24, 24, W - 24, H - 24), outline=(255, 255, 255, 26), radius=4, width=1)
    # corner ticks
    a = hexc(accent, 150)
    for (x, y, dx, dy) in [(24, 24, 1, 1), (W - 24, 24, -1, 1), (24, H - 24, 1, -1), (W - 24, H - 24, -1, -1)]:
        cv.line([(x, y + dy * 18), (x, y), (x + dx * 18, y)], a, 1.5)


def meta_row(cv, spec, accent):
    cv.text((64, 66), "ANSH-2007-HUB", F_MONO, 13, (255, 255, 255, 120), tracking=2)
    cv.line([(190, 60), (208, 60)], hexc(accent, 200), 2)
    cv.text((216, 66), spec["label"], F_MONO, 13, hexc(accent, 235), tracking=2)
    cv.text((W - 64, 66), spec["index"], F_MONO, 13, (255, 255, 255, 90), anchor="rs", tracking=2)


def wordmark(cv, spec, accent, accent2, base=306, maxw=650, start=132):
    name = spec["name"]
    size = fit(cv, name, F_WORD, start, 58, maxw, tracking=-1)
    w = cv.text((64, base), name, F_WORD, size, (245, 249, 253, 255), tracking=-1)
    # accent rule under the wordmark
    y = base + 24
    cv.rect((64, y, 64 + 128, y + 4), fill=hexc(accent, 255), radius=2)
    cv.rect((64 + 132, y, 64 + 160, y + 4), fill=hexc(accent2, 110), radius=2)
    return size, w


def tagline(cv, spec, accent, base):
    size = fit(cv, spec["tag"], F_LIGHT, 27, 18, 640)
    cv.text((64, base), spec["tag"], F_LIGHT, size, (168, 185, 199, 255))


def badges(cv, spec, accent, y=438):
    x = 64
    for mono, label in spec["badges"]:
        f = cv.font(F_MONO, 14)
        fl = cv.font(F_REG, 17)
        tw = f.getlength(mono) / S
        lw = fl.getlength(label) / S
        pad_l, pad_r = 14, 16
        mono_w = max(tw, 20)
        box_w = pad_l + mono_w + 12 + lw + pad_r
        if x + box_w > 700:
            break
        cv.rect((x, y, x + box_w, y + 40), fill=(255, 255, 255, 15), radius=8,
                outline=(255, 255, 255, 30), width=1)
        cv.rect((x + 1, y + 1, x + 6, y + 39), fill=hexc(accent, 200), radius=2)
        cv.text((x + pad_l + 6 + (mono_w - tw) / 2, y + 28), mono, F_MONO, 14, hexc(accent, 255))
        cv.text((x + pad_l + mono_w + 20, y + 28), label, F_REG, 17, (222, 232, 240, 255))
        x += box_w + 10


def footer(cv, spec):
    cv.text((64, H - 52), "github.com/" + spec["github"], F_MONO_R, 13, (255, 255, 255, 80), tracking=1)


# ---------------------------------------------------------------- hero motifs

def dotted_glow(cv, cx, cy, r, accent, n=46, seed=3):
    rnd = random.Random(seed)
    lay = cv.layer()
    d = ImageDraw.Draw(lay, "RGBA")
    for _ in range(n):
        ang = rnd.uniform(0, math.tau)
        rad = r * rnd.uniform(0.35, 1.25)
        x, y = cx + math.cos(ang) * rad, cy + math.sin(ang) * rad * 0.92
        s = rnd.uniform(1.0, 2.6)
        d.ellipse([(x - s) * S, (y - s) * S, (x + s) * S, (y + s) * S],
                  fill=hexc(accent, rnd.randint(90, 220)))
    cv.paste(lay, blur=0.6)


def hero_browser(cv, cx, cy, r, a, a2):
    for i, (ox, oy, alpha) in enumerate([(-46, 26, 90), (-16, 8, 150), (14, -12, 255)]):
        x0, y0 = cx - 150 + ox, cy - 104 + oy
        cv.rect((x0, y0, x0 + 280, y0 + 190), fill=hexc("#0B1118", alpha),
                radius=14, outline=hexc(a, alpha // 2), width=1)
        cv.rect((x0, y0, x0 + 280, y0 + 34), fill=hexc(a, alpha // 5), radius=14)
        for k in range(3):
            cv.ellipse((x0 + 14 + k * 14, y0 + 13, x0 + 22 + k * 14, y0 + 21),
                       fill=hexc(a, alpha))
    # content lines in front card
    for k in range(5):
        w = [150, 210, 180, 230, 120][k]
        cv.rect((cx + 14 - 130, cy - 46 + k * 26, cx + 14 - 130 + w, cy - 40 + k * 26),
                fill=(255, 255, 255, 46), radius=3)
    cv.rect((cx - 36, cy + 54, cx + 124, cy + 66), fill=hexc(a, 220), radius=6)
    dotted_glow(cv, cx + 40, cy - 20, r, a2, 40)


def hero_recycle(cv, cx, cy, r, a, a2):
    cv.ellipse((cx - 170, cy - 170, cx + 170, cy + 170), outline=hexc(a, 60), width=2)
    for i in range(3):
        start = -90 + i * 120
        cv.arc((cx - 130, cy - 130, cx + 130, cy + 130), start + 12, start + 82,
               hexc(a, 235), width=16)
        ang = math.radians(start + 86)
        px, py = cx + math.cos(ang) * 130, cy + math.sin(ang) * 130
        nx, ny = -math.sin(ang), math.cos(ang)
        cv.polygon([(px + nx * 20, py + ny * 20), (px - nx * 20, py - ny * 20),
                    (px + math.cos(ang) * 26, py + math.sin(ang) * 26)], fill=hexc(a2, 245))
    # a laptop, so the centre reads as "device", not a shape
    cv.polygon([(cx - 96, cy + 52), (cx + 96, cy + 52), (cx + 126, cy + 96), (cx - 126, cy + 96)],
               fill=(255, 255, 255, 26), outline=hexc(a, 200))
    cv.line([(cx - 60, cy + 90), (cx + 60, cy + 90)], hexc(a, 120), 2)
    cv.rect((cx - 82, cy - 34, cx + 82, cy + 50), fill=hexc("#0B1118", 235), radius=6,
            outline=hexc(a, 220), width=2)
    cv.rect((cx - 74, cy - 26, cx + 74, cy + 42), fill=hexc(a, 26), radius=3)
    for i in range(3):
        cv.rect((cx - 62, cy - 14 + i * 18, cx + 62 - i * 26, cy - 6 + i * 18),
                fill=(255, 255, 255, 60), radius=2)
    cv.ellipse((cx - 6, cy + 34, cx + 6, cy + 40), fill=hexc(a2, 220))
    dotted_glow(cv, cx, cy, r * 1.1, a2, 30)


def hero_quest(cv, cx, cy, r, a, a2):
    pts = [(cx - 150, cy - 90), (cx - 20, cy - 140), (cx + 130, cy - 60),
           (cx + 90, cy + 70), (cx - 60, cy + 110), (cx - 170, cy + 20)]
    for i in range(len(pts)):
        cv.line([pts[i], pts[(i + 1) % len(pts)]], hexc(a, 55), 2)
    for i, (x, y) in enumerate(pts):
        rr = 12 if i % 2 else 16
        cv.ellipse((x - rr, y - rr, x + rr, y + rr), fill=hexc("#0B1118", 255),
                   outline=hexc(a, 220), width=2)
        cv.ellipse((x - 4, y - 4, x + 4, y + 4), fill=hexc(a2, 230))
    # XP bar
    cv.rect((cx - 150, cy + 150, cx + 150, cy + 162), fill=(255, 255, 255, 30), radius=6)
    cv.rect((cx - 150, cy + 150, cx + 40, cy + 162), fill=hexc(a, 240), radius=6)
    cv.text((cx + 158, cy + 166), "XP", F_MONO, 12, hexc(a, 220), anchor="ls", tracking=1)
    dotted_glow(cv, cx, cy, r, a2, 36)


def hero_pill(cv, cx, cy, r, a, a2):
    # clock ticks
    for i in range(24):
        ang = math.radians(i * 15)
        r1 = 158 if i % 6 else 150
        cv.line([(cx + math.cos(ang) * r1, cy + math.sin(ang) * r1),
                 (cx + math.cos(ang) * 168, cy + math.sin(ang) * 168)],
                hexc(a, 120 if i % 6 else 220), 2)
    cv.ellipse((cx - 168, cy - 168, cx + 168, cy + 168), outline=hexc(a, 45), width=2)
    # capsule
    lay = cv.layer()
    d = ImageDraw.Draw(lay, "RGBA")
    # capsule: two rounded halves, one accent, one light, with a seam
    d.rounded_rectangle([(cx - 44) * S, (cy - 118) * S, (cx + 44) * S, (cy + 118) * S],
                        radius=44 * S, fill=hexc("#EAF2FA", 250))
    d.rounded_rectangle([(cx - 44) * S, (cy - 118) * S, (cx + 44) * S, (cy + 2) * S],
                        radius=44 * S, fill=hexc(a, 250))
    d.rectangle([(cx - 44) * S, (cy - 2) * S, (cx + 44) * S, (cy + 2) * S],
                fill=(8, 12, 18, 120))
    d.rounded_rectangle([(cx - 44) * S, (cy - 118) * S, (cx + 44) * S, (cy + 118) * S],
                        radius=44 * S, outline=(255, 255, 255, 90), width=int(2 * S))
    # highlight along the body
    d.rounded_rectangle([(cx - 30) * S, (cy - 100) * S, (cx - 20) * S, (cy + 96) * S],
                        radius=5 * S, fill=(255, 255, 255, 70))
    lay = lay.rotate(-32, resample=Image.BICUBIC, center=(cx * S, cy * S))
    cv.paste(lay)
    # pulse line
    cv.line([(cx - 210, cy + 168), (cx - 120, cy + 168), (cx - 96, cy + 132),
             (cx - 70, cy + 198), (cx - 44, cy + 168), (cx + 150, cy + 168)],
            hexc(a2, 210), 3)
    cv.arc((cx - 168, cy - 168, cx + 168, cy + 168), 200, 320, hexc(a2, 230), 4)
    dotted_glow(cv, cx, cy, r, a2, 26)


def hero_cube(cv, cx, cy, r, a, a2):
    def cube(x, y, s, alpha, col):
        top = [(x, y - s * 0.5), (x + s * 0.87, y), (x, y + s * 0.5), (x - s * 0.87, y)]
        left = [(x - s * 0.87, y), (x, y + s * 0.5), (x, y + s * 0.5 + s * 0.7), (x - s * 0.87, y + s * 0.7)]
        right = [(x + s * 0.87, y), (x, y + s * 0.5), (x, y + s * 0.5 + s * 0.7), (x + s * 0.87, y + s * 0.7)]
        cv.polygon(top, fill=hexc(col, int(alpha * 0.9)), outline=hexc("#FFFFFF", 40))
        cv.polygon(left, fill=(255, 255, 255, int(alpha * 0.10)), outline=hexc("#FFFFFF", 36))
        cv.polygon(right, fill=hexc(col, int(alpha * 0.35)), outline=hexc("#FFFFFF", 36))

    cube(cx + 60, cy - 40, 70, 150, a)
    cube(cx - 50, cy + 20, 84, 210, a2)
    cube(cx + 40, cy + 86, 54, 240, a)
    dotted_glow(cv, cx, cy, r, a2, 60, seed=11)


def hero_radar(cv, cx, cy, r, a, a2):
    for rr in (70, 110, 150, 190):
        cv.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), outline=hexc(a, 40), width=1)
    for i in range(12):
        ang = math.radians(i * 30)
        cv.line([(cx + math.cos(ang) * 40, cy + math.sin(ang) * 40),
                 (cx + math.cos(ang) * 190, cy + math.sin(ang) * 190)], hexc(a, 26), 1)
    sweep = cv.layer()
    d = ImageDraw.Draw(sweep, "RGBA")
    for i in range(26):
        a0, a1 = -70 + i, -69 + i
        d.pieslice([(cx - 190) * S, (cy - 190) * S, (cx + 190) * S, (cy + 190) * S],
                   a0, a1, fill=hexc(a, 8))
    cv.paste(sweep, blur=1)
    cv.line([(cx, cy), (cx + 176, cy - 92)], hexc(a2, 220), 2)
    for bx, by, br in [(0, -66, 5), (86, 40, 4), (-58, 92, 6), (120, -110, 3)]:
        cv.ellipse((cx + bx - br, cy + by - br, cx + bx + br, cy + by + br), fill=hexc(a2, 235))
        cv.ellipse((cx + bx - br * 3, cy + by - br * 3, cx + bx + br * 3, cy + by + br * 3),
                   outline=hexc(a2, 90), width=1)
    # score bars
    for i, h in enumerate([26, 40, 18, 52]):
        x = cx - 210 + i * 18
        cv.rect((x, cy + 150 - h, x + 10, cy + 150), fill=hexc(a, 200), radius=2)


def hero_book(cv, cx, cy, r, a, a2):
    # open book
    cv.line([(cx, cy - 90), (cx, cy + 96)], hexc(a, 200), 3)
    for side in (-1, 1):
        pts = [(cx, cy - 90), (cx + side * 130, cy - 118), (cx + side * 150, cy - 110),
               (cx + side * 150, cy + 84), (cx + side * 128, cy + 74), (cx, cy + 96)]
        cv.polygon(pts, fill=(255, 255, 255, 16), outline=hexc(a, 150))
        for k in range(4):
            cv.line([(cx + side * 24, cy - 52 + k * 30), (cx + side * 120, cy - 66 + k * 30)],
                    (255, 255, 255, 60), 2)
    cv.arc((cx - 60, cy - 180, cx + 60, cy - 60), 200, 340, hexc(a2, 210), 4)
    cv.ellipse((cx - 6, cy - 196, cx + 6, cy - 184), fill=hexc(a2, 230))
    dotted_glow(cv, cx, cy - 40, r, a2, 26, seed=5)


def hero_terminal(cv, cx, cy, r, a, a2):
    x0, y0, x1, y1 = cx - 176, cy - 118, cx + 176, cy + 118
    cv.rect((x0, y0, x1, y1), fill=hexc("#080D13", 250), radius=14, outline=hexc(a, 90), width=1.5)
    cv.rect((x0, y0, x1, y0 + 36), fill=(255, 255, 255, 12), radius=14)
    for k in range(3):
        cv.ellipse((x0 + 16 + k * 16, y0 + 12, x0 + 26 + k * 16, y0 + 22),
                   fill=hexc(a if k == 0 else "#FFFFFF", 220 if k == 0 else 90))
    lines = [("$", 0.0, 233), ("npm run dev", 0.0, 200), (">  GET /api/v1/posts", 0.0, 150),
             ("   200  12 ms", 0.0, 120), ("{ ok: true }", 0.0, 220)]
    for i, (txt, _, alpha) in enumerate(lines):
        cv.text((x0 + 26, y0 + 74 + i * 30), txt, F_MONO_R, 15,
                hexc(a2, alpha) if txt.startswith("$") else (255, 255, 255, alpha))
    cv.rect((x0 + 26, y1 - 34, x0 + 40, y1 - 20), fill=hexc(a, 240))
    cv.rect((x0 + 46, y1 - 34, x0 + 54, y1 - 20), fill=hexc(a, 120))
    dotted_glow(cv, cx, cy, r, a2, 24)


def hero_bars(cv, cx, cy, r, a, a2):
    base = cy + 110
    heights = [90, 140, 60, 170, 120, 200]
    for i, h in enumerate(heights):
        x = cx - 160 + i * 56
        top = base - h
        cv.rect((x, top, x + 34, base), fill=hexc(a, 70), radius=6)
        cv.rect((x, top, x + 34, top + 26), fill=hexc(a, 200), radius=6)
    pts = [(cx - 143 + i * 56, base - h - 26) for i, h in enumerate(heights)]
    for i in range(len(pts) - 1):
        cv.line([pts[i], pts[i + 1]], hexc(a2, 240), 3)
    for x, y in pts:
        cv.ellipse((x - 5, y - 5, x + 5, y + 5), fill=(255, 255, 255, 255))
    cv.line([(cx - 176, base + 8), (cx + 176, base + 8)], (255, 255, 255, 40), 2)
    dotted_glow(cv, cx, cy, r * 0.9, a2, 22)


def hero_sun(cv, cx, cy, r, a, a2):
    # sun
    sx, sy = cx - 118, cy - 118
    glow = cv.layer()
    gd = ImageDraw.Draw(glow, "RGBA")
    gd.ellipse([(sx - 74) * S, (sy - 74) * S, (sx + 74) * S, (sy + 74) * S], fill=hexc(a, 70))
    cv.paste(glow, blur=18)
    cv.ellipse((sx - 52, sy - 52, sx + 52, sy + 52), fill=hexc(a, 235))
    cv.ellipse((sx - 34, sy - 34, sx + 34, sy + 34), fill=hexc("#FFF4C2", 255))
    for i in range(12):
        ang = math.radians(i * 30)
        cv.line([(sx + math.cos(ang) * 62, sy + math.sin(ang) * 62),
                 (sx + math.cos(ang) * 82, sy + math.sin(ang) * 82)],
                hexc(a, 190), 3)

    # tilted solar panel with cells
    corners = [(cx - 168, cy + 26), (cx + 120, cy - 22), (cx + 176, cy + 86), (cx - 112, cy + 134)]
    cv.polygon(corners, fill=hexc("#0B1118", 235), outline=hexc(a, 235), width=2)

    def edge(p, q, t):
        return (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)

    cols, rows = 4, 3
    for c in range(1, cols):
        t = c / cols
        cv.line([edge(corners[0], corners[1], t), edge(corners[3], corners[2], t)],
                hexc(a2, 180), 1.5)
    for rr in range(1, rows):
        t = rr / rows
        cv.line([edge(corners[0], corners[3], t), edge(corners[1], corners[2], t)],
                hexc(a2, 180), 1.5)
    for c in range(cols):
        for rr in range(rows):
            p = edge(edge(corners[0], corners[1], (c + 0.5) / cols),
                     edge(corners[3], corners[2], (c + 0.5) / cols), (rr + 0.5) / rows)
            cv.rect((p[0] - 12, p[1] - 5, p[0] + 12, p[1] + 5), fill=hexc(a2, 30), radius=2)
    # stand
    cv.line([(cx + 20, cy + 112), (cx + 44, cy + 168)], hexc(a, 170), 4)
    cv.line([(cx - 40, cy + 168), (cx + 96, cy + 168)], hexc(a, 170), 4)
    cv.line([(cx - 40, cy + 168), (cx + 96, cy + 168)], hexc(a2, 70), 1)


def hero_pose(cv, cx, cy, r, a, a2):
    # screen frame
    cv.rect((cx - 176, cy - 128, cx + 176, cy + 128), fill=(255, 255, 255, 10),
            radius=16, outline=hexc(a, 120), width=2)
    joints = {
        "head": (cx, cy - 82), "neck": (cx, cy - 54), "hip": (cx, cy + 18),
        "l_sh": (cx - 42, cy - 44), "l_el": (cx - 66, cy + 4), "l_h": (cx - 52, cy + 52),
        "r_sh": (cx + 42, cy - 44), "r_el": (cx + 70, cy - 2), "r_h": (cx + 54, cy - 46),
        "l_kn": (cx - 46, cy + 74), "l_ft": (cx - 58, cy + 120),
        "r_kn": (cx + 50, cy + 66), "r_ft": (cx + 62, cy + 112),
    }
    bones = [("head", "neck"), ("neck", "l_sh"), ("l_sh", "l_el"), ("l_el", "l_h"),
             ("neck", "r_sh"), ("r_sh", "r_el"), ("r_el", "r_h"),
             ("neck", "hip"), ("hip", "l_kn"), ("l_kn", "l_ft"),
             ("hip", "r_kn"), ("r_kn", "r_ft")]
    for p, q in bones:
        cv.line([joints[p], joints[q]], hexc(a, 235), 4)
    for p, (x, y) in joints.items():
        rr = 9 if p == "head" else 5
        cv.ellipse((x - rr, y - rr, x + rr, y + rr), fill=hexc(a2, 250))
    cv.arc((cx - 200, cy - 150, cx + 200, cy + 150), 300, 20, hexc(a2, 160), 2)
    cv.text((cx + 150, cy - 12), "12", F_MONO, 44, (255, 255, 255, 235), anchor="rs")
    cv.text((cx + 152, cy + 6), "REPS", F_MONO, 12, hexc(a2, 220), anchor="rs", tracking=2)
    dotted_glow(cv, cx, cy, r, a2, 26)


def hero_pin(cv, cx, cy, r, a, a2):
    for rr in (70, 110, 150):
        cv.ellipse((cx - rr, cy - rr + 40, cx + rr, cy + rr + 40), outline=hexc(a, 30), width=1)
    # shield
    pts = [(cx, cy - 130), (cx + 86, cy - 96), (cx + 76, cy + 10),
           (cx, cy + 70), (cx - 76, cy + 10), (cx - 86, cy - 96)]
    cv.polygon(pts, fill=hexc(a, 26), outline=hexc(a, 210), width=2)
    cv.line([(cx, cy - 130), (cx, cy + 70)], hexc(a, 60), 1)
    # pin
    cv.ellipse((cx - 26, cy - 66, cx + 26, cy - 14), fill=hexc(a2, 235))
    cv.ellipse((cx - 10, cy - 50, cx + 10, cy - 30), fill=(10, 15, 21, 255))
    cv.line([(cx, cy - 14), (cx, cy + 20)], hexc(a2, 235), 6)
    # risk dots
    for i, yy in enumerate([20, 40, 60]):
        cv.rect((cx - 44, cy + yy, cx - 44 + [56, 34, 70][i], cy + yy + 8),
                fill=hexc(a, 140), radius=4)
    dotted_glow(cv, cx, cy, r, a2, 30)


def hero_boxes(cv, cx, cy, r, a, a2):
    for i, (x, y, s, alpha) in enumerate([(cx - 120, cy + 10, 96, 150),
                                          (cx + 6, cy + 10, 96, 200),
                                          (cx - 58, cy - 78, 96, 240)]):
        cv.rect((x, y, x + s, y + s), fill=(255, 255, 255, 10), radius=8,
                outline=hexc(a, alpha), width=2)
        cv.line([(x, y + 26), (x + s, y + 26)], hexc(a, alpha // 2), 1)
        cv.rect((x + 12, y + 40, x + s - 12, y + 48), fill=(255, 255, 255, 40), radius=3)
        cv.rect((x + 12, y + 56, x + s - 30, y + 64), fill=(255, 255, 255, 25), radius=3)
    for i in range(3):
        cv.line([(cx + 118, cy - 40 + i * 24), (cx + 168, cy - 40 + i * 24)], hexc(a2, 180), 2)
    cv.ellipse((cx + 168, cy - 44, cx + 176, cy - 36), fill=hexc(a2, 230))
    dotted_glow(cv, cx, cy, r, a2, 24)


def hero_cup(cv, cx, cy, r, a, a2):
    body = [(cx - 70, cy - 30), (cx + 54, cy - 30), (cx + 34, cy + 100), (cx - 48, cy + 100)]
    cv.polygon(body, fill=(255, 255, 255, 18), outline=hexc(a, 225), width=3)
    cv.line([(cx - 66, cy - 6), (cx + 49, cy - 6)], hexc(a, 120), 2)
    cv.arc((cx + 44, cy - 10, cx + 112, cy + 58), 270, 90, hexc(a, 225), 3)
    cv.ellipse((cx - 86, cy + 104, cx + 76, cy + 128), fill=hexc(a, 26),
               outline=hexc(a, 120), width=2)
    for i, ox in enumerate((-30, -2, 26)):
        pts = [(cx + ox, cy - 54), (cx + ox - 14, cy - 88), (cx + ox + 4, cy - 120)]
        cv.line(pts, hexc(a2, 150 - i * 25), 3)
    cv.line([(cx + 96, cy - 120), (cx + 136, cy - 152)], hexc(a2, 200), 2)
    cv.line([(cx + 136, cy - 152), (cx + 154, cy - 138)], hexc(a2, 120), 2)
    dotted_glow(cv, cx, cy, r, a2, 20)


def hero_wire(cv, cx, cy, r, a, a2):
    cv.rect((cx - 180, cy - 120, cx + 180, cy + 120), fill=(255, 255, 255, 8),
            radius=14, outline=hexc(a, 130), width=2)
    cv.line([(cx - 180, cy - 84), (cx + 180, cy - 84)], hexc(a, 110), 2)
    for k in range(3):
        cv.ellipse((cx - 162 + k * 16, cy - 106, cx - 152 + k * 16, cy - 96),
                   fill=hexc(a, 200 - k * 50))
    for i, (x, y, w, h) in enumerate([(-156, -62, 96, 40), (-46, -62, 96, 40),
                                      (-156, 0, 204, 30), (-156, 46, 130, 30)]):
        cv.rect((cx + x, cy + y, cx + x + w, cy + y + h), fill=hexc(a2, 22),
                radius=6, outline=hexc(a, 110), width=1)
        cv.rect((cx + x + 10, cy + y + 12, cx + x + 10 + w * 0.5, cy + y + 18),
                fill=(255, 255, 255, 55), radius=3)
    cv.rect((cx + 60, cy + 46, cx + 90, cy + 76), fill=hexc(a, 200), radius=4)
    dotted_glow(cv, cx, cy, r, a2, 22)


def hand(cv, x, y, s, col, alpha):
    """ULTRON: a small MediaPipe-style hand skeleton."""
    wrist = [(0, 0)]
    fingers = [
        [(-0.46, -0.22), (-0.74, -0.52), (-0.92, -0.80)],
        [(-0.20, -0.72), (-0.24, -1.24), (-0.28, -1.58)],
        [(0.04, -0.78), (0.05, -1.34), (0.05, -1.72)],
        [(0.26, -0.70), (0.32, -1.20), (0.36, -1.52)],
        [(0.46, -0.50), (0.56, -0.90), (0.62, -1.16)],
    ]
    base = (x, y)
    for f in fingers:
        pts = [base] + [(x + px * s, y + py * s) for px, py in f]
        cv.line(pts, hexc(col, alpha // 2), 1.5)
        for px, py in f:
            cx_, cy_ = x + px * s, y + py * s
            cv.ellipse((cx_ - 2.4, cy_ - 2.4, cx_ + 2.4, cy_ + 2.4), fill=hexc(col, alpha))
    cv.line([(x - 0.3 * s, y + 0.1 * s), (x + 0.3 * s, y + 0.1 * s)], hexc(col, alpha // 2), 1.5)


def hero_orb(cv, cx, cy, r, a, a2):
    """ULTRON: glowing wireframe orb with a HUD ring, chromatic edge and a tracked hand."""
    # soft halo
    halo = cv.layer()
    hd = ImageDraw.Draw(halo, "RGBA")
    for i in range(18):
        rr = r * 0.72 + i * 7
        hd.ellipse([(cx - rr) * S, (cy - rr) * S, (cx + rr) * S, (cy + rr) * S],
                   fill=hexc(a, 6))
    cv.paste(halo, blur=7)

    # chromatic edge: thin red / cyan rings just off the shell
    cv.ellipse((cx - r - 5, cy - r + 2, cx + r - 5, cy + r + 2), outline=hexc("#FF4D6D", 55), width=1.5)
    cv.ellipse((cx - r + 5, cy - r - 2, cx + r + 5, cy + r - 2), outline=hexc("#37D9FF", 55), width=1.5)

    # four clean shells
    for k, scale in enumerate((1.0, 0.84, 0.66, 0.44)):
        rr = r * scale
        cv.ellipse((cx - rr, cy - rr, cx + rr, cy + rr),
                   outline=hexc(a, 150 - k * 18), width=1.6 if k < 2 else 1.2)
        # bright arcs on the shell, offset per layer so it reads as rotation
        cv.arc((cx - rr, cy - rr, cx + rr, cy + rr), -80 + k * 34, -10 + k * 34,
               hexc(a, 210 - k * 30), 2.4)
        cv.arc((cx - rr, cy - rr, cx + rr, cy + rr), 150 - k * 26, 200 - k * 26,
               hexc(a2, 150 - k * 20), 1.6)

    # faint longitude lines
    for wdt in (r * 0.86, r * 0.55):
        cv.ellipse((cx - wdt, cy - r, cx + wdt, cy + r), outline=hexc(a, 42), width=1)

    # hex nodes on the outer shell
    rnd = random.Random(21)
    for i in range(14):
        ang = math.radians(i * 26 + 6)
        rad = r * rnd.uniform(0.98, 1.04)
        x, y = cx + math.cos(ang) * rad, cy + math.sin(ang) * rad
        s = rnd.uniform(2.4, 4.4)
        cv.polygon([(x, y - s), (x + s, y), (x, y + s), (x - s, y)], fill=hexc(a, 220))

    # orbit ring, tilted
    ring = cv.layer()
    rd = ImageDraw.Draw(ring, "RGBA")
    rd.ellipse([(cx - r * 1.16) * S, (cy - r * 0.30) * S, (cx + r * 1.16) * S, (cy + r * 0.30) * S],
               outline=hexc(a, 120), width=2)
    rd.ellipse([(cx - r * 0.36) * S, (cy - r * 0.09) * S, (cx + r * 0.36) * S, (cy + r * 0.09) * S],
               outline=hexc(a2, 90), width=2)
    ring = ring.rotate(-16, resample=Image.BICUBIC, center=(cx * S, cy * S))
    cv.paste(ring)
    ang = -0.5
    nx = cx + math.cos(ang) * r * 1.12
    ny = cy + math.sin(ang) * r * 0.29 + math.sin(ang) * -10
    cv.ellipse((nx - 5, ny - 5, nx + 5, ny + 5), fill=hexc(a2, 250))
    cv.ellipse((nx - 12, ny - 12, nx + 12, ny + 12), outline=hexc(a2, 110), width=1)

    # tick ring
    for i in range(48):
        ang = math.radians(i * 7.5)
        r1 = r * 1.20 if i % 4 else r * 1.16
        cv.line([(cx + math.cos(ang) * r1, cy + math.sin(ang) * r1),
                 (cx + math.cos(ang) * (r1 + 8), cy + math.sin(ang) * (r1 + 8))],
                hexc(a, 80 if i % 4 else 170), 1.4)

    # core
    core = cv.layer()
    cd = ImageDraw.Draw(core, "RGBA")
    for i in range(26):
        rr = r * 0.34 - i * 2.2
        cd.ellipse([(cx - rr) * S, (cy - rr) * S, (cx + rr) * S, (cy + rr) * S],
                   fill=hexc(a2, 9))
    cv.paste(core, blur=2)
    cv.ellipse((cx - r * 0.20, cy - r * 0.20, cx + r * 0.20, cy + r * 0.20),
               fill=(255, 255, 255, 235))
    cv.ellipse((cx - r * 0.13, cy - r * 0.13, cx + r * 0.13, cy + r * 0.13),
               fill=hexc("#FFF3D6", 255))
    cv.ellipse((cx - r * 0.06, cy - r * 0.06, cx + r * 0.06, cy + r * 0.06),
               fill=(255, 255, 255, 255))

    # tracked hand
    hand(cv, cx + r * 0.52, cy + r * 0.62, r * 0.30, a, 190)
    cv.text((cx + r * 0.52, cy + r * 1.02), "HAND TRACKED", F_MONO, 10, hexc(a, 120), anchor="mm", tracking=2)




MOTIFS = {
    "browser": hero_browser, "recycle": hero_recycle, "quest": hero_quest,
    "pill": hero_pill, "cube": hero_cube, "radar": hero_radar, "book": hero_book,
    "terminal": hero_terminal, "bars": hero_bars, "sun": hero_sun, "pose": hero_pose,
    "pin": hero_pin, "boxes": hero_boxes, "cup": hero_cup, "wire": hero_wire,
    "orb": hero_orb,
}


def render(spec, out_path):
    cv = Canvas()
    a = spec["accent"]
    a2 = spec.get("accent2", spec["accent"])
    background(cv, a, a2)

    if spec["motif"] == "orb":
        # ULTRON: HUD treatment
        frame(cv, a)
        cv.text((64, 66), "ANSH-2007-HUB", F_MONO, 13, (255, 255, 255, 120), tracking=2)
        cv.line([(190, 60), (208, 60)], hexc(a, 200), 2)
        cv.text((216, 66), spec["label"], F_MONO, 13, hexc(a, 235), tracking=2)
        sw = cv.text((W - 64, 66), "SYSTEM ONLINE", F_MONO, 13, hexc(a2, 210), anchor="rs", tracking=2)
        dx = W - 64 - sw / S - 16
        cv.ellipse((dx - 4, 57, dx + 4, 65), fill=hexc("#5BFF9B", 255))
        # HUD side rails
        for x in (40, W - 40):
            cv.line([(x, 120), (x, H - 120)], (255, 255, 255, 22), 1)
            for y in range(140, H - 120, 40):
                cv.line([(x, y), (x + (8 if x < W / 2 else -8), y)], hexc(a, 90), 1)
        hero_orb(cv, 930, 306, 212, a, a2)
        size = fit(cv, "ULTRON", F_WORD, 176, 96, 560, tracking=2)
        cv.text((64, 300), "ULTRON", F_WORD, size, (247, 250, 253, 255), tracking=2)
        cv.rect((64, 330, 160, 334), fill=hexc(a, 255), radius=2)
        cv.rect((164, 330, 212, 334), fill=hexc(a2, 130), radius=2)
        cv.text((64, 384), spec["tag"], F_LIGHT, 27, (176, 192, 205, 255))
        # persona readout
        cv.text((64, 430), "PERSONA", F_MONO, 11, (255, 255, 255, 100), tracking=2)
        cv.text((140, 430), "ULTRON", F_MONO, 11, hexc(a, 235), tracking=2)
        cv.text((230, 430), "GESTURES", F_MONO, 11, (255, 255, 255, 100), tracking=2)
        cv.text((320, 430), "ON", F_MONO, 11, hexc(a2, 235), tracking=2)
        badges(cv, spec, a, y=438)
        cv.text((64, H - 52), "github.com/" + spec["github"], F_MONO_R, 13, (255, 255, 255, 80), tracking=1)
        cv.text((W - 64, H - 52), "AUDIO · VISION · MOTION", F_MONO, 11, (255, 255, 255, 70),
                anchor="rs", tracking=2)
        # scanlines over the whole frame
        scan = cv.layer()
        sd = ImageDraw.Draw(scan, "RGBA")
        for y in range(0, H, 3):
            sd.line([(0, y * S), (W * S, y * S)], fill=(0, 0, 0, 16), width=1)
        cv.paste(scan)

        report_bounds(cv)
        img = cv.img.resize((W, H), Image.LANCZOS)
        img.save(out_path, "PNG", optimize=True)
        return

    frame(cv, a)
    meta_row(cv, spec, a)
    MOTIFS[spec["motif"]](cv, 940, 300, 200, a, a2)
    wordmark(cv, spec, a, a2)
    tagline(cv, spec, a, 384)
    badges(cv, spec, a)
    footer(cv, spec)

    report_bounds(cv)
    img = cv.img.resize((W, H), Image.LANCZOS)
    img.save(out_path, "PNG", optimize=True)


def report_bounds(cv):
    """Fail loud if any text falls outside the safe area."""
    bad = []
    for s, x0, y0, x1, y1 in cv.texts:
        if x0 < 40 or y0 < 36 or x1 > W - 40 or y1 > H - 36:
            bad.append((s, round(x0), round(y0), round(x1), round(y1)))
    for s, x0, y0, x1, y1 in cv.texts:
        if x1 > 700 and y1 < 420 and x0 < 760 and s != "":
            pass
    if bad:
        print("CLIP WARNING:", bad)


if __name__ == "__main__":
    render(SPEC, SPEC.get("out", "banner.png"))
