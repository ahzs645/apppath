"""Compile an edit of TCGer's Swift app against the libraries of the last full build.

    python3 scripts/apps/ios/quick.py

build-uikit.sh plans, compiles, links and compresses the whole package. After an edit only
TCGer's own files can differ, so this reads the two commands that built them from Swift Build's
records, and runs them again for the files that changed: without optimisation, without debug data
and without compression. For the hot reload server. Publish only what build-uikit.sh made.

Exit codes: 0 built, 1 a mistake in the Swift files, 3 the last full build does not fit.
"""
from pathlib import Path
import gzip
import json
import os
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(root / 'scripts/lab'))
from compact import compact  # noqa: E402

product = 'TCGerIOS'
package = root / '.runtimes/mobile-uikit/Examples/AppPathUIKit'
source = package / 'Sources' / product
site = root / 'dist/pages/lab/tcger-ios' / f'{product}.wasm.gz'
work = package / '.build/quick'


class NoFit(Exception):
    """A full build is needed."""


def msgpack(data):
    """The records are MessagePack. Yields each list in them that is an argument list."""
    def many(count, at):
        items = []
        for _ in range(count):
            item, at = read(at)
            items.append(item)
        strings = [item for item in items if isinstance(item, str)]
        if '-module-name' in strings and product in strings:
            found.append(strings)
        return items, at

    def number(at, width):
        return int.from_bytes(data[at:at + width], 'big')

    def text(at, size):
        return data[at:at + size].decode('utf8', 'replace'), at + size

    def read(at):
        kind = data[at]
        at += 1
        if kind < 0x80 or kind >= 0xE0:
            return kind, at
        if kind < 0x90:
            return many(2 * (kind & 15), at)
        if kind < 0xA0:
            return many(kind & 15, at)
        if kind < 0xC0:
            return text(at, kind & 31)
        if kind < 0xC4:
            return None, at
        if kind < 0xC7 or 0xD9 <= kind <= 0xDB:
            width = 1 << (kind - (0xC4 if kind < 0xC7 else 0xD9))
            return text(at + width, number(at, width))
        if kind < 0xCA:
            width = 1 << (kind - 0xC7)
            return None, at + width + 1 + number(at, width)
        if kind < 0xCC:
            return None, at + (4 << (kind - 0xCA))
        if kind < 0xD4:
            return None, at + (1 << ((kind - 0xCC) % 4))
        if kind < 0xD9:
            return None, at + 1 + (1 << (kind - 0xD4))
        width = 2 << ((kind - 0xDC) % 2)
        return many(number(at, width) * (2 if kind >= 0xDE else 1), at + width)

    found, at = [], 0
    while at < len(data):
        _, at = read(at)
    return found


def recorded():
    """The compile and the link of the last full build, and when it was."""
    records = list(package.glob('.build/wasm/out/Intermediates.noindex/XCBuildData/*.xcbuilddata/manifest.json'))
    if not records or not site.exists():
        raise NoFit('Build the whole app first.')
    manifest = max(records, key=lambda file: file.stat().st_mtime)
    stamp = [str(manifest), manifest.stat().st_mtime_ns]
    saved = work / 'commands.json'
    if saved.exists():
        known = json.loads(saved.read_text())
        if known['stamp'] == stamp:
            return known
    links = [
        command['args'] for name, command in json.loads(manifest.read_text())['commands'].items()
        if f'{product}-product' in name and '-emit-executable' in (command.get('args') or [])
    ]
    compiles = [
        words[next(i for i, word in enumerate(words) if word.endswith('/swiftc')):]
        for words in msgpack(manifest.with_name('task-store.msgpack').read_bytes())
        if any(word.endswith('/swiftc') for word in words) and '-output-file-map' in words
    ]
    if not links or not compiles:
        raise NoFit('The records of the last build have another form.')
    work.mkdir(parents=True, exist_ok=True)
    commands = {'stamp': stamp, 'compile': quick_compile(compiles[0]), 'link': quick_link(links[0])}
    # What was compiled for another full build cannot be used again.
    for old in work.glob('*.*'):
        old.unlink()
    saved.write_text(json.dumps(commands))
    return commands


def without(words, flags, pairs):
    """The words without some flags, and without some flags and the word after each."""
    kept, skip = [], False
    for word in words:
        if skip:
            skip = False
        elif word in pairs:
            skip = True
        elif word not in flags:
            kept.append(word)
    return kept


def quick_compile(words):
    words = without(
        words,
        {'-O', '-Osize', '-whole-module-optimization', '-g', '-save-temps', '-emit-module', '-emit-const-values',
         '-serialize-diagnostics', '-no-emit-module-separately-wmo', '-color-diagnostics', '-validate-clang-modules-once'},
        {'-output-file-map', '-emit-module-path', '-const-gather-protocols-list', '-num-threads', '-working-directory',
         '-clang-build-session-file'},
    )
    return [word for word in words if not word.endswith('.SwiftFileList')] + [
        '-Onone', '-incremental', '-enable-batch-mode', '-j', str(min(4, os.cpu_count() or 2)),
        '-output-file-map', str(work / 'map.json'),
    ]


def quick_link(words):
    out = words.index('-o')
    words = words[:out] + words[out + 2:]
    # Debug data is most of the file, and nothing here reads it.
    return [word for word in words if not word.endswith('.LinkFileList')] + ['-Xlinker', '--strip-debug']


def staged():
    """The files as the app needs them. Only those that differ are written."""
    ios = Path(os.environ.get('MOBILE_SOURCES') or root / '.sources/mobile') / 'tcger/mobile-apps/ios/TCGer/TCGer'
    changed = False
    with tempfile.TemporaryDirectory() as folder:
        folder = Path(folder)
        subprocess.run([sys.executable, root / 'scripts/apps/ios/stage.py', ios, folder], check=True)
        (folder / 'App.swift').write_bytes((root / 'scripts/apps/ios/App.swift').read_bytes())
        names = {file.name for file in folder.iterdir()}
        if names != {file.name for file in source.glob('*.swift')}:
            raise NoFit('Other files belong to the app now.')
        for name in names:
            text = (folder / name).read_bytes()
            if (source / name).read_bytes() != text:
                (source / name).write_bytes(text)
                changed = True
    return changed


def run(words):
    # The recorded words name response files, which stay as they are.
    result = subprocess.run(words, cwd=package, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    if result.returncode:
        print(result.stdout)
        raise SystemExit(1)


def main():
    commands = recorded()
    changed = staged()
    done = work / 'done'
    if not changed and done.exists():
        print('The preview does not use this change.')
        return
    done.unlink(missing_ok=True)
    files = sorted(source.glob('*.swift'))
    outputs = {'': {'swift-dependencies': str(work / 'all.swiftdeps')}}
    for file in files:
        base = str(work / file.stem)
        outputs[str(file)] = {'object': base + '.o', 'swift-dependencies': base + '.swiftdeps',
                              'dependencies': base + '.d'}
    (work / 'map.json').write_text(json.dumps(outputs))
    run(commands['compile'] + [str(file) for file in files])
    module = work / f'{product}.wasm'
    run(commands['link'] + [str(work / (file.stem + '.o')) for file in files] + ['-o', str(module)])
    # The page asks for a gzip file. One that only stores is made at once.
    ready = site.with_name(site.name + '.new')
    ready.write_bytes(gzip.compress(compact(module.read_bytes()), 0))
    ready.replace(site)
    done.touch()


if __name__ == '__main__':
    try:
        main()
    except NoFit as reason:
        print(reason)
        sys.exit(3)
