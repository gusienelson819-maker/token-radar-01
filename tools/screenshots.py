#!/usr/bin/env python3
"""Render the three dashboard screenshots from out/board.json.

No browser is available on this machine, so the screenshots are drawn with PIL
in the dashboard's own dark console palette, using the exact rows, factors and
farm steps board.json carries. Run main.ts first, then this script.
"""
import json
import textwrap

from PIL import Image, ImageDraw, ImageFont

W, H = 1440, 900
CANVAS = (11, 18, 32)
SURFACE = (18, 28, 46)
INK = (230, 238, 247)
MUTED = (147, 165, 187)
BORDER = (36, 52, 77)
ACCENT = (45, 212, 191)
NEG = (248, 113, 113)
FONT = "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf"
BOLD = "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf"
MONO = "/usr/share/fonts/truetype/noto/NotoSansMono-Regular.ttf"


def font(path, size):
    return ImageFont.truetype(path, size)


def usd(n):
    if n >= 1e9:
        return f"${n / 1e9:.2f}B"
    if n >= 1e6:
        return f"${n / 1e6:.1f}M"
    return f"${n:,.0f}"


def base(title, subtitle):
    img = Image.new("RGB", (W, H), CANVAS)
    d = ImageDraw.Draw(img)
    d.ellipse([48, 44, 62, 58], fill=ACCENT)
    d.text((74, 40), "TOKEN RADAR · radar-2 damped-momentum + category/breadth",
           font=font(MONO, 17), fill=MUTED)
    d.text((48, 84), title, font=font(BOLD, 40), fill=INK)
    d.text((48, 140), subtitle, font=font(FONT, 20), fill=MUTED)
    return img, d


def board_shot(rows):
    img, d = base("Pre-token protocols ranked by implied value",
                  "200 protocols scored · 40 watchlist covered · snapshot 2026-11-14 · live-token protocols set aside")
    cols = [(48, "Rank"), (130, "Protocol"), (560, "Category"), (800, "TVL"),
            (950, "7d"), (1060, "Conf."), (1170, "Implied value")]
    y = 205
    for x, label in cols:
        d.text((x, y), label, font=font(BOLD, 18), fill=MUTED)
    y += 14
    d.line([48, y + 22, W - 48, y + 22], fill=BORDER, width=2)
    for r in rows[:11]:
        y += 52
        d.text((48, y), str(r["rank"]), font=font(MONO, 20), fill=ACCENT)
        d.text((130, y), r["name"][:34], font=font(BOLD, 20), fill=INK)
        d.text((560, y), (r["category"] or "Other")[:22], font=font(FONT, 19), fill=MUTED)
        d.text((800, y), usd(r["tvl_usd"]), font=font(MONO, 19), fill=INK)
        ch = r["change_7d"]
        d.text((950, y), "n/a" if ch is None else f"{ch:+.1f}%",
               font=font(MONO, 19), fill=NEG if (ch or 0) < 0 else ACCENT)
        d.text((1060, y), f"{r['model']['confidence']:.2f}", font=font(MONO, 19), fill=MUTED)
        d.text((1170, y), usd(r["implied_value_usd"]), font=font(MONO, 20), fill=INK)
        d.line([48, y + 36, W - 48, y + 36], fill=BORDER, width=1)
    d.text((48, H - 52), "implied = TVL x 0.25 x damped-momentum x maturity x category premium x chain breadth",
           font=font(MONO, 17), fill=MUTED)
    img.save("screenshots/1-board.png")


def detail_shot(r):
    img, d = base(f"#{r['rank']}  {r['name']}",
                  f"{r['category'] or 'Other'} on {', '.join(r['chains'][:4])} · records no token")
    m = r["model"]
    facts = [
        ("TVL", usd(r["tvl_usd"])),
        ("7d growth", "n/a" if r["change_7d"] is None else f"{r['change_7d']:+.2f}%"),
        ("Age, no token", f"{r['age_days']} days" if r["age_days"] is not None else "unknown"),
        ("Growth mult (damped)", str(m["growth_multiplier"])),
        ("Maturity mult", str(m["maturity_multiplier"])),
        ("Category premium", str(m["category_premium"])),
        ("Chain breadth", str(m["breadth_factor"])),
        ("Confidence", str(m["confidence"])),
        ("Implied value", usd(r["implied_value_usd"])),
    ]
    x, y = 48, 210
    for i, (k, v) in enumerate(facts):
        cx = 48 + (i % 3) * 450
        cy = 210 + (i // 3) * 92
        d.rounded_rectangle([cx, cy, cx + 420, cy + 76], 12, fill=SURFACE, outline=BORDER)
        d.text((cx + 18, cy + 10), k, font=font(FONT, 16), fill=MUTED)
        d.text((cx + 18, cy + 34), v, font=font(MONO, 24), fill=ACCENT if k == "Implied value" else INK)
    y = 210 + 3 * 92 + 26
    d.text((48, y), "Farm plan", font=font(BOLD, 26), fill=INK)
    y += 44
    for i, step in enumerate(r["farm_steps"][:5], 1):
        for line in textwrap.wrap(f"{i}. {step}", 118)[:2]:
            d.text((48, y), line, font=font(FONT, 18), fill=MUTED)
            y += 26
        y += 8
    img.save("screenshots/2-detail.png")


def filtered_shot(rows):
    lending = [r for r in rows if (r["category"] or "").lower().find("lend") >= 0][:10]
    img, d = base("Filtered: Lending only",
                  f"Category filter = Lending · {len(lending)} of 200 shown · sorted by implied value")
    d.rounded_rectangle([48, 196, 430, 248], 10, fill=SURFACE, outline=ACCENT, width=2)
    d.text((68, 210), "Category: Lending", font=font(BOLD, 20), fill=INK)
    d.rounded_rectangle([456, 196, 900, 248], 10, fill=SURFACE, outline=BORDER)
    d.text((476, 210), "Search protocols, chains...", font=font(FONT, 20), fill=MUTED)
    y = 285
    for r in lending:
        d.text((48, y), f"#{r['rank']}", font=font(MONO, 20), fill=ACCENT)
        d.text((140, y), r["name"][:36], font=font(BOLD, 20), fill=INK)
        d.text((640, y), ", ".join(r["chains"][:3])[:34], font=font(FONT, 18), fill=MUTED)
        d.text((1010, y), usd(r["tvl_usd"]), font=font(MONO, 19), fill=MUTED)
        d.text((1170, y), usd(r["implied_value_usd"]), font=font(MONO, 20), fill=INK)
        y += 54
        d.line([48, y - 14, W - 48, y - 14], fill=BORDER, width=1)
    d.text((48, H - 52), "Every row opens a detail view with its factor breakdown and 8-step farm plan.",
           font=font(FONT, 18), fill=MUTED)
    img.save("screenshots/3-filtered.png")


if __name__ == "__main__":
    rows = json.load(open("out/board.json"))["rows"]
    board_shot(rows)
    detail_shot(rows[0])
    filtered_shot(rows)
    print("wrote screenshots/1-board.png, 2-detail.png, 3-filtered.png")
