#!/usr/bin/env python3
"""yt thumb — render upload/thumbnail.jpg (1280x720) from the `thumb:` block in video.md front matter.

thumb:
  photo: train            # image name in assets/img (fetch it with img: + `yt assets`; prefer Public domain / CC0 Commons)
  photo_pos: "46% 40%"    # CSS background-position of the photo (move the subject into view)
  kicker: "Mumbai Local"  # yellow tag
  big1: "1 Train"         # white line
  big2: "450 km"          # huge yellow line (the number / payoff)
  arrow: "➜"              # "" for none
  sub: "Roz *62 lakh* log.|Yeh jaal bana kaise?"   # | = new line, *x* = yellow
  years: ["1853", "2024"] # optional chips
  net: mumbai             # optional dark map behind the text (needs the net); map_view: all | preset
Every word on a thumbnail must be true and sourced like the video (no "world's biggest" unless it is).
"""
import html, json, re, shutil, subprocess, sys
from pathlib import Path

K = Path(__file__).resolve().parent.parent
ROOT = Path.cwd()
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"


def rich(s):
    return re.sub(r"\*([^*]+)\*", r"<b>\1</b>", html.escape(str(s))).replace("|", "<br>")


def main():
    meta = json.loads((ROOT / ".yt" / "meta.json").read_text())
    t = meta.get("thumb")
    if not t:
        raise SystemExit("add a thumb: block to video.md front matter (see `yt thumb --help`)")
    work = ROOT / "thumb"
    work.mkdir(exist_ok=True)
    photo = None
    for ext in ("cut.png", "jpg", "jpeg", "png", "webp"):
        p = ROOT / "assets" / "img" / f"{t['photo']}.{ext}"
        if p.exists():
            photo = p
            break
    if not photo:
        raise SystemExit(f"photo {t.get('photo')} not in assets/img: add it under img: and run yt assets")
    shutil.copy(photo, work / ("photo" + photo.suffix))
    mapname = ""
    if t.get("net"):
        subprocess.run([str(K / "bin" / "yt"), "net", "check", t["net"], "--view", t.get("map_view", "all"), "--labels", "none", "--out", str(work / "map.png")], check=True, stdout=subprocess.DEVNULL)
        mapname = "map.png"
    years = t.get("years") or []
    yh = "".join((f'<i>→</i>' if i else "") + f'<span class="{"r" if i else ""}">{html.escape(str(y))}</span>' for i, y in enumerate(years[:2]))
    page = (K / "assets" / "thumb" / "network.html").read_text()
    for k, v in {"FONTS": str(K / "assets" / "fonts"), "PHOTO": "photo" + photo.suffix, "PHOTO_POS": t.get("photo_pos", "50% 40%"),
                 "MAP": mapname, "MAP_POS": t.get("map_pos", "36% 62%"), "KICKER": html.escape(t.get("kicker", "")), "BIG1": rich(t.get("big1", "")),
                 "ARROW": html.escape(t.get("arrow", "➜")), "BIG2": rich(t.get("big2", "")), "SUB": rich(t.get("sub", "")), "YEARS": yh}.items():
        page = page.replace("{{" + k + "}}", v)
    (work / "thumb.html").write_text(page)
    png = work / "thumbnail.png"
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", "--window-size=1280,720",
                    f"--screenshot={png}", (work / "thumb.html").as_uri()], check=True, capture_output=True)
    out = ROOT / "upload" / "thumbnail.jpg"
    out.parent.mkdir(exist_ok=True)
    subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "92", str(png), "--out", str(out)], check=True, capture_output=True)
    print(out, "  <- LOOK at it; photo credit is in assets/CREDITS.md")


if __name__ == "__main__":
    if "--help" in sys.argv:
        print(__doc__)
    else:
        main()
