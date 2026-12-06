#!/usr/bin/env python3
"""Voiceover: Sarvam TTS per sentence + word timings, cached by content.

  voice.py                 voice every line of .yt/lines.json that has no take yet (writes .yt/voice.json)
  voice.py --redo 12 14    re-roll lines 12 and 14 (new take, even if cached)
  voice.py names           audition every proper noun not yet in the lexicon -> names/ (mp3 per spelling)
  voice.py pick Zepto=1 Blinkit=2    save the chosen spellings to the global lexicon
  voice.py say "text"      speak any text with the channel voice -> /tmp-ish wav path (quick checks)

.yt/lines.json is written by `yt build`: [{"id": n, "scene": i, "text": display text}, ...].
A take lives in ~/yt-explainers/.cache/vo/<hash>.wav + .json (hash of tts text + voice settings), so editing one
line only re-voices that line, and the same sentence in another video is free.
Word timings: whisper.cpp (multilingual small) on the take, aligned to the TTS words with a phonetic DP, then
mapped back to the display words (a number like "₹41,000 Cr" is one display word but several spoken words).
"""
import base64
import hashlib
import io
import json
import os
import re
import subprocess
import tempfile
import sys
import urllib.request
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).resolve().parent))
import hinglish as H  # noqa: E402

ROOT = Path.cwd()
BRAND = json.loads((H.K / "assets" / "brand.json").read_text())
V = dict(BRAND["voice"])
CACHE = H.CACHE / "vo"
SR = 44100
WHISPER_MODEL = Path.home() / ".cache" / "hyperframes" / "whisper" / "models" / "ggml-small.bin"
PAUSE = {".": 0.24, "?": 0.3, "!": 0.24, "।": 0.24}


def meta():
    p = ROOT / ".yt" / "meta.json"
    return json.loads(p.read_text()) if p.exists() else {}


_GV = BRAND.get("genres", {}).get(meta().get("genre", "explainer"), {}).get("voice", {})  # per-genre voice (docu: slower, heavier)
if _GV:
    V.update({k: v for k, v in _GV.items() if k in ("rate", "level_db", "pause")})
    if V.get("pause"):
        PAUSE = {k: round(v * V["pause"] / 0.24, 3) for k, v in PAUSE.items()}

if meta().get("lang") == "en":  # front matter `lang: en`: English narration via Sarvam en-IN
    V.update({k: v for k, v in BRAND.get("voice_en", {}).items() if not k.startswith("_")})
    V["speaker"] = meta().get("speaker") or V["speaker"]
    H.LANG = "en"
    V["rate"] = BRAND.get("voice_en", {}).get("rate")  # syllable rate is per language; unset = no tempo levelling
    if (WHISPER_MODEL.parent / "ggml-small.en.bin").exists():
        WHISPER_MODEL = WHISPER_MODEL.parent / "ggml-small.en.bin"


def tts(text, temperature=None):
    # One fixed, low temperature for EVERY request (user, Dec 2026: a take at a higher temperature came out as a
    # different, higher voice). `tts_temperature` is what Sarvam gets; `temperature` stays in the cache key only,
    # so takes already paid for are never voiced again because of this setting.
    body = json.dumps({"text": text, "language_code": V["language"], "speaker": V["speaker"], "model": V["model"], "pace": V["pace"],
                       "temperature": V.get("tts_temperature", V["temperature"]), "speech_sample_rate": SR}).encode()
    req = urllib.request.Request("https://api.sarvam.ai/text-to-speech", data=body, headers={"api-subscription-key": H._key(), "Content-Type": "application/json"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                data = json.loads(r.read())
            break
        except Exception as e:  # noqa: BLE001 — network hiccups: retry twice
            if attempt == 2:
                raise SystemExit(f"Sarvam TTS failed: {e}")
    x, sr = sf.read(io.BytesIO(base64.b64decode("".join(data["audios"]))))
    return (x if x.ndim == 1 else x.mean(axis=1)), sr


def trim(x, sr, floor_db=-40.0):
    """Cut edge silence and a lone breath at either edge (short noisy burst set apart by silence)."""
    n = int(0.01 * sr)
    fr = len(x) // n
    if fr < 3:
        return x
    rms = np.sqrt(np.mean(x[: fr * n].reshape(fr, n) ** 2, axis=1) + 1e-12)
    on = 20 * np.log10(rms / rms.max()) > floor_db
    runs, s0 = [], None
    for i, v in enumerate(on):
        if v and s0 is None:
            s0 = i
        if not v and s0 is not None:
            runs.append([s0, i]); s0 = None
    if s0 is not None:
        runs.append([s0, fr])
    runs = [r for r in runs if r[1] - r[0] >= 3]
    if not runs:
        return x

    def breath(r, gap):
        seg = x[r[0] * n:r[1] * n]
        sp = np.abs(np.fft.rfft(seg * np.hanning(len(seg)))) + 1e-9
        flat = np.exp(np.mean(np.log(sp))) / np.mean(sp)
        return (r[1] - r[0]) <= 30 and gap >= 10 and flat > 0.22

    while len(runs) > 1 and breath(runs[0], runs[1][0] - runs[0][1]):
        runs.pop(0)
    while len(runs) > 1 and runs[-1][1] - runs[-1][0] <= 18 and breath(runs[-1], runs[-1][0] - runs[-2][1]):
        runs.pop()
    a, b = max(0, runs[0][0] * n - int(0.02 * sr)), min(len(x), runs[-1][1] * n + int(0.08 * sr))
    y = x[a:b].copy()
    f = int(0.006 * sr)
    y[:f] *= np.linspace(0, 1, f)
    y[-f:] *= np.linspace(1, 0, f)
    return y


# ── steady narration (user, Dec 2026: no speed-ups or volume jumps between sentences) ──
def syllables_of(words):
    n = 0
    for w in words:
        if re.search(r"[\u0900-\u097F]", w):
            k = len(re.findall(r"[\u0905-\u0914]", w)) + sum(1 for c in re.findall(r"[\u0915-\u0939\u0958-\u095F]\u093C?(\u094D)?", w) if not c)
            n += max(1, k)
        else:
            n += max(1, len(re.findall(r"[aeiouy]+", w.lower())))
    return n


def active(y, sr, floor_db=-35.0):
    """(speech seconds, speech RMS dBFS) over 20 ms frames within floor_db of the loudest frame."""
    n = int(0.02 * sr); fr = len(y) // n
    if fr < 2:
        return len(y) / sr, -60.0
    rms = np.sqrt(np.mean(y[: fr * n].reshape(fr, n) ** 2, axis=1) + 1e-12)
    on = 20 * np.log10(rms / rms.max()) > floor_db
    return max(0.05, on.sum() * 0.02), float(20 * np.log10(np.sqrt(np.mean(rms[on] ** 2)) + 1e-12))


MAXSTRETCH = 0.08


def stretch(y, sr, factor):
    """Pitch-preserving tempo change (factor > 1 = faster) via ffmpeg atempo."""
    if abs(factor - 1) < 0.03:
        return y
    tmp = Path(tempfile.mkdtemp())
    a, b = tmp / "a.wav", tmp / "b.wav"
    sf.write(a, y, sr)
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(a), "-filter:a", f"atempo={factor:.4f}", "-ar", str(sr), str(b)], check=True)
    z, _ = sf.read(b)
    return z if z.ndim == 1 else z.mean(axis=1)


def steady(y, sr, words):
    """Same speed and loudness for every sentence: tempo to V['rate'] syl/s, speech level to V['level_db']."""
    rate = V.get("rate")
    if rate:
        dur, _ = active(y, sr)
        f = min(1 + MAXSTRETCH, max(1 - MAXSTRETCH, rate / (syllables_of(words) / dur)))  # +-8 % max (user, Dec 2026): more sounds robotic
        y = stretch(y, sr, f)
    lvl = V.get("level_db")
    if lvl is not None:
        _, db = active(y, sr)
        y = y * 10 ** ((lvl - db) / 20)
        pk = np.max(np.abs(y)) + 1e-9
        if pk > 0.95:  # soft limiter: keep the level, round off the peaks
            y = np.tanh(y / 0.95 * 1.2) / np.tanh(1.2) * 0.95
    return y


# ── Devanagari -> rough Latin, only to compare whisper's words with ours ──
_C = {"क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n", "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh",
      "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n", "प": "p", "फ": "f", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l",
      "व": "v", "श": "sh", "ष": "sh", "स": "s", "ह": "h", "ज़": "z", "फ़": "f", "ड़": "r", "ढ़": "rh", "क़": "k", "ख़": "kh", "ग़": "g"}
_V = {"अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऑ": "o", "ऋ": "ri"}
_M = {"ा": "aa", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ृ": "ri", "ं": "n", "ँ": "n", "ः": "h", "्": "", "़": ""}


def roman(w):
    w = w.lower()
    out = []
    for ch in w:
        if ch in _C:
            out.append(_C[ch])
        elif ch in _V:
            out.append(_V[ch])
        elif ch in _M:
            out.append(_M[ch])
        elif ch.isascii() and ch.isalnum():
            out.append(ch)
    s = "".join(out)
    s = re.sub(r"(.)\1+", r"\1", s)  # aa->a, ee->e: spelling noise
    return s.replace("w", "v").replace("ph", "f").replace("z", "j")


def lev(a, b):
    if not a or not b:
        return max(len(a), len(b))
    d = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        p, d[0] = d[0], i
        for j in range(1, len(b) + 1):
            p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] != b[j - 1]))
    return d[-1]


def align(ours, heard):
    """DP alignment of our TTS words to whisper's words. Returns for each of ours an index into heard or None."""
    A, B = [roman(w) for w in ours], [roman(w["text"]) for w in heard]
    n, m = len(A), len(B)
    INF = 1e9
    cost = np.full((n + 1, m + 1), INF)
    back = np.zeros((n + 1, m + 1), dtype=np.int8)
    cost[0, :] = np.arange(m + 1) * 0.7
    cost[:, 0] = np.arange(n + 1) * 0.7
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            sim = lev(A[i - 1], B[j - 1]) / max(len(A[i - 1]), len(B[j - 1]), 1)
            opts = (cost[i - 1, j - 1] + sim, cost[i - 1, j] + 0.7, cost[i, j - 1] + 0.7)
            k = int(np.argmin(opts))
            cost[i, j], back[i, j] = opts[k], k
    out = [None] * n
    i, j = n, m
    while i > 0 and j > 0:
        k = back[i, j]
        if k == 0:
            out[i - 1] = j - 1; i -= 1; j -= 1
        elif k == 1:
            i -= 1
        else:
            j -= 1
    return out


def whisper(wav):
    tmp = wav.with_suffix(".16k.wav")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-ar", "16000", "-ac", "1", str(tmp)], check=True)
    base = wav.with_suffix(".wh")
    subprocess.run(["whisper-cli", "-m", str(WHISPER_MODEL), "-l", "en" if H.LANG == "en" else "hi", "-f", str(tmp), "-ojf", "-of", str(base), "-ml", "1", "-sow", "-np"],
                   check=True, capture_output=True)
    d = json.loads(Path(str(base) + ".json").read_text())
    tmp.unlink(missing_ok=True); Path(str(base) + ".json").unlink(missing_ok=True)
    out = []
    for s in d["transcription"]:
        t = s["text"].strip()
        if t and re.search(r"\w", t):
            out.append({"text": t, "start": s["offsets"]["from"] / 1000, "end": s["offsets"]["to"] / 1000})
    return out


def weight(w):  # rough syllable weight for interpolation
    return max(1, len(re.findall(r"[aeiouyाीिुूेैोौॉ]|[अ-औ]", w.lower())) or len(w) / 3)


def timings(tts_words, heard, dur):
    """start/end for every tts word: aligned whisper times, unaligned words interpolated by syllable weight."""
    idx = align(tts_words, heard)
    st = [heard[k]["start"] if k is not None else None for k in idx]
    en = [heard[k]["end"] if k is not None else None for k in idx]
    n = len(tts_words)
    i = 0
    while i < n:
        if st[i] is not None:
            i += 1; continue
        j = i
        while j < n and st[j] is None:
            j += 1
        t0 = en[i - 1] if i > 0 and en[i - 1] is not None else 0.0
        t1 = st[j] if j < n else dur
        ws = [weight(w) for w in tts_words[i:j]]
        tot = sum(ws); acc = t0
        for k, wv in zip(range(i, j), ws):
            st[k] = acc; acc += (t1 - t0) * wv / tot; en[k] = acc
        i = j
    for k in range(1, n):  # monotonic
        st[k] = max(st[k], st[k - 1] + 0.02)
        en[k] = max(en[k], st[k] + 0.05)
    return [round(min(s, dur), 3) for s in st], [round(min(e, dur), 3) for e in en]


TRIES = max(1, int(os.environ.get("YT_TRIES", "1")))  # automatic takes per sentence; >1 only when the user asks
NOTES = []


def take(text, lex, force=False):
    """Voice one line (display text). Returns cache key; files: CACHE/<key>.wav and .json."""
    toks = H.tokens(text, lex)
    sents, cur = [], []
    for t in toks:  # one TTS request per sentence: steadier prosody, cheap re-rolls
        cur.append(t)
        if t["post"] and t["post"][-1] in ".?!":
            sents.append(cur); cur = []
    if cur:
        sents.append(cur)
    spoken = " ".join(w for t in toks for w in t["tts"])
    key = hashlib.sha1(json.dumps([spoken, V["speaker"], V["model"], V["pace"], 3, V.get("temperature"), V.get("rate"), V.get("level_db")] + ([V["language"]] if V["language"] != "hi-IN" else []) + ([V["pause"]] if V.get("pause") else [])).encode()).hexdigest()[:16]
    CACHE.mkdir(parents=True, exist_ok=True)
    wav, js = CACHE / f"{key}.wav", CACHE / f"{key}.json"
    if wav.exists() and js.exists() and not force:
        return key
    parts, words, t0 = [], [], 0.0
    for si, sent in enumerate(sents):
        tw = [w for t in sent for w in t["tts"]]
        best = None
        for attempt in range(TRIES):  # TRIES = 1: no automatic re-rolls (each costs Sarvam credits; user, Dec 2026)
            x, sr = tts(" ".join(tw))
            y = steady(trim(x, sr), sr, tw)
            tmp = CACHE / f"{key}.s{si}.wav"
            sf.write(tmp, y, SR)
            heard = whisper(tmp)
            tmp.unlink(missing_ok=True)
            miss = abs(len(heard) - len(tw)) / max(len(tw), 1)
            if best is None or miss < best[0]:
                best = (miss, y, heard)
            if miss <= 0.2 or abs(len(heard) - len(tw)) <= 2:
                break
            if attempt + 1 < TRIES:
                print(f"   re-roll: whisper heard {len(heard)} words, expected {len(tw)}", flush=True)
            else:
                NOTES.append(f"whisper heard {len(heard)} of {len(tw)} words in: {' '.join(tw)[:60]}  (usually numbers; listen before re-rolling)")
        _, y, heard = best
        st, en = timings(tw, heard, len(y) / SR)
        k = 0
        for t in sent:
            n = len(t["tts"])
            if n:
                words.append({"w": t["w"], "start": round(t0 + st[k], 3), "end": round(t0 + en[k + n - 1], 3)})
            else:
                words.append({"w": t["w"], "start": round(t0 + (st[k] if k < len(st) else len(y) / SR), 3), "end": round(t0 + (st[k] if k < len(st) else len(y) / SR), 3)})
            k += n
        parts.append(y)
        t0 += len(y) / SR
        if si + 1 < len(sents):
            gap = PAUSE.get(sent[-1]["post"][-1:], 0.24)
            parts.append(np.zeros(int(gap * SR)))
            t0 += gap
    y = np.concatenate(parts)
    if V.get("level_db") is None:
        y = y / (np.max(np.abs(y)) + 1e-9) * 0.89
    sf.write(wav, y, SR)
    js.write_text(json.dumps({"text": text, "tts": spoken, "dur": round(len(y) / SR, 3), "words": words}, ensure_ascii=False))
    return key


def sentences(text, lex):
    toks = H.tokens(text, lex)
    sents, cur = [], []
    for t in toks:
        cur.append(t)
        if t["post"] and t["post"][-1] in ".?!":
            sents.append(cur); cur = []
    if cur:
        sents.append(cur)
    return sents


def split_take(key, n):
    """Cut a cached line take back into its n sentence parts (take() joins them with pure-zero pauses)."""
    y, sr = sf.read(CACHE / f"{key}.wav")
    y = y if y.ndim == 1 else y.mean(axis=1)
    z = np.concatenate([[0], (y == 0).astype(np.int8), [0]])
    d = np.diff(z)
    runs = [(a, b) for a, b in zip(np.where(d == 1)[0], np.where(d == -1)[0]) if b - a >= int(0.15 * sr)]
    if len(runs) > n - 1:  # digital silence inside a sentence: keep the runs that match a pause length
        gaps = sorted(set(int(g * SR) for g in PAUSE.values()))
        runs = [(a, b) for a, b in runs if min(abs((b - a) - g) for g in gaps) <= int(0.02 * sr)]
    if len(runs) != n - 1:
        return None, None
    parts, gaps, a = [], [], 0
    for r0, r1 in runs:
        parts.append(y[a:r0]); gaps.append(r1 - r0); a = r1
    parts.append(y[a:])
    return parts, gaps


def sentence_f0(key, n):
    parts, _ = split_take(key, n)
    if parts is None:
        return None
    out = []
    for p in parts:
        tmp = CACHE / f"_f0_{os.getpid()}.wav"
        sf.write(tmp, p, SR); out.append(f0_median(tmp)); tmp.unlink()
    return out


def fix(specs, tries, hz_max):
    """Re-voice single sentences ("12.1" = line 12, 2nd sentence) and splice them into the cached line take.
    The other sentences keep their audio. A new take is kept only when its median pitch is <= hz_max (the
    video's main voice); otherwise up to `tries` takes and the one closest to the video median is used."""
    lines = {str(L["id"]): L for L in json.loads((ROOT / ".yt" / "lines.json").read_text())}
    index = json.loads((ROOT / ".yt" / "voice.json").read_text())
    lex = meta().get("say") or {}
    want = {}
    for s in specs:
        lid, _, si = s.partition(".")
        want.setdefault(lid, set()).add(int(si or 0))
    allf = [f for lid, k in index.items() for f in (sentence_f0(k, len(sentences(lines[lid]["text"], lex))) or []) if f]
    ref = float(np.median([f for f in allf if f <= hz_max])) if allf else hz_max * 0.85
    print(f"target: median pitch <= {hz_max:.0f} Hz (main voice ~{ref:.0f} Hz), up to {tries} take(s) per sentence")
    spent = 0
    for lid in sorted(want, key=int):
        key = index[lid]
        sents = sentences(lines[lid]["text"], lex)
        parts, gaps = split_take(key, len(sents))
        if parts is None:
            print(f"line {lid}: could not find the sentence breaks in the take; skipped"); continue
        old = json.loads((CACHE / f"{key}.json").read_text())
        # old word timings per sentence, relative to the sentence start
        starts = np.cumsum([0] + [len(p) + g for p, g in zip(parts, gaps + [0])])[:-1] / SR
        wi, per = 0, []
        for k, sent in enumerate(sents):
            ws = old["words"][wi:wi + len(sent)]; wi += len(sent)
            per.append([dict(w, start=round(w["start"] - starts[k], 3), end=round(w["end"] - starts[k], 3)) for w in ws])
        for si in sorted(want[lid]):
            if si >= len(sents):
                print(f"line {lid}: no sentence {si}"); continue
            tw = [w for t in sents[si] for w in t["tts"]]
            best = None
            for attempt in range(tries):
                x, sr = tts(" ".join(tw)); spent += len(" ".join(tw))
                y = steady(trim(x, sr), sr, tw)
                tmp = CACHE / f"_fix_{os.getpid()}.wav"
                sf.write(tmp, y, SR); f = f0_median(tmp)
                heard = whisper(tmp); tmp.unlink(missing_ok=True)
                print(f"   {lid}.{si} take {attempt + 1}: {f:.0f} Hz  {' '.join(tw)[:50]}", flush=True)
                if best is None or abs(f - ref) < abs(best[0] - ref):
                    best = (f, y, heard)
                if f and f <= hz_max:
                    break
            f, y, heard = best
            st, en = timings(tw, heard, len(y) / SR)
            ws, k = [], 0
            for t in sents[si]:
                n = len(t["tts"])
                a = st[k] if k < len(st) else len(y) / SR
                ws.append({"w": t["w"], "start": round(a, 3), "end": round(en[k + n - 1] if n else a, 3)}); k += n
            parts[si], per[si] = y, ws
            print(f"line {lid}.{si}: kept {f:.0f} Hz" + ("" if f <= hz_max else "  (still high: tell the user)"))
        # re-join with the original pauses
        out, words, t0 = [], [], 0.0
        for k, p in enumerate(parts):
            out.append(p)
            words += [dict(w, start=round(w["start"] + t0, 3), end=round(w["end"] + t0, 3)) for w in per[k]]
            t0 += len(p) / SR
            if k < len(gaps):
                out.append(np.zeros(gaps[k])); t0 += gaps[k] / SR
        yy = np.concatenate(out)
        bak = CACHE / f"{key}.orig.wav"
        if not bak.exists():
            (CACHE / f"{key}.wav").rename(bak); (CACHE / f"{key}.json").rename(CACHE / f"{key}.orig.json")
        sf.write(CACHE / f"{key}.wav", yy, SR)
        (CACHE / f"{key}.json").write_text(json.dumps(dict(old, dur=round(len(yy) / SR, 3), words=words), ensure_ascii=False))
        print(f"line {lid}: {old['dur']:.1f}s -> {len(yy) / SR:.1f}s")
    print(f"sent {spent} characters to Sarvam")


def sentence_report(index, lines, lex, hz_max=None):
    """Per-sentence pitch: a line can mix two registers (one TTS request per sentence)."""
    rows = []
    for lid, k in index.items():
        if lid not in lines:
            continue
        fs = sentence_f0(k, len(sentences(lines[lid]["text"], lex))) or []
        rows += [(lid, i, f) for i, f in enumerate(fs) if f]
    if len(rows) < 5:
        return
    med = float(np.median([f for _, _, f in rows]))
    hz_max = hz_max or med * 1.15
    bad = [f"{lid}.{i}" for lid, i, f in rows if f > hz_max]
    if bad:
        print(f"   SENTENCE PITCH: {len(bad)} sentence(s) above {hz_max:.0f} Hz (video median {med:.0f}) may sound like a second voice: {' '.join(bad)}")
        print(f"   Ask the user before re-voicing (credits): yt voice fix {' '.join(bad)} --yes")


def run(redo):
    lines = json.loads((ROOT / ".yt" / "lines.json").read_text())
    lex = meta().get("say") or {}
    vp = ROOT / ".yt" / "voice.json"
    index = json.loads(vp.read_text()) if vp.exists() else {}
    for L in lines:
        lid = str(L["id"])
        force = L["id"] in redo
        key = take(L["text"], lex, force=force)
        new = index.get(lid) != key or force
        index[lid] = key
        if new:
            d = json.loads((CACHE / f"{key}.json").read_text())
            print(f"line {lid:>3} {d['dur']:5.1f}s  {L['text'][:70]}", flush=True)
        vp.write_text(json.dumps(index, indent=0))
    print(f"voiced {len(lines)} lines -> .yt/voice.json")
    for n in NOTES:
        print("   note: " + n)
    pitch_report(index)
    sentence_report(index, {str(L["id"]): L for L in lines}, lex)


def f0_median(path):
    y, sr = sf.read(path)
    y = y if y.ndim == 1 else y.mean(axis=1)
    if sr != 16000:
        y = np.interp(np.arange(0, len(y), sr / 16000), np.arange(len(y)), y); sr = 16000
    out = []
    for i in range(0, len(y) - 640, 320):
        fr = y[i:i + 640]
        if np.sqrt(np.mean(fr ** 2)) < 0.02:
            continue
        fr = fr - fr.mean(); ac = np.correlate(fr, fr, "full")[639:]
        lo, hi = sr // 300, sr // 65; k = lo + int(np.argmax(ac[lo:hi]))
        if ac[k] > 0.4 * ac[0]:
            out.append(sr / k)
    return float(np.median(out)) if out else 0.0


def pitch_report(index):
    """Flag lines whose median pitch is far from the video's (sounds like a different voice). Report only:
    re-rolling costs credits, so the user decides (`yt voice <ids> --yes`)."""
    f = {lid: f0_median(CACHE / f"{k}.wav") for lid, k in index.items() if (CACHE / f"{k}.wav").exists()}
    vals = [v for v in f.values() if v]
    if len(vals) < 3:
        return
    med = float(np.median(vals))
    bad = {lid: v for lid, v in f.items() if v and abs(v - med) / med > 0.30}
    if bad:
        print(f"   PITCH CHECK: video median {med:.0f} Hz; these lines sound like a different voice: " +
              ", ".join(f"line {lid} ({v:.0f} Hz)" for lid, v in sorted(bad.items(), key=lambda x: int(x[0]))))
        print("   Ask the user before re-rolling (costs credits): yt voice " + " ".join(sorted(bad, key=int)) + " --yes")
    else:
        print(f"   pitch check: all lines within 30% of {med:.0f} Hz")


# ── proper-noun auditions ──
def candidates():
    """Names in the script that the lexicon has not settled yet."""
    lines = json.loads((ROOT / ".yt" / "lines.json").read_text())
    lex = H.lexicon(meta().get("say") or {})
    eng = H.english()
    seen = {}
    for L in lines:
        toks = H.tokens(L["text"], online=False)
        for k, t in enumerate(toks):
            c = re.sub(r"['’]s$", "", t["core"])
            mid = k > 0 and not re.search(r"[.?!]$", toks[k - 1]["post"] or "")  # capitalised mid-sentence = a name, even "Kite"
            if t["lang"] == "en" and c[:1].isupper() and (c.lower() not in eng or mid) and c.lower() not in lex and not c.isupper():
                seen.setdefault(c, L["text"])
            elif t["lang"] == "en" and c.isupper() and 2 <= len(c) <= 6 and c.lower() not in lex and not re.search(r"\d", c):
                seen.setdefault(c, L["text"])
    return seen


def syllables(w):
    parts = re.findall(r"[^aeiouy]*[aeiouy]+(?:[^aeiouy](?=[^aeiouy]))?", w.lower())
    s = "-".join(parts) if parts else w
    rest = w.lower()[len(s.replace("-", "")):]
    return (s + rest).capitalize()


_opts = {}


def options(name):
    """3 spellings to audition: as written, syllabified / spelled out, Devanagari (dropped when transliteration
    translated instead: Kite -> पतंग). English-looking magic-e names also get a respelling (Kite -> Kait)."""
    if name in _opts:
        return _opts[name]
    o = [name, " ".join(name) if name.isupper() else syllables(name)]
    deva = H.translit([name])[0]
    if lev(roman(deva), name.lower()) / max(len(name), 1) <= 0.6:
        o.append(deva)
    resp = re.sub(r"([^aeiou])i([^aeiou])e$", r"\1ai\2", name)
    if resp != name:
        o.append(resp)
    _opts[name] = list(dict.fromkeys(o))
    return _opts[name]


def names():
    c = candidates()
    if not c:
        print("every name in the script is already in the lexicon"); return
    out = ROOT / "names"
    out.mkdir(exist_ok=True)
    md = ["# Name check", "", "Listen, then tell Claude the number per name (e.g. `Zepto 1, Kaivalya 3`). Saved forever in the lexicon.", ""]
    for name in c:
        opts = options(name)
        opts = list(dict.fromkeys(opts))
        md.append(f"- **{name}**: " + " · ".join(f"{i}=`{o}`" for i, o in enumerate(opts, 1)))
        for i, o in enumerate(opts, 1):
            x, sr = tts(f"आज की कहानी {o} की है, और {o} ने सबको चौंका दिया।")
            y = trim(x, sr)
            f = out / f"{name}-{i}.wav"
            sf.write(f, y, SR)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(f), "-b:a", "128k", str(f.with_suffix(".mp3"))], check=True)
            f.unlink()
        print(f"{name}: " + "  ".join(f"{i}={o}" for i, o in enumerate(opts, 1)), flush=True)
    (out / "NAMES.md").write_text("\n".join(md) + "\n")
    (out / "options.json").write_text(json.dumps({n: options(n) for n in c}, ensure_ascii=False))
    print(f"\nauditions: {out}  (open it, listen, then: yt names pick Name=N ...)")


def pick(args):
    f = ROOT / "names" / "options.json"
    opts = json.loads(f.read_text()) if f.exists() else {}
    p = H.DATA / "lexicon.json"
    lex = json.loads(p.read_text())
    for a in args:
        name, _, val = a.partition("=")
        if val.isdigit():
            if name not in opts:
                raise SystemExit(f"no audition for {name}: run yt names first, or give a spelling: {name}=Spelling")
            o = list(dict.fromkeys(opts[name]))
            val = o[int(val) - 1]
        lex[name] = val
        print(f"lexicon: {name} -> {val}")
    p.write_text(json.dumps(lex, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[:1] == ["names"]:
        pick(a[2:]) if a[1:2] == ["pick"] else names()
    elif a[:1] == ["pick"]:
        pick(a[1:])
    elif a[:1] == ["spoken"]:  # what Sarvam will receive for every line: read it all before voicing
        lex = meta().get("say") or {}
        for L in json.loads((ROOT / ".yt" / "lines.json").read_text()):
            toks = H.tokens(L["text"], lex)
            print(f"{L['id']:>3} | " + " ".join(w for t in toks for w in t["tts"]))
    elif a[:1] == ["fix"]:  # yt voice fix 3.0 12.1 --yes [--tries 3] [--hz 122]: re-voice single sentences
        specs = [x for i, x in enumerate(a[1:], 1) if re.fullmatch(r"\d+(\.\d+)?", x) and a[i - 1] not in ("--tries", "--hz")]
        if "--yes" not in a and os.environ.get("YT_YES") != "1":
            raise SystemExit(f"Re-voicing {len(specs)} sentence(s) spends Sarvam credits. Ask the user first, then run: yt voice fix {' '.join(specs)} --yes")
        opt = lambda k, d: float(a[a.index(k) + 1]) if k in a else d  # noqa: E731
        fix(specs, int(opt("--tries", 1)), opt("--hz", 122))
    elif a[:1] == ["pitch"]:  # free: per-sentence pitch of every line
        lines = {str(L["id"]): L for L in json.loads((ROOT / ".yt" / "lines.json").read_text())}
        sentence_report(json.loads((ROOT / ".yt" / "voice.json").read_text()), lines, meta().get("say") or {})
    elif a[:1] == ["say"]:
        k = take(" ".join(a[1:]), meta().get("say") or {}, force=True)
        print(CACHE / f"{k}.wav")
    else:
        redo = {int(x) for x in a if x.isdigit()}
        if redo and "--yes" not in a and os.environ.get("YT_YES") != "1":
            raise SystemExit(f"Re-rolling {len(redo)} line(s) spends Sarvam credits. Ask the user first, then run: yt voice {' '.join(map(str, sorted(redo)))} --yes")
        run(redo)
