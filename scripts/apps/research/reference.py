"""Read only known demo images and fonts from two owner's local traces.

No network calls. The output is for private comparison only. No scripts,
URLs, headers, request metadata or other resources are saved.
"""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import zipfile

KNOWN = json.loads(Path(__file__).with_name('references.json').read_text())


def collect(entries, directory):
    for entry in entries:
        content = entry.get('response', {}).get('content', {})
        if content.get('mimeType') not in ('font/woff2', 'image/webp'):
            continue
        text = content.get('text', '')
        if content.get('encoding') != 'base64' or not 0 < len(text) < 400_000:
            continue
        data = base64.b64decode(text, validate=True)
        name = KNOWN.get(hashlib.sha256(data).hexdigest())
        if name:
            output = directory / name
            output.write_bytes(data)
            output.chmod(0o600)
            yield name


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('traces', type=Path, nargs='+')
    args = parser.parse_args()
    target = Path('dist/new/reference')
    target.mkdir(mode=0o700, parents=True, exist_ok=True)
    found = set()
    for trace in args.traces:
        with zipfile.ZipFile(trace) as archive:
            candidates = [entry for entry in archive.infolist()
                          if entry.filename.endswith('.har') and not entry.filename.startswith('__MACOSX/')]
            if len(candidates) != 1 or candidates[0].file_size > 200_000_000:
                raise ValueError('Expected a single HAR recording of at most 200 MB')
            with archive.open(candidates[0]) as stream:
                found.update(collect(json.load(stream)['log']['entries'], target))
    if missing := set(KNOWN.values()) - found:
        raise ValueError('Missing reference data for ' + ', '.join(sorted(missing)))
    print('Verified locally', ', '.join(sorted(found)))


if __name__ == '__main__':
    main()
