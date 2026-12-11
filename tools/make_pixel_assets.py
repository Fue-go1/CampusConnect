"""
make_pixel_assets.py
--------------------
Generates the placeholder pixel-art images used by CampusConnect:

  icons/icon-192.png, icons/icon-512.png      app icons (manifest)
  icons/icon-maskable-512.png                 maskable app icon (Android)
  icons/apple-touch-icon.png                  180 px icon for iOS home screen
  icons/favicon-32.png                        browser tab icon
  stamps/<category>.png                       passport stamps for career, sports,
                                              entrepreneurship and academic talks
                                              (music, tech, arts, faith come from Figma)

Pure Python (no Pillow needed): PNG files are written by hand with zlib.
Run from the project root:   python tools/make_pixel_assets.py

Replace the stamps with the group's own pixel art later; keep the same file
names (or update STAMP_FILES in js/utils.js).
"""
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def write_png(path, grid, palette, scale):
    """grid: list of strings, one char per pixel; palette: char -> (r,g,b,a)."""
    h = len(grid)
    w = len(grid[0])
    raw = bytearray()
    for row in grid:
        line = bytearray()
        for ch in row:
            line += bytes(palette[ch]) * scale
        for _ in range(scale):
            raw.append(0)  # filter type 0 (none) for each scanline
            raw += line
    width, height = w * scale, h * scale

    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(bytes(raw), 9))
    png += chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


# ---------------------------------------------------------------- app icon
# 16 x 16 pixel "C" for CampusConnect with a cream location dot.
# I = ink background, M = magenta accent, W = cream, D = darker magenta shade
ICON = [
    "IIIIIIIIIIIIIIII",
    "IIIIIIIIIIIIIIII",
    "IIIIIMMMMMMIIIII",
    "IIIIMMMMMMMMIIII",
    "IIIMMMDDDDMMMIII",
    "IIIMMDIIIIDMMIII",
    "IIMMDIIIIIIIIIII",
    "IIMMDIIIIIIWWIII",
    "IIMMDIIIIIIWWIII",
    "IIMMDIIIIIIIIIII",
    "IIIMMDIIIIDMMIII",
    "IIIMMMDDDDMMMIII",
    "IIIIMMMMMMMMIIII",
    "IIIIIMMMMMMIIIII",
    "IIIIIIIIIIIIIIII",
    "IIIIIIIIIIIIIIII",
]
ICON_PAL = {
    "I": hex_rgb("#1F1927") + (255,),
    "M": hex_rgb("#CD245E") + (255,),
    "D": hex_rgb("#9E1A47") + (255,),
    "W": hex_rgb("#F9F6F1") + (255,),
}

# Maskable icon: same art with extra padding so it survives circle masks.
MASKABLE = ["I" * 20] * 2 + ["II" + r + "II" for r in ICON] + ["I" * 20] * 2

# ---------------------------------------------------------------- stamps
# The group's Figma file has pixel-art stamps for four categories; they were
# exported straight from Figma and are NOT generated here:
#   music.png (mic), tech.png (star), arts.png (game pad), faith.png (heart)
# This script draws the other four in the same style: one solid colour on a
# transparent background, a 14 x 14 pixel grid scaled 4x to 56 px.
# Colour is never the only cue: the app prints the event title next to each stamp.
STAMPS = {
    "career": ("#0F7B6C", [          # briefcase
        "..............",
        "..............",
        ".....####.....",
        "....#....#....",
        "..##########..",
        "..##########..",
        "..##########..",
        "..####..####..",
        "..##########..",
        "..##########..",
        "..##########..",
        "..............",
        "..............",
        "..............",
    ]),
    "sports": ("#B93A0B", [          # ball
        "..............",
        ".....####.....",
        "...########...",
        "..###.##.###..",
        "..##..##..##..",
        ".#####..#####.",
        ".####....####.",
        ".####....####.",
        ".#####..#####.",
        "..##..##..##..",
        "..###.##.###..",
        "...########...",
        ".....####.....",
        "..............",
    ]),
    "entrepreneurship": ("#3F6212", [  # light bulb (an idea)
        "..............",
        ".....####.....",
        "....######....",
        "...########...",
        "...########...",
        "...########...",
        "...########...",
        "....######....",
        ".....####.....",
        ".....####.....",
        "..............",
        ".....####.....",
        "......##......",
        "..............",
    ]),
    "academic-talks": ("#1F4E5F", [  # speech bubble
        "..............",
        "..##########..",
        ".############.",
        ".############.",
        ".##........##.",
        ".############.",
        ".##........##.",
        ".############.",
        ".############.",
        "..##########..",
        "...###........",
        "...##.........",
        "...#..........",
        "..............",
    ]),
}


def main():
    icons = os.path.join(ROOT, "icons")
    stamps = os.path.join(ROOT, "stamps")
    os.makedirs(icons, exist_ok=True)
    os.makedirs(stamps, exist_ok=True)

    write_png(os.path.join(icons, "icon-192.png"), ICON, ICON_PAL, 12)
    write_png(os.path.join(icons, "icon-512.png"), ICON, ICON_PAL, 32)
    write_png(os.path.join(icons, "icon-maskable-512.png"), MASKABLE, ICON_PAL, 26)  # 520 px
    write_png(os.path.join(icons, "apple-touch-icon.png"), ICON, ICON_PAL, 12)       # 192 px, iOS scales
    write_png(os.path.join(icons, "favicon-32.png"), ICON, ICON_PAL, 2)

    for name, (colour, grid) in STAMPS.items():
        pal = {".": (0, 0, 0, 0), "#": hex_rgb(colour) + (255,)}
        write_png(os.path.join(stamps, name + ".png"), grid, pal, 4)  # 56 px

    print("Icons and stamps written.")


if __name__ == "__main__":
    main()
