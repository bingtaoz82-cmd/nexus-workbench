#!/usr/bin/env python3
"""Generate the NEXUS V2 'acid HUD' app icons (Pillow + numpy)."""
from __future__ import annotations

import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "icons"
S = 1024
CX = CY = S // 2
INK = (7, 15, 7, 255)


def make_background() -> Image.Image:
    y, x = np.mgrid[0:S, 0:S]
    xf = (x + 0.5) / S
    yf = (y + 0.5) / S
    # Lit top-left, deeper acid green bottom-right.
    light = np.array((234, 255, 124), dtype=np.float32)
    dark = np.array((175, 224, 36), dtype=np.float32)
    t = np.clip(xf * 0.52 + yf * 0.62 - 0.08, 0, 1)
    rgb = light[None, None, :] * (1 - t[..., None]) + dark[None, None, :] * t[..., None]
    # Faint top-left bloom.
    bloom = np.exp(-(((xf - 0.18) / 0.45) ** 2 + ((yf - 0.12) / 0.4) ** 2) * 1.4)
    rgb += bloom[..., None] * np.array((15, 16, 12), dtype=np.float32)
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB").convert("RGBA")

    # Micro dot matrix.
    dots = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(dots)
    for gy in range(32, S, 64):
        for gx in range(32, S, 64):
            draw.ellipse((gx - 2, gy - 2, gx + 2, gy + 2), fill=(5, 14, 5, 42))
    img = Image.alpha_composite(img, dots)

    # Soft bottom-left shade adds depth to the flat acid field.
    shade = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(shade).ellipse((-420, 620, 640, 1550), fill=(4, 12, 4, 46))
    img = Image.alpha_composite(img, shade.filter(ImageFilter.GaussianBlur(170)))
    return img


def rounded_line(draw: ImageDraw.ImageDraw, points, fill, width: int) -> None:
    draw.line(points, fill=fill, width=width, joint="curve")
    r = width / 2
    for px, py in points:
        draw.ellipse((px - r, py - r, px + r, py + r), fill=fill)


def build_icon(maskable: bool = False) -> Image.Image:
    img = make_background()
    p = 0.95 if maskable else 1.0
    overlay = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    ring_r = int(332 * p)
    inner_r = int(270 * p)
    tick_inner = int(390 * p)
    tick_outer = int(410 * p)

    # Outer instrument ticks.
    ticks = 96 if not maskable else 72
    for i in range(ticks):
        angle = (i / ticks) * math.tau - math.pi / 2
        length = 24 if i % 8 == 0 else 12
        draw.line(
            (CX + math.cos(angle) * (tick_outer - length), CY + math.sin(angle) * (tick_outer - length),
             CX + math.cos(angle) * tick_outer, CY + math.sin(angle) * tick_outer),
            fill=(7, 15, 7, 150 if i % 8 == 0 else 88),
            width=5,
        )

    # Main HUD ring with one open notch on the upper-right.
    bbox = (CX - ring_r, CY - ring_r, CX + ring_r, CY + ring_r)
    draw.arc(bbox, start=335, end=360, fill=INK, width=22)
    draw.arc(bbox, start=0, end=295, fill=INK, width=22)
    # Inner technical ring.
    inner_box = (CX - inner_r, CY - inner_r, CX + inner_r, CY + inner_r)
    draw.ellipse(inner_box, outline=(7, 15, 7, 48), width=5)

    # Ember marker sits in the notch.
    notch = math.radians(-45)
    nx = CX + math.cos(notch) * ring_r
    ny = CY + math.sin(notch) * ring_r
    ds = 25 * p
    diamond = [(nx, ny - ds), (nx + ds, ny), (nx, ny + ds), (nx - ds, ny)]
    draw.polygon(diamond, fill=(255, 91, 46, 255))

    # Tiny registration tick at the opposite side.
    dot = math.radians(135)
    dx = CX + math.cos(dot) * inner_r
    dy = CY + math.sin(dot) * inner_r
    draw.ellipse((dx - 10, dy - 10, dx + 10, dy + 10), fill=(7, 15, 7, 220))

    img = Image.alpha_composite(img, overlay)

    # N monogram — black, geometric, with a soft acid shadow for depth.
    n_w = 282 * p
    n_h = 366 * p
    n_stroke = int(78 * p)
    pts = [
        (CX - n_w / 2, CY + n_h / 2),
        (CX - n_w / 2, CY - n_h / 2),
        (CX + n_w / 2, CY + n_h / 2),
        (CX + n_w / 2, CY - n_h / 2),
    ]

    shadow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    rounded_line(ImageDraw.Draw(shadow), [(px + 10, py + 16) for px, py in pts], (31, 56, 8, 110), int(n_stroke + 8))
    img = Image.alpha_composite(img, shadow.filter(ImageFilter.GaussianBlur(16)))

    n_layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    rounded_line(ImageDraw.Draw(n_layer), pts, INK, int(n_stroke))
    img = Image.alpha_composite(img, n_layer)

    return img


def save(img: Image.Image, name: str, size: int) -> None:
    target = OUT / name
    img.convert("RGB").resize((size, size), Image.Resampling.LANCZOS).save(target, "PNG", optimize=True)
    print(f"wrote {target.relative_to(ROOT)} ({size}x{size})")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    main_icon = build_icon(maskable=False)
    maskable_icon = build_icon(maskable=True)
    save(main_icon, "icon-512.png", 512)
    save(main_icon, "icon-192.png", 192)
    save(main_icon, "apple-touch-icon.png", 180)
    save(maskable_icon, "icon-maskable-512.png", 512)
    save(main_icon, "icon-1024.png", 1024)


if __name__ == "__main__":
    main()
