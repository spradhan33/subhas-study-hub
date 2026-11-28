import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
ICONS = PUBLIC / "icons"
ICONS.mkdir(parents=True, exist_ok=True)

# Clean geometric SVG icon: graphite logbook grid + rising amber completion bar + "S" monogram
SVG_ICON = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="96" fill="#141413"/>
  <rect x="36" y="36" width="440" height="440" rx="72" fill="#1B1B19" stroke="#2E2E2A" stroke-width="6"/>
  <!-- Graph paper grid -->
  <g stroke="#282824" stroke-width="3">
    <line x1="146" y1="72" x2="146" y2="440"/>
    <line x1="256" y1="72" x2="256" y2="440"/>
    <line x1="366" y1="72" x2="366" y2="440"/>
    <line x1="72" y1="146" x2="440" y2="146"/>
    <line x1="72" y1="256" x2="440" y2="256"/>
    <line x1="72" y1="366" x2="440" y2="366"/>
  </g>
  <!-- Bottom-up productive day fill bars -->
  <rect x="96" y="296" width="84" height="118" rx="8" fill="#2E2E2A"/>
  <rect x="96" y="346" width="84" height="68" rx="6" fill="#E5A038"/>
  <rect x="214" y="216" width="84" height="198" rx="8" fill="#2E2E2A"/>
  <rect x="214" y="270" width="84" height="144" rx="6" fill="#E5A038"/>
  <rect x="332" y="128" width="84" height="286" rx="8" fill="#4FA876"/>
  <!-- Desk lamp dot -->
  <circle cx="374" cy="100" r="16" fill="#E5A038"/>
</svg>"""

(PUBLIC / "favicon.svg").write_text(SVG_ICON, encoding="utf-8")
(ICONS / "icon.svg").write_text(SVG_ICON, encoding="utf-8")

def write_png(path: Path, size: int, maskable: bool = False):
    # Render pixel buffer cleanly using pure Python (no external PIL required)
    bg = (20, 20, 19, 255)        # #141413
    surface = (27, 27, 25, 255)   # #1B1B19
    grid = (46, 46, 42, 255)      # #2E2E2A
    amber = (229, 160, 56, 255)   # #E5A038
    emerald = (79, 168, 118, 255) # #4FA876

    rows = []
    pad = int(size * (0.14 if maskable else 0.08))
    inner = size - 2 * pad
    step = inner // 4

    for y in range(size):
        row = bytearray([0])  # filter type 0
        for x in range(size):
            px = bg
            if pad <= x < size - pad and pad <= y < size - pad:
                px = surface
                lx = x - pad
                ly = y - pad
                # outer frame border
                if lx < 3 or ly < 3 or lx >= inner - 3 or ly >= inner - 3:
                    px = grid
                # graph grid lines
                elif (lx % step < 2) or (ly % step < 2):
                    px = grid

                # 3 rising study-logbook columns
                col_w = int(inner * 0.18)
                col_gap = int(inner * 0.08)
                start_x = int(inner * 0.15)
                bottom_y = int(inner * 0.84)

                # Column 1 (45% filled amber)
                c1x0, c1x1 = start_x, start_x + col_w
                c1_top = int(inner * 0.50)
                c1_fill = int(inner * 0.65)
                if c1x0 <= lx < c1x1 and c1_top <= ly < bottom_y:
                    px = amber if ly >= c1_fill else grid

                # Column 2 (72% filled amber)
                c2x0, c2x1 = c1x1 + col_gap, c1x1 + col_gap + col_w
                c2_top = int(inner * 0.34)
                c2_fill = int(inner * 0.48)
                if c2x0 <= lx < c2x1 and c2_top <= ly < bottom_y:
                    px = amber if ly >= c2_fill else grid

                # Column 3 (100% mastered emerald)
                c3x0, c3x1 = c2x1 + col_gap, c2x1 + col_gap + col_w
                c3_top = int(inner * 0.22)
                if c3x0 <= lx < c3x1 and c3_top <= ly < bottom_y:
                    px = emerald

                # Desk lamp amber dot top-right of col 3
                cx, cy = c3x0 + col_w // 2, int(inner * 0.13)
                r = max(4, int(inner * 0.04))
                if (lx - cx) ** 2 + (ly - cy) ** 2 <= r * r:
                    px = amber
            row.extend(px)
        rows.append(bytes(row))

    raw = b"".join(rows)
    compressed = zlib.compress(raw, 9)

    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack("!I", len(data))
            + tag
            + data
            + struct.pack("!I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack("!IIBBBBB", size, size, 8, 6, 0, 0, 0)
    png = (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", compressed)
        + chunk(b"IEND", b"")
    )
    path.write_bytes(png)

write_png(ICONS / "icon-192.png", 192, maskable=False)
write_png(ICONS / "icon-512.png", 512, maskable=False)
write_png(ICONS / "icon-maskable-512.png", 512, maskable=True)
write_png(PUBLIC / "apple-touch-icon.png", 180, maskable=False)
print("Generated PWA SVG & PNG icons successfully.")
