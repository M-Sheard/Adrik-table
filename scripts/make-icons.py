#!/usr/bin/env python3
"""Generate simple PWA icons: gold sun on charcoal."""

from pathlib import Path
import struct
import zlib


def write_png(path: Path, size: int) -> None:
    # Draw a filled circle on charcoal using a compact truecolor PNG.
    bg = (22, 19, 16)
    gold = (212, 180, 90)
    ember = (224, 122, 50)
    rows = []
    cx = cy = size / 2
    outer = size * 0.32
    inner = size * 0.14
    for y in range(size):
        row = bytearray()
        row.append(0)  # filter none
        for x in range(size):
            dx = x + 0.5 - cx
            dy = y + 0.5 - cy
            d = (dx * dx + dy * dy) ** 0.5
            if d <= inner:
                color = ember
            elif d <= outer:
                color = gold
            else:
                color = bg
            row.extend(color)
        rows.append(bytes(row))
    raw = b"".join(rows)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    path.write_bytes(png)


def main() -> None:
    out = Path("public/icons")
    out.mkdir(parents=True, exist_ok=True)
    write_png(out / "icon-192.png", 192)
    write_png(out / "icon-512.png", 512)
    write_png(out / "apple-touch-icon.png", 180)


if __name__ == "__main__":
    main()
