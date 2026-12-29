"""Fetch only the versioned JSON books for a private PGMaps review.

Use the index that check-catalogue.py validated. The reader's revision is
the first 12 hex digits of the published file's SHA-256. Leave all external
assets on their servers.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
import json
import os
from pathlib import Path
import re
from urllib.request import urlopen

ORIGIN = "https://pgmaps.ahmadjalil.com/data/projects/"
LIMIT = 12 * 1024 * 1024


def check(data, entry):
    row = entry["catalog"]
    if sha256(data).hexdigest()[:12] != entry["revision"]:
        raise ValueError("Publication has changed")
    book = json.loads(data)
    if (book["slug"] != row["slug"] or book["kind"] != row["kind"]
            or not isinstance(book["scenes"], list)):
        raise ValueError("Mismatched book")
    return len(book["scenes"])


def snapshot(args):
    if os.environ.get("APPPATH_PRIVATE_REFERENCE") != "1":
        raise SystemExit("Use the private build directory")
    dest = args.root.resolve()
    if dest.is_relative_to(Path("dist/pages").resolve()):
        raise SystemExit("Keep snapshots outside public files")
    dest.mkdir(mode=0o700, parents=True, exist_ok=True)
    items = json.loads(args.index.read_bytes())["projects"]
    known = {row[0][8:] for group in json.loads(Path("scripts/apps/pgmaps/projects.json").read_bytes()).values()
             for row in group}
    if len(items) != len(known) or {e["catalog"]["slug"] for e in items} != known:
        raise ValueError("Check the project index before collecting definitions")
    for entry in items:
        if (not re.fullmatch(r"[0-9a-f]{12}", entry.get("revision", ""))
                or not re.fullmatch(r"[a-zA-Z0-9_-]+(?:/[a-zA-Z0-9_-]+)*\.json", entry["file"])):
            raise ValueError("Expected revisioned guide paths")

    def fetch(entry):
        name, revision = entry["file"], entry["revision"]
        out = dest / (revision + ".json")
        try:
            if not out.exists() and not args.check:
                url = ORIGIN + name + "?v=" + revision
                with urlopen(url, timeout=24) as response:
                    if response.geturl() != url:
                        raise ValueError("Unexpected redirect")
                    data = response.read(LIMIT+1)
                    if len(data) > LIMIT:
                        raise ValueError("Unexpected guide size")
                check(data, entry)
                temp = out.with_suffix(".tmp")
                with temp.open("wb") as f:
                    os.fchmod(f.fileno(), 0o600)
                    f.write(data)
                temp.replace(out)
            contents = out.read_bytes()
            count = check(contents, entry)
            return dict(guide=name,revision=revision,bytes=len(contents),scenes=count)
        except Exception as error:
            print(name, str(error)[:110], flush=True)
            return dict(guide=name,revision=revision,failed=True)

    with ThreadPoolExecutor(max_workers=3) as pool:
        results = list(pool.map(fetch, items))
    missing = len([r for r in results if r.get("failed")])
    print(len(items)-missing, "of", len(items), "guides,", sum(r.get("bytes",0) for r in results), "bytes")
    if not args.check:
        (dest / "summary.json").write_text(json.dumps(results, indent=2)+"\n")
    return int(missing > 0)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--index", type=Path, default=Path("dist/new/reference/current-index.json"))
    parser.add_argument("--root", type=Path, default=Path("dist/new/reference/guides"))
    parser.add_argument("--check", action="store_true")
    raise SystemExit(snapshot(parser.parse_args()))
