#!/usr/bin/env python3
"""Build original course covers, lesson visuals, and the final asset manifest."""

from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[2]
CONTENT = ROOT / "apps" / "api" / "prisma" / "content"
CATALOG = json.loads((CONTENT / "catalog.json").read_text(encoding="utf-8"))
THEMES = {
    "scratch": ("#F06449", "#8B3D88", "#FFF4E8"),
    "python": ("#1167B1", "#13A89E", "#EDF7FF"),
    "cpp": ("#253858", "#2F80ED", "#EEF3FA"),
    "ai": ("#6D3BB5", "#D04A80", "#F6EFFF"),
}
INK = "#15233B"
MUTED = "#526178"


def font_path() -> Path:
    for candidate in (
        os.environ.get("CONTENT_FONT_PATH", ""),
        "C:/Windows/Fonts/simhei.ttf",
        "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttf",
    ):
        if candidate and Path(candidate).is_file():
            return Path(candidate)
    raise RuntimeError("Set CONTENT_FONT_PATH to a Chinese TrueType font.")


FONT = font_path()


def rgb(value: str) -> tuple[int, int, int]:
    value = value.removeprefix("#")
    return tuple(int(value[index : index + 2], 16) for index in (0, 2, 4))


def font(size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONT), size=size)


def lines(
    draw: ImageDraw.ImageDraw, text: str, face: ImageFont.FreeTypeFont, width: int
) -> list[str]:
    output, current = [], ""
    for character in text:
        candidate = current + character
        if draw.textlength(candidate, font=face) <= width or not current:
            current = candidate
        else:
            output.append(current)
            current = character
    if current:
        output.append(current)
    return output


def draw_lines(draw, values, x, y, face, fill, line_height):
    for value in values:
        draw.text((x, y), value, font=face, fill=fill)
        y += line_height
    return y


def gradient(start: str, end: str) -> Image.Image:
    width, height = 1280, 720
    left, right = rgb(start), rgb(end)
    image = Image.new("RGB", (width, height))
    pixels = image.load()
    for x in range(width):
        ratio = x / (width - 1)
        color = tuple(
            round(left[channel] * (1 - ratio) + right[channel] * ratio)
            for channel in range(3)
        )
        for y in range(height):
            pixels[x, y] = color
    return image


def save(image: Image.Image, path: Path):
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, "PNG", optimize=True)


def cover(course: dict) -> Path:
    start, end, pale = THEMES[course["path"]]
    image = gradient(start, end)
    draw = ImageDraw.Draw(image)
    draw.ellipse((850, -210, 1430, 370), fill=pale)
    draw.ellipse((1030, 380, 1380, 730), outline="#FFFFFF", width=3)
    draw.rounded_rectangle((74, 62, 354, 110), radius=24, fill="#FFFFFF")
    draw.text(
        (98, 70),
        f'{course["subject"]}  ·  {course["level"]}',
        font=font(24),
        fill=INK,
    )
    title_face = font(57)
    draw_lines(
        draw,
        lines(draw, course["title"], title_face, 720)[:3],
        76,
        180,
        title_face,
        "#FFFFFF",
        79,
    )
    draw.text(
        (80, 452),
        f'{course["age"]}  |  {course["clockHours"]} 课时',
        font=font(27),
        fill=pale,
    )
    summary_face = font(25)
    draw_lines(
        draw,
        lines(draw, course["summary"], summary_face, 700)[:2],
        80,
        512,
        summary_face,
        "#FFFFFF",
        39,
    )
    draw.text(
        (80, 657),
        f'{CATALOG["editorialTeam"]}  ·  内容版本 {CATALOG["version"]}',
        font=font(21),
        fill=pale,
    )
    target = CONTENT / "assets/images/covers" / f'{course["key"]}.png'
    save(image, target)
    return target


def slide(course: dict, chapter: dict, index: int) -> Path:
    start, _, pale = THEMES[course["path"]]
    image = Image.new("RGB", (1280, 720), "#FFFFFF")
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 0, 1280, 22), fill=start)
    draw.rounded_rectangle((58, 62, 330, 106), radius=20, fill=pale)
    draw.text(
        (82, 71),
        f'{course["title"][:12]}  /  {index + 1:02d}',
        font=font(21),
        fill=start,
    )
    title_face = font(52)
    draw_lines(
        draw,
        lines(draw, chapter["title"], title_face, 1110)[:2],
        64,
        155,
        title_face,
        INK,
        70,
    )
    draw.rounded_rectangle(
        (62, 318, 1218, 446), radius=20, fill=pale, outline=start, width=2
    )
    draw.text((90, 336), "本课关键概念", font=font(21), fill=MUTED)
    draw.text((90, 378), chapter["concepts"], font=font(28), fill=INK)
    draw.rounded_rectangle(
        (62, 478, 1218, 605), radius=20, fill="#F4F7FB", outline="#D8E1ED", width=2
    )
    draw.text((90, 496), "实践任务", font=font(21), fill=MUTED)
    draw.text((90, 538), chapter["project"], font=font(28), fill=INK)
    draw.text(
        (64, 657),
        f'{CATALOG["editorialTeam"]}  ·  {course["subject"]}  ·  {course["level"]}',
        font=font(20),
        fill=MUTED,
    )
    draw.text((1125, 657), f"{index + 1:02d} / 05", font=font(20), fill=start)
    target = (
        CONTENT / "assets/images/slides" / f'{course["key"]}-{index + 1:02d}.png'
    )
    save(image, target)
    return target


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    manifest = []
    for course in CATALOG["courses"]:
        artifacts = [("cover", cover(course))]
        artifacts.extend(
            (f"slide-{index + 1}", slide(course, chapter, index))
            for index, chapter in enumerate(course["chapters"])
        )
        for role, path in artifacts:
            manifest.append(
                {
                    "courseKey": course["key"],
                    "role": role,
                    "path": path.relative_to(CONTENT).as_posix(),
                    "mimeType": "image/png",
                    "size": path.stat().st_size,
                    "sha256": digest(path),
                }
            )
        for role in ("handbook", "lab-guide", "teacher-guide"):
            path = CONTENT / "assets/pdfs" / f'{course["key"]}-{role}.pdf'
            if not path.is_file():
                raise RuntimeError(f"Missing PDF: {path}")
            manifest.append(
                {
                    "courseKey": course["key"],
                    "role": role,
                    "path": path.relative_to(CONTENT).as_posix(),
                    "mimeType": "application/pdf",
                    "size": path.stat().st_size,
                    "sha256": digest(path),
                }
            )
    expected = len(CATALOG["courses"]) * 9
    if len(manifest) != expected:
        raise RuntimeError(f"Expected {expected} assets, received {len(manifest)}")
    (CONTENT / "asset-manifest.json").write_text(
        json.dumps(
            {"version": CATALOG["version"], "assets": manifest},
            ensure_ascii=False,
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"Built {len(manifest) - 48} PNG images and indexed 48 PDFs.")


if __name__ == "__main__":
    main()
