#!/usr/bin/env python3
"""
Fetch first-screen screenshots for every site in a backup JSON.

Usage:
  python3 tools/fetch-screenshots.py path/to/inspire-collection-YYYY-MM-DD.json
  python3 tools/fetch-screenshots.py path/to/backup.json --force   # re-fetch even if exists

Backup JSON is what the "备份" button in the app produces. Screenshots land
in assets/screenshots/<hostname>.jpg, matching the path the app expects.

mshots returns a small placeholder image while it generates the real screenshot,
so this script retries with backoff until a real image comes back.
"""

import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "assets" / "screenshots"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
    "Referer": "https://wordpress.com/",
    "Accept": "image/jpeg,image/png,image/*,*/*;q=0.8",
}

PLACEHOLDER_BYTES = 4000     # mshots placeholder is ~1-3 KB
MAX_RETRIES = 6
RETRY_DELAY = 5              # seconds


def safe_filename(url: str) -> str:
    host = urllib.parse.urlparse(url).hostname or ""
    host = re.sub(r"^www\.", "", host.lower())
    return re.sub(r"[^a-z0-9.-]", "_", host)


def mshots_url(url: str, w: int = 720, h: int = 540) -> str:
    return f"https://s.wordpress.com/mshots/v1/{urllib.parse.quote(url, safe='')}?w={w}&h={h}"


def fetch(url):
    for attempt in range(1, MAX_RETRIES + 1):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=40) as resp:
                data = resp.read()
                if len(data) < PLACEHOLDER_BYTES:
                    print(f"    placeholder ({len(data)} B) try {attempt}/{MAX_RETRIES}")
                    time.sleep(RETRY_DELAY)
                    continue
                return data
        except Exception as exc:
            print(f"    error: {exc} (try {attempt}/{MAX_RETRIES})")
            time.sleep(RETRY_DELAY)
    return None


def main(json_path, force):
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    sites = json.loads(Path(json_path).read_text())
    total = len(sites)
    saved = 0
    skipped = 0
    failed = []

    for idx, site in enumerate(sites, 1):
        url = site.get("url")
        if not url:
            continue
        out = OUT_DIR / f"{safe_filename(url)}.jpg"
        label = f"[{idx}/{total}] {url}"
        if out.exists() and out.stat().st_size > PLACEHOLDER_BYTES and not force:
            print(f"{label}\n    skip (cached)")
            skipped += 1
            continue
        print(label)
        data = fetch(mshots_url(url))
        if data:
            out.write_bytes(data)
            print(f"    saved → {out.relative_to(ROOT)} ({len(data)} B)")
            saved += 1
        else:
            print("    FAILED")
            failed.append(url)
        # be polite
        time.sleep(0.6)

    print()
    print(f"Done. saved={saved} cached={skipped} failed={len(failed)}")
    if failed:
        print("Failed URLs:")
        for u in failed:
            print(f"  - {u}")
    return 0 if not failed else 1


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)
    json_arg = sys.argv[1]
    force_arg = "--force" in sys.argv[2:]
    sys.exit(main(json_arg, force_arg))
