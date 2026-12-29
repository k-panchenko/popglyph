import colorsys
import math
from pathlib import Path

from PIL import Image, ImageColor, ImageDraw, ImageFilter, ImageFont

from .protocol import SHARED, Animation, Style

S = 4
SIZE = 100 * S
FONTS = {"default-bold": "russo.ttf", "rubik": "rubik.ttf"}


def layer() -> Image.Image:
    return Image.new("RGBA", (SIZE, SIZE))


def masks(word: str, style: Style, anim: Animation) -> tuple[Image.Image, Image.Image]:
    text = word.upper() if style.uppercase else word
    path = SHARED / "fonts" / FONTS[style.font]
    stroke = style.stroke.width * S if style.stroke.enabled else 0
    shadow = 3 * S if style.shadow.enabled else 0
    margin = S * (
        1
        + style.padding
        + (6 if style.glow or anim.type == "glow" else 0)
        + (6 if anim.type in ("shake", "bounce") else 0)
    )
    room = SIZE - 2 * margin - shadow - 2 * stroke

    def measure(n):
        font = ImageFont.truetype(path, n)
        mask, (dx, dy) = font.getmask2(text, mode="L")
        bounds = mask.getbbox()
        if not bounds:
            raise ValueError("empty glyph")
        l, t, r, b = bounds
        return font, l + dx, t + dy, r - l, b - t

    *_, w, h = measure(200)
    if not w or not h:
        raise ValueError("empty glyph")
    n = min(4096, max(1, int(200 * room / max(w, h))))
    while True:
        font, l, t, w, h = measure(n)
        if max(w, h) <= room or n == 1:
            break
        n = max(1, min(n - 1, int(n * room / max(w, h))))
    x = margin + stroke + int((room - w) * {"left": 0, "center": 0.5, "right": 1}[style.x]) - l
    y = margin + stroke + int((room - h) * {"top": 0, "center": 0.5, "bottom": 1}[style.y]) - t

    def paint(width):
        mask = Image.new("L", (SIZE, SIZE))
        ImageDraw.Draw(mask).text((x, y), text, 255, font=font, stroke_width=width)
        if not mask.getbbox():
            raise ValueError("empty glyph")
        return mask

    return paint(0), paint(stroke)


class AnimationRenderer:
    def __init__(self, word: str, style: Style, animation: Animation):
        self.style = style
        self.animation = animation
        self.fill, self.outline = masks(word, style, animation)
        self.blur = self.outline.filter(ImageFilter.GaussianBlur(2 * S))

    def frame(self, phase: float) -> Image.Image:
        a, s = self.animation, self.style
        p = math.tau * phase
        wave = (1 - math.cos(p)) / 2 * a.intensity
        color = ImageColor.getrgb(s.color)
        if a.type == "rainbow":
            rainbow = colorsys.hsv_to_rgb(phase, 0.85, 1)
            color = tuple(
                round(c * (1 - a.intensity) + v * 255 * a.intensity) for c, v in zip(color, rainbow)
            )
        out = layer()

        def add(rgb, mask, offset=0):
            item = Image.new("RGBA", out.size, rgb)
            item.putalpha(mask)
            out.alpha_composite(item, (offset, offset))

        if s.glow or a.type == "glow":
            strength = 0.95 if a.type != "glow" else 0.18 + 0.82 * wave
            add(color, self.blur.point(lambda v: v * strength))
        if s.shadow.enabled:
            add(s.stroke.color, self.outline, 3 * S)
        add(s.stroke.color if s.stroke.enabled and s.stroke.width else color, self.outline)
        if s.gradient:
            _, top, _, bottom = self.fill.getbbox()
            end = ImageColor.getrgb(s.endColor)
            stripe = Image.new("RGB", (1, SIZE))
            for y in range(top, bottom):
                ratio = (y - top) / (bottom - top)
                stripe.putpixel(
                    (0, y), tuple(round(c + (e - c) * ratio) for c, e in zip(color, end))
                )
            item = stripe.resize(out.size)
            item.putalpha(self.fill)
            out.alpha_composite(item)
        else:
            add(color, self.fill)
        if a.type == "fade":
            out.putalpha(out.getchannel("A").point(lambda v: v * (1 - 0.85 * wave)))
        if a.type == "pulse":
            delta = round(SIZE * 0.12 * wave)
            if delta:
                small = out.resize((SIZE - 2 * delta,) * 2, Image.Resampling.LANCZOS)
                out = layer()
                out.paste(small, (delta, delta))
        if a.type in ("shake", "bounce"):
            offset = round(
                6 * S * a.intensity * (math.sin(3 * p) if a.type == "shake" else math.cos(p))
            )
            dest = layer()
            dest.paste(out, (offset, 0) if a.type == "shake" else (0, offset))
            out = dest
        return out.resize((100, 100), Image.Resampling.LANCZOS)


def preview(files: list[Path], dest: Path) -> None:
    cols = min(4, len(files))
    image = Image.new("RGB", (cols * 150, 150 * math.ceil(len(files) / cols)), "#eeeaf8")
    for i, path in enumerate(files):
        with Image.open(path) as tile:
            image.paste(tile, (150 * (i % cols) + 25, 150 * (i // cols) + 25), tile)
    image.save(dest)
