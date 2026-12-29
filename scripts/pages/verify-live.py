"""Compare the canonical AppPath URLs with the exact Git objects pinned for Pages."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import gzip
import hashlib
from http.client import HTTPException
from pathlib import Path
import re
import subprocess
from urllib.error import URLError
from urllib.parse import quote
from urllib.request import Request, urlopen
from zlib import error as CompressionError

ROOT = Path(__file__).resolve().parents[2]
SITE = "https://projects.ahmadjalil.com/apppath/"
CORE = {
    "index.html", "AppPath-Views.html", "lab/pgmaps-uikit/index.html",
    "lab/pgmaps-web/bundle.js", "lab/tcger-ios/index.html",
    "lab/tcger-ios/TCGerIOS.wasm.gz", "lab/mobile/uikit/AppPathUIKit.wasm.gz",
    "lab/mobile/Inter.woff2", "lab/mobile/device.js", "lab/mobile/device.css",
    "lab/mobile/uikit-boot.js", "lab/pgmaps-pages/projects.json",
    "lab/pgmaps-pages/views/project-iea-data-centres.png",
}


def records(revision):
    if not re.fullmatch(r"[0-9a-f]{40}", revision):
        raise ValueError("Invalid Pages revision")
    result = subprocess.run(["git", "ls-tree", "--full-tree", "-r", "-z", revision],
                            cwd=ROOT, capture_output=True)
    if result.returncode:
        raise RuntimeError("Fetch the pinned site history with git fetch origin gh-pages")
    files = {}
    for row in result.stdout.split(b"\0"):
        if not row:
            continue
        entry, name = row.decode().split("\t", 1)
        mode, kind, digest = entry.split()
        if kind != "blob" or mode not in {"100644", "100755"}:
            raise ValueError("Unexpected Pages entry " + name)
        # upload-pages-artifact excludes hidden files by default.
        if not any(part.startswith(".") for part in name.split("/")):
            files[name] = digest
    return files


def matches(data, digest):
    # Compare the served bytes to the Git blob ID without checking out the site.
    return hashlib.sha1(b"blob %d\0" % len(data) + data, usedforsecurity=False).hexdigest() == digest


def check(item):
    name, digest = item
    url = SITE + quote("" if name == "index.html" else name)
    request = Request(url, headers={"Accept-Encoding": "identity", "Cache-Control": "no-cache"})
    try:
        with urlopen(request, timeout=90) as response:
            if not response.geturl().startswith(SITE):
                return name, "redirect outside AppPath"
            body = response.read()
            if matches(body, digest):
                return name, None
            if response.headers.get("Content-Encoding") == "gzip" and matches(gzip.decompress(body), digest):
                return name, None
            return name, "served bytes differ"
    except (OSError, URLError, HTTPException, CompressionError, EOFError) as exc:
        return name, str(exc)[:160]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--all", action="store_true", help="Fetch all nonhidden files, including guide images")
    args = parser.parse_args()
    revision = (ROOT / "scripts/pages/revision.txt").read_text().strip()
    files = records(revision)
    missing = CORE - set(files)
    if missing:
        raise ValueError("Missing expected public files " + ", ".join(sorted(missing)))
    if not args.all:
        files = {k: v for k, v in files.items() if k in CORE or k.startswith(("lab/views/", "lab/support/", "lab/pgmaps/"))}
    count = len(files)
    print("Checking", count, "canonical URLs against", revision, flush=True)
    failures = {}
    with ThreadPoolExecutor(max_workers=4) as workers:
        for attempt in range(2):
            pending = files if attempt == 0 else {n: files[n] for n in failures}
            if not pending:
                break
            failures = {k: error for k, error in workers.map(check, pending.items()) if error}
    for name, error in failures.items():
        print(name, error)
    print("Matched", count - len(failures), "of", count, "public files")
    return int(bool(failures))


if __name__ == "__main__":
    raise SystemExit(main())
