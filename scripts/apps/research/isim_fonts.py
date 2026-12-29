"""Private Fontconfig configuration for isolated isim processes only.

The version of Pango in isim discovers a WOFF2 family but falls back while
drawing. Decode the local font as a variable TrueType face without editing
its outlines. Nothing is installed in a user or system font directory.
"""
from hashlib import sha256
from pathlib import Path
import subprocess
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / 'dist/new/reference/graded.woff2'
DIRECTORY = SOURCE.parent / 'isim'
FACE = DIRECTORY / 'fonts' / 'Reference.ttf'
DIGEST = 'b306ea12654a7ec0481ec66942da86af9c84f6c9e572b0914fcea1634a15fda2'


def prepare():
    from fontTools.ttLib import TTFont
    if sha256(SOURCE.read_bytes()).hexdigest() != DIGEST:
        raise ValueError('Expected the verified local SF Pro Graded subset')
    FACE.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with TTFont(SOURCE, recalcTimestamp=False) as sf:
        sf.flavor = None
        sf.save(FACE)
    FACE.chmod(0o600)


def config(directory):
    if not FACE.is_file():
        raise ValueError('First run python3 scripts/apps/research/isim_fonts.py')
    path = Path(directory).resolve()
    path.mkdir(mode=0o700, exist_ok=True, parents=True)
    configfile = path / 'app-fonts.conf'
    # An ordinary "prepend" leaves the app-registered Adwaita face first
    # in Pango. Restrict replacement to isim's system sans family.
    configfile.write_text(f"""<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd">
<fontconfig>
  <dir>{escape(str(FACE.parent))}</dir>
  <cachedir>{escape(str(path / 'cache'))}</cachedir>
  <include ignore_missing="yes">/etc/fonts/fonts.conf</include>
  <match target="pattern">
    <test name="family" compare="contains"><string>Adwaita Sans</string></test>
    <edit name="family" mode="assign_replace" binding="strong">
      <string>SF Pro Graded</string>
      <string>Adwaita Sans</string>
      <string>Noto Sans</string>
    </edit>
  </match>
</fontconfig>
""")
    return str(configfile)


if __name__ == '__main__':
    import os
    prepare()
    env = dict(os.environ, FONTCONFIG_FILE=config(DIRECTORY))
    for weight in ('Regular', 'Semibold', 'Bold'):
        match = subprocess.check_output(['fc-match', '-f', '%{file}', 'Adwaita Sans:style='+weight],
                                        text=True, env=env)
        if Path(match) != FACE:
            raise SystemExit('Fontconfig mismatch for ' + weight)
        print('Verified private SF Pro Graded', weight)
