#!/usr/bin/env python3
"""The fonts that the instant preview loads when a text needs them: Chinese (also
traditional), Japanese and Korean characters, and stand-ins for SF Mono, SF Rounded and
New York. All have the Open Font License. build.sh runs this.

  python3 -I fonts.py <a folder for downloads> <the folder of the site>
"""
import gzip
import hashlib
import subprocess
import sys
import urllib.request
from pathlib import Path

SOURCE = "https://raw.githubusercontent.com/google/fonts/d50d12f162efc7bde4ce60f64b03949c56c9f317/ofl/"
LETTERS = ("U+0020-024F,U+0370-03FF,U+0400-045F,U+2000-206F,U+20A0-20BF,U+2100-214F,"
           "U+2190-21FF,U+2200-22FF,U+25A0-25FF,U+2713-2717")
FONTS = {
    "han": ("notosanssc/NotoSansSC%5Bwght%5D.ttf", "a3041811a78c361b1de50f953c805e0244951c21c5bd412f7232ef0d899af0da", "NotoSansSC"),
    "korean": ("notosanskr/NotoSansKR%5Bwght%5D.ttf", "194018e6b2b293a7964f037b25c0249ce1418bc9ab3c971060a03aa57861e252", "NotoSansKR"),
    "mono": ("jetbrainsmono/JetBrainsMono%5Bwght%5D.ttf", "48715a42ec242c21e9f02692891e147d022299a52e48d5e413e1a942193ffeda", "JetBrainsMono"),
    "rounded": ("nunito/Nunito%5Bwght%5D.ttf", "bb55a5ca5c2042335b3991af27c4d0705d0ef41cac6164ac737fd8f2a1e85207", "Nunito"),
    "serif": ("sourceserif4/SourceSerif4%5Bopsz,wght%5D.ttf", "97b2d4da6e3cb494b5a1e66ae176914d852ccabef49e0c02c0df25f3e39aca0b", "SourceSerif4"),
}


def characters(codec, first, second):
    found = set()
    for a in first:
        for b in second:
            try:
                found.add(bytes([a, b]).decode(codec))
            except UnicodeDecodeError:
                pass
    return {c for c in found if len(c) == 1}


def everyday():
    """The characters of the usual lists of China, Japan and Taiwan: about 10,000."""
    low = [*range(0x40, 0x7F), *range(0x80, 0xFF)]
    return (characters("gb2312", range(0xA1, 0xF8), range(0xA1, 0xFF))
            | characters("shift_jis", range(0x81, 0x99), low)
            | characters("big5", range(0xA1, 0xC7), low))


def hangul():
    """The 2,350 syllables of the usual list of Korea."""
    return characters("euc_kr", range(0xB0, 0xC9), range(0xA1, 0xFF))


def main(downloads, site):
    downloads.mkdir(parents=True, exist_ok=True)
    (site / "fonts").mkdir(parents=True, exist_ok=True)
    (site / "licenses").mkdir(parents=True, exist_ok=True)
    tools = downloads / "tools"
    if not (tools / "bin/pyftsubset").exists():
        subprocess.run([sys.executable, "-m", "venv", tools], check=True)
        subprocess.run([tools / "bin/pip", "install", "-q", "fonttools==4.61.1"], check=True)
    for name, (address, wanted, licence) in FONTS.items():
        full = downloads / f"{name}.ttf"
        if not full.exists():
            full.write_bytes(urllib.request.urlopen(SOURCE + address).read())
        if hashlib.sha256(full.read_bytes()).hexdigest() != wanted:
            full.unlink()
            sys.exit(f"{address} is not the file that was tested")
        small = downloads / f"{name}-small.ttf"
        if name == "han":
            listed = downloads / "han.txt"
            listed.write_text("".join(sorted(everyday())))
            which = [f"--text-file={listed}", "--unicodes=U+3000-30FF,U+FF00-FFEF", "--layout-features="]
        elif name == "korean":
            listed = downloads / "korean.txt"
            listed.write_text("".join(sorted(hangul())))
            which = [f"--text-file={listed}", "--unicodes=U+3000-303F,U+3130-318F", "--layout-features="]
        else:
            which = [f"--unicodes={LETTERS}", "--layout-features=kern,tnum,lnum"]
        subprocess.run([tools / "bin/pyftsubset", full, *which, "--no-hinting", f"--output-file={small}"], check=True)
        packed = bytearray(gzip.compress(small.read_bytes(), 9, mtime=0))
        packed[9] = 255  # Newer versions of Python write the name of the system here.
        (site / f"fonts/{name}.ttf.gz").write_bytes(packed)
        text = urllib.request.urlopen(SOURCE + address.split("/")[0] + "/OFL.txt").read()
        (site / f"licenses/{licence}-OFL.txt").write_bytes(text)
        print(name, round((site / f"fonts/{name}.ttf.gz").stat().st_size / 1e6, 2), "MB")


main(Path(sys.argv[1]), Path(sys.argv[2]))
