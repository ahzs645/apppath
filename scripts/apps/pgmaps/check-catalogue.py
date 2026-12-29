"""Compare the guide's project routes to PGMaps. No files are edited."""
import argparse
import json
from collections import Counter
from pathlib import Path
from urllib.request import urlopen

URL = "https://pgmaps.ahmadjalil.com/data/projects/index.json"
GROUPS = {"index-preset": "Index Lab presets", "research-pack": "Research packs",
          "raster-story": "Climate maps", "map-story": "Map stories"}


def compare(catalogue, pinned):
    live = {}
    for item in catalogue["projects"]:
        record = item["catalog"]
        key = "project-" + record["slug"]
        if key in live:
            raise ValueError("Duplicate project in published index " + key)
        live[key] = (GROUPS.get(record["kind"], record["kind"]), record["title"], record["region"])
    existing = {}
    for group, rows in pinned.items():
        for key, title, area in rows:
            if key in existing:
                raise ValueError("Duplicate project in guide " + key)
            existing[key] = (group, title, area)
    for key in sorted(set(live) | set(existing)):
        if existing.get(key) != live.get(key):
            print(key, existing.get(key, "missing"), "→", live.get(key, "missing"))
    print(len(live), "published projects", dict(Counter(row[0] for row in live.values())))
    return existing == live


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("index", nargs="?", type=Path, help="Previously saved project index")
    args = cli.parse_args()
    pinned = json.loads(Path(__file__).with_name("projects.json").read_text())
    if args.index:
        catalogue = json.loads(args.index.read_text())
    else:
        with urlopen(URL, timeout=30) as remote:
            catalogue = json.load(remote)
    if not compare(catalogue, pinned):
        raise SystemExit("The project lists differ. Review changed entries and test them in the app.")
    print("Matched every project slug, title, region and reader category.")


if __name__ == "__main__":
    main()
