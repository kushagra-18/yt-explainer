#!/usr/bin/env python3
"""Video clips for @doc {clip: "name"}: real footage, played frame-exactly by the engine.

Front matter:
  clips:
    cursor: {src: "commons:File:Some video.ogv", from: 20, to: 28, credit: "Univ. of Pittsburgh, CC BY 2.5"}
    arm:    {src: "assets/raw/arm.mp4", from: 44, to: 50, fps: 15}

`yt clips` downloads each source (Commons: the original file; or a local path), cuts [from, to] and writes
JPEG frame sheets to assets/clips/<name>/ (s01.jpg … + clip.json). The engine shows one tile of one sheet per
frame (decoding="sync"), so seeking and parallel render workers give identical pixels, with no <video> element.
Only free-licensed footage (Commons, CC) or the user's own files — never a channel's YouTube video.
"""
import json
import math
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path.cwd()
UA = {"User-Agent": "yt-explainer/1.0 (video clips)"}
W, H, COLS, ROWS = 960, 540, 5, 5


def meta():
    p = ROOT / ".yt" / "meta.json"
    return json.loads(p.read_text()) if p.exists() else {}


def commons(title):
    q = urllib.parse.urlencode({"action": "query", "prop": "imageinfo", "iiprop": "url|extmetadata", "format": "json", "titles": title})
    with urllib.request.urlopen(urllib.request.Request("https://commons.wikimedia.org/w/api.php?" + q, headers=UA), timeout=60) as r:
        page = next(iter(json.loads(r.read())["query"]["pages"].values()))
    if "imageinfo" not in page:
        raise SystemExit(f"not on Commons: {title}")
    ii = page["imageinfo"][0]
    lic = ii.get("extmetadata", {}).get("LicenseShortName", {}).get("value", "?")
    art = ii.get("extmetadata", {}).get("Artist", {}).get("value", "")
    return ii["url"], lic, art


def build(name, c):
    out = ROOT / "assets" / "clips" / name
    out.mkdir(parents=True, exist_ok=True)
    src = c["src"]
    raw = ROOT / "assets" / "raw"
    raw.mkdir(parents=True, exist_ok=True)
    info = {}
    if src.startswith("commons:"):
        title = src[len("commons:"):]
        title = title if title.startswith("File:") else "File:" + title
        url, lic, art = commons(title)
        info = {"source": "https://commons.wikimedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_")), "license": lic}
        f = raw / (name + Path(urllib.parse.urlparse(url).path).suffix)
        if not f.exists():
            print(f"{name}: downloading {title}", flush=True)
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300) as r:
                f.write_bytes(r.read())
    else:
        f = (ROOT / src) if not Path(src).is_absolute() else Path(src)
        if not f.exists():
            raise SystemExit(f"{name}: no file {f}")
    a, b, fps = float(c.get("from", 0)), float(c.get("to", c.get("from", 0) + 8)), int(c.get("fps", 15))
    for old in out.glob("s*.jpg"):
        old.unlink()
    n = int(math.floor((b - a) * fps))
    vf = f"fps={fps},scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},tile={COLS}x{ROWS}"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(a), "-t", str(b - a), "-i", str(f), "-vf", vf, "-q:v", "3", str(out / "s%02d.jpg")], check=True)
    sheets = sorted(p.name for p in out.glob("s*.jpg"))
    man = {"name": name, "fps": fps, "w": W, "h": H, "cols": COLS, "rows": ROWS, "n": min(n, len(sheets) * COLS * ROWS),
           "sheets": [f"assets/clips/{name}/{s}" for s in sheets], "from": a, "to": b, "credit": c.get("credit", ""), **info}
    (out / "clip.json").write_text(json.dumps(man, indent=1))
    print(f"{name}: {man['n']} frames @ {fps} fps ({b - a:.1f}s) -> {len(sheets)} sheet(s)  {info.get('license', '')}")


if __name__ == "__main__":
    clips = meta().get("clips") or {}
    if not clips:
        raise SystemExit("no clips: in the front matter")
    only = set(sys.argv[1:])
    for k, v in clips.items():
        if not only or k in only:
            build(k, v)
