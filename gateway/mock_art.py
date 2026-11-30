"""Mock 镜头画面与字幕条：无需任何外部素材即可出片。"""
from __future__ import annotations

import random
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

_FONT_CANDIDATES = [
    (r"C:\Windows\Fonts\msyh.ttc", 0),
    (r"C:\Windows\Fonts\msyhbd.ttc", 0),
    (r"C:\Windows\Fonts\simhei.ttf", 0),
    (r"C:\Windows\Fonts\simkai.ttf", 0),
    (r"/System/Library/Fonts/PingFang.ttc", 0),
    (r"/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc", 0),
    (r"/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc", 0),
]

_PALETTES = [
    ((8, 14, 30), (44, 20, 62), (255, 122, 89)),
    ((6, 24, 30), (12, 48, 58), (88, 214, 190)),
    ((24, 14, 34), (52, 24, 42), (255, 176, 84)),
    ((10, 18, 40), (22, 42, 78), (108, 168, 255)),
    ((20, 12, 20), (48, 20, 28), (245, 112, 140)),
    ((12, 20, 24), (28, 40, 46), (196, 214, 120)),
]


@lru_cache(maxsize=64)
def _font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    candidates = _FONT_CANDIDATES
    if bold:
        candidates = [c for c in _FONT_CANDIDATES if "bd" in c[0]] + _FONT_CANDIDATES
    for path, index in candidates:
        if Path(path).exists():
            try:
                return ImageFont.truetype(path, size=size, index=index)
            except Exception:
                continue
    return ImageFont.load_default(size=size)


def _mix(c1: tuple[int, int, int], c2: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return tuple(round(a + (b - a) * t) for a, b in zip(c1, c2))  # type: ignore[return-value]


def _gradient(size: tuple[int, int], top: tuple[int, int, int], bottom: tuple[int, int, int]) -> Image.Image:
    width, height = size
    image = Image.new("RGB", size, top)
    draw = ImageDraw.Draw(image)
    for y in range(height):
        draw.line([(0, y), (width, y)], fill=_mix(top, bottom, y / max(1, height - 1)))
    return image


def _wrap(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.FreeTypeFont, max_width: float) -> list[str]:
    text = " ".join((text or "").split())
    if not text:
        return []
    lines: list[str] = []
    current = ""
    for char in text:
        candidate = current + char
        if draw.textlength(candidate, font=font) <= max_width or not current:
            current = candidate
        else:
            lines.append(current)
            current = char
    if current:
        lines.append(current)
    return lines


def _badge(draw: ImageDraw.ImageDraw, xy: tuple[int, int], text: str, font, fill=(255, 255, 255, 235), bg=(0, 0, 0, 110)):
    left, top = xy
    bbox = draw.textbbox((0, 0), text, font=font)
    width = bbox[2] - bbox[0] + 28
    height = bbox[3] - bbox[1] + 18
    draw.rounded_rectangle([left, top, left + width, top + height], radius=8, fill=bg)
    draw.text((left + 14, top + 7), text, font=font, fill=fill)


def _decorate(image: Image.Image, accent: tuple[int, int, int], seed: int) -> Image.Image:
    width, height = image.size
    rng = random.Random(seed)

    glow = Image.new("RGBA", image.size, (0, 0, 0, 0))
    glow_draw = ImageDraw.Draw(glow)
    for _ in range(3):
        cx = rng.randint(int(width * 0.15), int(width * 0.85))
        cy = rng.randint(int(height * 0.1), int(height * 0.7))
        radius = rng.randint(int(width * 0.18), int(width * 0.42))
        glow_draw.ellipse(
            [cx - radius, cy - radius, cx + radius, cy + radius],
            fill=(*accent, rng.randint(26, 54)),
        )
    glow = glow.filter(ImageFilter.GaussianBlur(radius=max(8, width // 7)))
    image = Image.alpha_composite(image.convert("RGBA"), glow)

    lines = Image.new("RGBA", image.size, (0, 0, 0, 0))
    line_draw = ImageDraw.Draw(lines)
    for index in range(7):
        start_x = int(width * (0.05 + index * 0.15)) + rng.randint(-30, 30)
        line_draw.polygon(
            [
                (start_x, height),
                (start_x + width * 0.06, height),
                (start_x + width * 0.5, int(height * 0.52)),
                (start_x + width * 0.45, int(height * 0.52)),
            ],
            fill=(255, 255, 255, 12),
        )
    image = Image.alpha_composite(image, lines)

    # 轻微胶片颗粒
    noise = Image.effect_noise((width, height), 26).convert("L")
    noise_rgb = Image.merge("RGB", (noise, noise, noise))
    image = Image.blend(image.convert("RGB"), noise_rgb, 0.035).convert("RGBA")
    return image


def make_shot_image(
    path: Path,
    index: int,
    total: int,
    prompt: str,
    character: str,
    style: str,
    size: tuple[int, int],
    seed: int | None = None,
) -> Path:
    width, height = size
    scale = width / 720
    palette_index = (seed if seed is not None else index) % len(_PALETTES)
    top, bottom, accent = _PALETTES[palette_index]
    art_seed = seed if seed is not None else index * 97 + 13

    image = _decorate(_gradient(size, top, bottom), accent, seed=art_seed)
    draw = ImageDraw.Draw(image)

    # 镜头取景框
    inset = round(26 * scale)
    draw.rectangle(
        [inset, inset, width - inset, height - inset],
        outline=(255, 255, 255, 58),
        width=max(2, round(2 * scale)),
    )

    badge_font = _font(max(14, round(21 * scale)))
    _badge(draw, (round(48 * scale), round(50 * scale)), f"MOCK · 镜头 {index + 1:02d}/{total:02d}", badge_font)

    # 画面提示
    label_font = _font(max(13, round(18 * scale)))
    prompt_font = _font(max(18, round(31 * scale)))
    draw.text(
        (round(58 * scale), round(height * 0.30)),
        "画面提示 / VISUAL BRIEF",
        font=label_font,
        fill=(*accent, 255),
    )

    max_text_width = width - round(150 * scale)
    lines = _wrap(draw, prompt, prompt_font, max_text_width)[:6]
    line_height = round(44 * scale)
    panel_top = round(height * 0.30) + round(34 * scale)
    panel_height = line_height * len(lines) + round(34 * scale)
    draw.rounded_rectangle(
        [round(42 * scale), panel_top, width - round(42 * scale), panel_top + panel_height],
        radius=round(14 * scale),
        fill=(0, 0, 0, 96),
        outline=(255, 255, 255, 26),
        width=1,
    )
    draw.multiline_text(
        (round(58 * scale), panel_top + round(17 * scale)),
        "\n".join(lines),
        font=prompt_font,
        fill=(255, 255, 255, 232),
        spacing=round(9 * scale),
    )

    small_font = _font(max(13, round(19 * scale)))
    meta = " · ".join(part for part in [character or "主角", style] if part)
    draw.text(
        (round(56 * scale), height - round(470 * scale)),
        meta,
        font=small_font,
        fill=(255, 255, 255, 170),
    )
    draw.text(
        (round(56 * scale), height - round(440 * scale)),
        "占位画面 · 接入真实视频模型后自动替换",
        font=small_font,
        fill=(255, 255, 255, 110),
    )

    path.parent.mkdir(parents=True, exist_ok=True)
    image.convert("RGB").save(path, quality=92)
    return path


def make_title_image(path: Path, title: str, size: tuple[int, int]) -> Path:
    width, height = size
    scale = width / 720
    _, _, accent = _PALETTES[5]
    image = _decorate(_gradient(size, (6, 8, 16), (18, 14, 28)), accent, seed=7)
    draw = ImageDraw.Draw(image)

    draw.rectangle(
        [round(26 * scale), round(26 * scale), width - round(26 * scale), height - round(26 * scale)],
        outline=(255, 255, 255, 50),
        width=max(2, round(2 * scale)),
    )

    label_font = _font(max(14, round(20 * scale)))
    draw.text(
        (round(64 * scale), round(height * 0.30)),
        "AI 漫剧 · 样片预览",
        font=label_font,
        fill=(*accent, 255),
    )

    title_font = _font(max(30, round(70 * scale)), bold=True)
    max_width = width - round(128 * scale)
    lines = _wrap(draw, title, title_font, max_width)[:3]
    while len(lines) > 2 and title_font.size > round(40 * scale):
        title_font = _font(max(30, title_font.size - 6), bold=True)
        lines = _wrap(draw, title, title_font, max_width)[:3]

    y = round(height * 0.35)
    for line in lines:
        draw.text((round(64 * scale), y), line, font=title_font, fill=(255, 255, 255, 245))
        y += round(title_font.size * 1.28)

    draw.line(
        [(round(66 * scale), y + round(22 * scale)), (round(230 * scale), y + round(22 * scale))],
        fill=(*accent, 220),
        width=max(3, round(4 * scale)),
    )
    draw.text(
        (round(66 * scale), y + round(46 * scale)),
        "DIFY × MOCK RENDER",
        font=_font(max(13, round(18 * scale))),
        fill=(255, 255, 255, 150),
    )

    path.parent.mkdir(parents=True, exist_ok=True)
    image.convert("RGB").save(path, quality=92)
    return path


def make_subtitle_png(path: Path, text: str, size: tuple[int, int], accent: tuple[int, int, int] = (255, 190, 92)) -> Path:
    width, height = size
    scale = width / 720
    text = " ".join((text or "").split())
    if not text:
        raise ValueError("字幕文本为空")

    canvas = Image.new("RGBA", size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)

    max_text_width = width * 0.78
    font_size = max(20, round(41 * scale))
    lines: list[str] = []
    while font_size >= max(16, round(24 * scale)):
        font = _font(font_size)
        lines = _wrap(draw, text, font, max_text_width)
        if len(lines) <= 2:
            break
        font_size -= 2

    font = _font(font_size)
    lines = lines[:3]
    line_height = round(font_size * 1.34)
    block_width = max(draw.textlength(line, font=font) for line in lines)
    padding_x = round(26 * scale)
    padding_y = round(18 * scale)
    box_width = min(width - round(60 * scale), block_width + padding_x * 2)
    box_height = line_height * len(lines) + padding_y * 2
    left = (width - box_width) / 2
    top = height - round(268 * scale) - box_height

    draw.rounded_rectangle(
        [left, top, left + box_width, top + box_height],
        radius=round(12 * scale),
        fill=(8, 8, 12, 188),
        outline=(255, 255, 255, 34),
        width=1,
    )
    draw.rounded_rectangle(
        [left + round(12 * scale), top + round(22 * scale), left + round(17 * scale), top + box_height - round(22 * scale)],
        radius=round(3 * scale),
        fill=(*accent, 235),
    )

    draw.multiline_text(
        (width / 2, top + box_height / 2),
        "\n".join(lines),
        font=font,
        fill=(255, 255, 255, 255),
        anchor="mm",
        align="center",
        spacing=round(8 * scale),
        stroke_width=max(1, round(2 * scale)),
        stroke_fill=(0, 0, 0, 220),
    )

    path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(path)
    return path
