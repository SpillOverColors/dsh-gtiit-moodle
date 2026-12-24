"""Refresh the two README download cells from GitHub release metadata."""
import json
import re
import sys
from pathlib import Path

BASE = "https://github.com/zyn3036501997-del/dsh-gtiit-moodle/releases"
PACKAGES = {
    "dsh": ("v", "dsh-gtiit-moodle", "DSH"),
    "codex": ("codex-v", "gtiit-codex", "Codex"),
}


def update(readme, releases):
    for key, (prefix, package, label) in PACKAGES.items():
        candidates = {}
        for release in releases:
            tag = release["tag_name"]
            match = re.fullmatch(prefix + r"([0-9]+\.[0-9]+\.[0-9]+)", tag)
            if not match or release["draft"] or release["prerelease"]:
                continue
            version = match[1]
            url = f"{BASE}/download/{tag}/{package}-{version}.zip"
            assets = {a["browser_download_url"] for a in release["assets"]
                      if a["state"] == "uploaded" and a["size"] > 0}
            if url in assets and url + ".sha256.txt" in assets:
                candidates[tuple(map(int, version.split(".")))] = (version, tag, url)
        if not candidates:
            raise ValueError(f"No complete stable release for {label}")
        version, tag, url = candidates[max(candidates)]
        start = f"<!-- download:{key} -->"
        end = f"<!-- /download:{key} -->"
        if readme.count(start) != 1 or readme.count(end) != 1:
            raise ValueError(f"Check README markers for {label}")
        before, rest = readme.split(start)
        _, after = rest.split(end)
        readme = f'''{before}{start}
      <a href="{url}"><img src="./.github/downloads/{key}.svg" width="174" alt="下载 {label} 版 ZIP"></a><br>
      <a href="{BASE}/tag/{tag}">v{version}</a> · <a href="{url}.sha256.txt">SHA-256</a>
      {end}{after}'''
    return readme


if __name__ == "__main__":
    path = Path("README.md")
    releases = [item for page in json.load(sys.stdin) for item in page]
    old = path.read_text(encoding="utf-8")
    new = update(old, releases)
    if old != new:
        path.write_text(new, encoding="utf-8", newline="\n")
