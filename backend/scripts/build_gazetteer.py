"""Rebuild app/data/cities.tsv.gz from the GeoNames cities15000 dump.

    curl -O https://download.geonames.org/export/dump/cities15000.zip
    unzip cities15000.zip
    uv run python scripts/build_gazetteer.py cities15000.txt

GeoNames data is licensed CC BY 4.0.
"""

import gzip
import sys
from pathlib import Path

OUT = Path(__file__).parent.parent / "app" / "data" / "cities.tsv.gz"

# Districts of a larger city, abandoned places and historical places: none of these
# is the name someone would give for "where I was".
SKIP = {"PPLX", "PPLQ", "PPLW", "PPLH", "PPLCH"}


def main(source: str) -> None:
    rows = []
    with open(source, encoding="utf-8") as f:
        for line in f:
            c = line.rstrip("\n").split("\t")
            name, lat, lng, code, country, population, tz = (
                c[1], c[4], c[5], c[7], c[8], c[14], c[17],
            )  # fmt: skip
            if code in SKIP:
                continue
            rows.append((name, country, f"{float(lat):.4f}", f"{float(lng):.4f}", population, tz))
    rows.sort()
    body = "".join("\t".join(r) + "\n" for r in rows).encode()
    # mtime=0 keeps the output byte-identical between runs
    OUT.write_bytes(gzip.compress(body, 9, mtime=0))
    print(f"{len(rows)} cities, {OUT.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main(sys.argv[1])
