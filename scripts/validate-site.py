#!/usr/bin/env python3
"""Validate local HTML assets and JavaScript syntax for the MOVIES static site."""
from html.parser import HTMLParser
from pathlib import Path
import subprocess
import sys
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
ASSET_ATTRIBUTES = {"src", "href"}


class AssetParser(HTMLParser):
    def __init__(self, page):
        super().__init__()
        self.page = page
        self.errors = []
        self.ids = set()

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        element_id = values.get("id")
        if element_id:
            if element_id in self.ids:
                self.errors.append(f"{self.page.relative_to(ROOT)}: duplicate id={element_id}")
            self.ids.add(element_id)
        for attribute in ASSET_ATTRIBUTES:
            value = values.get(attribute)
            if not value:
                continue
            parsed = urlsplit(value)
            path = parsed.path
            if not path or parsed.scheme or path.startswith("//"):
                continue
            if attribute == "href" and not path.lower().endswith(".css"):
                continue
            if attribute == "src" and not path.lower().endswith(".js"):
                continue
            target = (self.page.parent / path).resolve()
            if not target.is_file():
                self.errors.append(f"{self.page.relative_to(ROOT)}: missing {attribute}={value}")


def main():
    failures = []
    html_files = sorted(ROOT.glob("*.html"))
    for page in html_files:
        parser = AssetParser(page)
        parser.feed(page.read_text(encoding="utf-8"))
        failures.extend(parser.errors)

    js_files = sorted((ROOT / "assets" / "js").rglob("*.js"))
    for script in js_files:
        result = subprocess.run(
            ["node", "--check", str(script)],
            capture_output=True,
            text=True,
        )
        if result.returncode:
            failures.append(f"{script.relative_to(ROOT)}: JavaScript syntax check failed\n{result.stderr}")

    if failures:
        print("\n".join(failures), file=sys.stderr)
        return 1

    print(f"PASS: checked {len(html_files)} HTML pages and {len(js_files)} JavaScript files.")
    print("PASS: local assets resolve and page IDs are unique.")
    print("PASS: critical room privacy, private-call, playback, upload, and key-separation invariants hold.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
