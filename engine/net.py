#!/usr/bin/env python3
"""yt net — network maps for @netmap (metro, suburban rail, freight corridors, expressways, airports).

  yt net new <name> [--proj geo|xy|india] [--shared]   scaffold nets/<name>.json (video folder) or K/assets/data/nets/
  yt net coords <name> [--suffix " metro station"] [--redo]
                                                       fill station coordinates from Wikipedia (st entries set to null)
  yt net check <name> [--view all|<preset>|{lat,lon,span}] [--labels none] [--params '{upto: 1853, labels: ["CSMT"]}']
                                                       render the whole net -> nets/<name>-check.png  (LOOK at it)
  yt net list                                          shared nets in K/assets/data/nets

Schema and workflow: ~/.claude/skills/yt-network/SKILL.md + references/net-schema.md
"""
import json, os, shutil, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

K = Path(__file__).resolve().parent.parent
SHARED = K / "assets" / "data" / "nets"
UA = {"User-Agent": "yt-explainer-netmap/1.0 (educational video maps)"}


def find(name):
    for p in (Path.cwd() / "nets" / f"{name}.json", SHARED / f"{name}.json"):
        if p.exists():
            return p
    raise SystemExit(f"net {name} not found in ./nets or {SHARED}. Make it: yt net new {name}")


def get(url):
    for k in range(6):
        try:
            return json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read())
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            time.sleep(10 * (k + 1))
    raise SystemExit("Wikipedia rate-limited; try again in a minute")


TEMPLATES = {
    "geo": {
        "name": "Example Metro", "proj": "geo", "dark": True,
        "notes": "Stations: [lat, lon, label side l|r|t|b]. Set a station to null and run `yt net coords` to fetch it. Base rings are [lat, lon] lists (hand-traced, original).",
        "base": {"bg": "land", "land": [], "water": [], "rivers": [], "parks": [], "isles": [], "labels": []},
        "lines": {"red": {"name": "Red Line", "color": "#E63946", "style": "metro"}},
        "st": {"Station A": None, "Station B": None},
        "segs": {"r2010": {"line": "red", "year": 2010, "via": ["Station A", "Station B"]}},
        "blocks": {},
        "views": {},
    },
    "xy": {
        "name": "Example Airport", "proj": "xy", "dark": True,
        "notes": "Coordinates in metres: [x east, y north] from any origin (e.g. the airport reference point). Runways are segs on a line with style runway (width in metres). Terminals are blocks (polygons) with a year.",
        "base": {"bg": "land", "smooth": False, "areas": [{"poly": [[-3000, -1500], [3000, -1500], [3000, 1500], [-3000, 1500]], "color": "#2A3A2E", "opacity": 0.5}], "labels": []},
        "lines": {"rwy": {"name": "Runways", "color": "#55606E", "style": "runway", "width": 45}, "metro": {"name": "Metro link", "color": "#E39B12", "style": "metro"}},
        "st": {"09L": [-2000, 300, "l"], "27R": [2000, 300, "r"]},
        "segs": {"rwy1": {"line": "rwy", "year": 1990, "via": ["09L", "27R"], "quiet": False}},
        "blocks": {"T1": {"poly": [[-600, -700], [-100, -700], [-100, -450], [-600, -450]], "year": 1990, "label": "T1"}},
        "views": {},
    },
    "india": {
        "name": "Example Freight Corridor", "proj": "india", "dark": True,
        "notes": "Draws on the official India outline (same as @map). Stations [lat, lon, side]. Use scene param states: [..] to highlight states.",
        "base": {},
        "lines": {"wdfc": {"name": "Western DFC", "color": "#E63946", "style": "freight"}, "edfc": {"name": "Eastern DFC", "color": "#2F6FDE", "style": "freight"}},
        "st": {"Dadri": None, "JNPT": None},
        "segs": {"w1": {"line": "wdfc", "year": 2023, "via": ["Dadri", "JNPT"]}},
        "blocks": {},
        "views": {},
    },
}


def cmd_new(args):
    name = args[0]
    proj = args[args.index("--proj") + 1] if "--proj" in args else "geo"
    out = (SHARED if "--shared" in args else Path.cwd() / "nets") / f"{name}.json"
    if out.exists():
        raise SystemExit(f"exists: {out}")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(TEMPLATES[proj], indent=1, ensure_ascii=False))
    print(out)


def cmd_coords(args):
    name = args[0]
    suffixes = [args[args.index("--suffix") + 1]] if "--suffix" in args else []
    p = find(name)
    N = json.loads(p.read_text())
    if N.get("proj") == "xy":
        raise SystemExit("xy nets use metres, not lat/lon: measure them from a plan instead")
    wiki = N.get("wiki", {})
    todo = [s for s, v in N["st"].items() if v is None or "--redo" in args]
    miss = []
    for s in todo:
        base = s.split("~")[0]
        cands = ([wiki[s]] if s in wiki else []) + [base + x for x in suffixes] + [base + " railway station", base + " metro station", base + " station", base]
        hit = None
        for c in cands:
            q = urllib.parse.urlencode({"action": "query", "format": "json", "prop": "coordinates", "titles": c, "redirects": 1})
            d = get("https://en.wikipedia.org/w/api.php?" + q)
            for pg in d.get("query", {}).get("pages", {}).values():
                if pg.get("coordinates"):
                    co = pg["coordinates"][0]
                    hit = (round(co["lat"], 5), round(co["lon"], 5), pg["title"])
                    break
            time.sleep(0.4)
            if hit:
                break
        if hit:
            side = (N["st"][s] or [None, None, "r"])[2] if isinstance(N["st"][s], list) and len(N["st"][s]) > 2 else "r"
            N["st"][s] = [hit[0], hit[1], side]
            print(f"  {s:<28} {hit[0]:.5f}, {hit[1]:.5f}   ({hit[2]})")
        else:
            miss.append(s)
    p.write_text(json.dumps(N, indent=1, ensure_ascii=False))
    if miss:
        print("NOT FOUND (add \"wiki\": {name: \"Exact Wikipedia title\"} or type [lat, lon, side] by hand): " + ", ".join(miss))
    print(f"{len(todo) - len(miss)}/{len(todo)} filled -> {p}")


def cmd_check(args):
    name = args[0]
    p = find(name)
    view = args[args.index("--view") + 1] if "--view" in args else "all"
    labels = '[]' if "--labels" in args and args[args.index("--labels") + 1] == "none" else '"all"'
    out_png = Path(args[args.index("--out") + 1]) if "--out" in args else (Path.cwd() / "nets" if (Path.cwd() / "nets").exists() else Path.cwd()) / f"{name}-check.png"
    vids = Path(os.environ.get("YT_VIDEOS", Path.home() / "yt-explainers" / "videos"))
    d = vids / f".netcheck-{name}"
    if not d.exists():
        subprocess.run([str(K / "bin" / "yt"), "new", d.name], check=True, stdout=subprocess.DEVNULL)
    (d / "nets").mkdir(exist_ok=True)
    shutil.copy(p, d / "nets" / f"{name}.json")
    v = view if view.startswith("{") else json.dumps(view)
    extra = (", " + args[args.index("--params") + 1].strip()[1:-1]) if "--params" in args else ""  # extra @netmap params (later keys win)
    (d / "video.md").write_text(f"""---
genre: explainer
title: "check"
subscribe: false
endscreen: false
title_card: false
---

# Hook

@netmap {{net: "{name}", view: {v}, upto: "all", labels: {labels}, labelSize: 24, year: false, legend: {"false" if labels == "[]" else "true"}, compass: {"false" if labels == "[]" else "true"}, cam: "still"{extra}}}
Yeh sirf map check karne ke liye ek line hai, isme aur kuch nahi hai.
""")
    r = subprocess.run([str(K / "bin" / "yt"), "qa", "3"], cwd=d, capture_output=True, text=True)
    snaps = sorted((d / "qa" / "snaps").glob("frame-*.png"))
    if not snaps:
        print(r.stdout[-2000:], r.stderr[-2000:])
        raise SystemExit("check render failed (see above; run `yt plan` in " + str(d) + ")")
    out_png.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy(snaps[-1], out_png)
    print(out_png)


def cmd_list(_):
    for f in sorted(SHARED.glob("*.json")):
        N = json.loads(f.read_text())
        print(f"{f.stem:<16} {N.get('proj', 'geo'):<6} {len(N.get('st', {})):>4} stations {len(N.get('segs', {})):>3} segs {len(N.get('blocks', {})):>3} blocks  {N.get('name', '')}")


if __name__ == "__main__":
    a = sys.argv[1:]
    if not a or a[0] not in ("new", "coords", "check", "list"):
        print(__doc__)
        sys.exit(0)
    {"new": cmd_new, "coords": cmd_coords, "check": cmd_check, "list": cmd_list}[a[0]](a[1:])
