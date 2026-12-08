"""The interface's fonts as TrueType files, unpacked from the web game's packages (egui cannot read WOFF).

fonts.py  (after `bun install`)
"""
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PACKAGES = ROOT / "node_modules/@fontsource"
OUT = ROOT / "assets/fonts"
FONTS = {
    "nunito-semibold.ttf": ("nunito", "nunito-latin-600-normal.woff"),
    "nunito-extrabold.ttf": ("nunito", "nunito-latin-800-normal.woff"),
    "jacquard24.ttf": ("jacquard-24", "jacquard-24-latin-400-normal.woff"),
}


def unpack(woff: bytes) -> bytes:
    """WOFF 1 is a font with each table compressed on its own."""
    signature, flavor, _, count = struct.unpack(">4sIIH", woff[:14])
    assert signature == b"wOFF"
    tables = [struct.unpack(">4sIIII", woff[44 + i * 20 : 64 + i * 20]) for i in range(count)]

    power = 1
    while power * 2 <= count:
        power *= 2
    header = struct.pack(">IHHHH", flavor, count, power * 16, power.bit_length() - 1, count * 16 - power * 16)

    records, body = b"", b""
    offset = 12 + count * 16
    for tag, start, packed, length, checksum in tables:
        data = woff[start : start + packed]
        if packed != length:
            data = zlib.decompress(data)
        records += struct.pack(">4sIII", tag, checksum, offset + len(body), length)
        body += data + b"\0" * (-length % 4)

    return header + records + body


OUT.mkdir(parents=True, exist_ok=True)
for name, (package, source) in FONTS.items():
    (OUT / name).write_bytes(unpack((PACKAGES / package / "files" / source).read_bytes()))
    (OUT / f"{package}-OFL.txt").write_bytes((PACKAGES / package / "LICENSE").read_bytes())
    print(name)
