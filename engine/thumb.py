#!/usr/bin/env python3
"""yt thumb — A/B/C thumbnails + matching titles for YouTube "Test & Compare" (1280x720 each).

Every long video gets THREE variants (user, Dec 2026). Each variant = one idea: its own title AND its own
thumbnail that pay off the same promise. Test different ideas, not different fonts.

thumbs:
  - {title: "Mumbai Local: 1 train se 450 km ka network kaise bana?", layout: "photo", photo: train, photo_pos: "46% 40%", kicker: "Mumbai Local", big1: "1 Train", big2: "450 km", sub: "Roz *62 lakh* log.|Yeh jaal bana kaise?", years: ["1853", "2024"], net: mumbai, map_view: core}
  - {title: "Mumbai Local hamesha north kyun badhi?", layout: "map", map: {view: "full", labels: ["Dahanu Road", "CSMT"]}, kicker: "Mumbai Local", big1: "Sirf", big2: "North ↑", arrow: "", sub: "Teen taraf *samundar*.|Toh line gayi kahan?"}
  - {title: "171 saal, 450 km: Mumbai Local ka network kaise phaila", layout: "compare", maps: [{view: {...}, upto: 1853}, {view: "full"}], kicker: "Mumbai Local", big2: "171 saal", big1: "1 line se|450 km", labels: [["1853", "1 line"], ["2024", "~450 km"]]}

layouts
  photo    real photo on the right (photo: name in assets/img, Public domain / CC0 Commons preferred), dark map behind the
           text (net + map_view, optional). Fields: kicker, big1 (white), arrow ("➜" default, "" none), big2 (huge yellow),
           sub (| = new line, *x* = yellow), years (2 chips).
  map      same text block; the right side is the network map itself (map: extra @netmap params, e.g. view, upto,
           labels, rename, labelSize). map_size / map_pos crop it.
  compare  before | after maps side by side (maps: [params, params]), headline big2 + big1, labels: [[chip, text], [chip, text]].
net: defaults to the video's net (mumbai). Old single `thumb: {...}` still works (one variant).
Outputs: upload/thumb-1.jpg, thumb-2.jpg, thumb-3.jpg (+ thumbnail.jpg = variant 1) and upload/AB-TEST.md (title ↔ thumb).
Every word on a thumbnail must be true and sourced like the video (no "world's biggest" unless it is).
"""
import html, json, re, shutil, subprocess, sys
from pathlib import Path

K = Path(__file__).resolve().parent.parent
ROOT = Path.cwd()
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"


def rich(s):
    return re.sub(r"\*([^*]+)\*", r"<b>\1</b>", html.escape(str(s))).replace("|", "<br>")


def js(v):  # python value -> JS object literal text for @netmap params
    return json.dumps(v, ensure_ascii=False)


def netmap_png(net, params, out, labels_none=False):
    view = params.get("view", "all")
    rest = {k: v for k, v in params.items() if k != "view"}
    rest.setdefault("labelSize", 40)
    if "show" in rest:  # Dec 2026: a show list means "only these" (yt net check defaults to upto: all + every label)
        rest.setdefault("upto", 0)
        labels_none = True
    cmd = [str(K / "bin" / "yt"), "net", "check", net, "--view", view if isinstance(view, str) else js(view), "--out", str(out)]
    if labels_none and "labels" not in rest:
        cmd += ["--labels", "none"]
    if rest:
        cmd += ["--params", js(rest)]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)
    return out.name


def find_photo(name):
    for d in (ROOT / "assets" / "img", ROOT / "thumb"):
        for ext in ("cut.png", "jpg", "jpeg", "png", "webp"):
            p = d / f"{name}.{ext}"
            if p.exists():
                return p
    raise SystemExit(f"photo {name} not in assets/img: add it under img: and run yt assets")


def shoot(page, work, n):
    (work / f"thumb-{n}.html").write_text(page)
    png = work / f"thumb-{n}.png"
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", "--window-size=1280,720",
                    f"--screenshot={png}", (work / f"thumb-{n}.html").as_uri()], check=True, capture_output=True)
    out = ROOT / "upload" / f"thumb-{n}.jpg"
    out.parent.mkdir(exist_ok=True)
    subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "92", str(png), "--out", str(out)], check=True, capture_output=True)
    return out


def fill(tpl, vals):
    page = (K / "assets" / "thumb" / tpl).read_text()
    for k, v in vals.items():
        page = page.replace("{{" + k + "}}", v)
    return page


def variant(t, n, work, net):
    page = _variant(t, n, work, net)
    if t.get("arrow", "➜") == "":  # no arrow: the yellow line aligns with the white one
        page = page.replace("</style>", ".t2{left:40px}</style>", 1)
    return page


def _variant(t, n, work, net):
    lay = t.get("layout", "photo")
    base = {"FONTS": str(K / "assets" / "fonts"), "KICKER": html.escape(t.get("kicker", "")), "BIG1": rich(t.get("big1", "")),
            "BIG2": rich(t.get("big2", "")), "SUB": rich(t.get("sub", "")), "ARROW": html.escape(t.get("arrow", "➜"))}
    years = t.get("years") or []
    base["YEARS"] = "".join((f'<i>→</i>' if i else "") + f'<span class="{"r" if i else ""}">{html.escape(str(y))}</span>' for i, y in enumerate(years[:2]))
    if lay == "compare":
        maps = t.get("maps") or [{}, {}]
        a = netmap_png(t.get("net", net), maps[0], work / f"t{n}-a.png", True)
        b = netmap_png(t.get("net", net), maps[1], work / f"t{n}-b.png", True)
        labs = t.get("labels") or [["", ""], ["", ""]]
        return fill("compare.html", {**base, "MAPA": a, "MAPB": b, "POSA": t.get("pos_a", "50% 50%"), "POSB": t.get("pos_b", "50% 50%"),
                                     "SIZEA": t.get("size_a", "auto 800px"), "SIZEB": t.get("size_b", "auto 800px"),
                                     "YA": html.escape(str(labs[0][0])), "LA": html.escape(str(labs[0][1])), "YB": html.escape(str(labs[1][0])), "LB": html.escape(str(labs[1][1]))})
    if lay == "map":
        photo = netmap_png(t.get("net", net), t.get("map") or {}, work / f"t{n}-map.png")
        return fill("network.html", {**base, "PHOTO": photo, "PHOTO_POS": t.get("map_pos", "50% 50%"), "PHOTO_SIZE": t.get("map_size", "auto 800px"), "MAP": "", "MAP_POS": ""})
    p = find_photo(t["photo"])
    shutil.copy(p, work / ("photo" + p.suffix))
    mapname = ""
    if t.get("net") or t.get("map_view"):
        mapname = netmap_png(t.get("net", net), {"view": t.get("map_view", "all")}, work / f"t{n}-bg.png", True)
    return fill("network.html", {**base, "PHOTO": "photo" + p.suffix, "PHOTO_POS": t.get("photo_pos", "50% 40%"), "PHOTO_SIZE": "cover",
                                 "MAP": mapname, "MAP_POS": t.get("bg_pos", "36% 62%")})


def main():
    meta = json.loads((ROOT / ".yt" / "meta.json").read_text())
    vs = meta.get("thumbs") or ([meta["thumb"]] if meta.get("thumb") else [])
    if not vs:
        raise SystemExit("add a thumbs: list (3 variants) to video.md front matter (see `yt thumb --help`)")
    only = [int(a) for a in sys.argv[1:] if a.isdigit()]
    net = meta.get("net") or next((q.stem for q in sorted((ROOT / "nets").glob("*.json")) if not q.stem.endswith("-check")), "mumbai")  # per-variant net: wins
    work = ROOT / "thumb"
    work.mkdir(exist_ok=True)
    outs = []
    for i, t in enumerate(vs, 1):
        if only and i not in only:
            continue
        out = shoot(variant(t, i, work, net), work, i)
        if i == 1:
            shutil.copy(out, ROOT / "upload" / "thumbnail.jpg")
        outs.append(out)
        print(out)
    ab = ["# A/B test (YouTube Studio > Test & Compare: title + thumbnail)", "",
          "Upload each pair together. Shorts can't be A/B tested.", ""]
    for i, t in enumerate(vs, 1):
        tt = t.get("title", "")
        ab += [f"{i}. **{tt}**  ({len(tt)} chars)", f"   thumbnail: upload/thumb-{i}.jpg", ""]
        if len(tt) > 100:
            print(f"WARNING variant {i}: title is {len(tt)} chars (YouTube max 100)")
    (ROOT / "upload" / "AB-TEST.md").write_text("\n".join(ab))
    print(ROOT / "upload" / "AB-TEST.md", "  <- LOOK at every thumb; photo credit is in assets/CREDITS.md / thumb/CREDITS.txt")


if __name__ == "__main__":
    if "--help" in sys.argv:
        print(__doc__)
    else:
        main()
