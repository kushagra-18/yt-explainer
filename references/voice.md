# Voice + pronunciation

Settings (assets/brand.json `voice`): Sarvam `bulbul:v4-flash`, speaker `aryaman_hi_ads`, pace 1.2, hi-IN.
The user rejected slow/"documentary" voices — don't lower the pace or swap speakers without asking.
Key: `SARVAM_API_KEY` from env or `./.env`, `~/yt-explainers/.env`, `~/insta-reel/.env`, `~/stick-reel/.env`.
Never print, echo or copy the key.

## How a line becomes audio
`video.md` paragraph → split into sentences → `hinglish.to_tts` (Hindi → Devanagari, English + names → Latin,
numbers → Hindi words, lexicon substitutions) → Sarvam per sentence → silence/breath trim → joined with
pauses (. 0.24 s, ? 0.3 s) → tempo levelled by at most ±8 %, loudness levelled → whisper.cpp word timings → mapped back to the written words (for cues, pops, SRT).
Takes are cached by text + settings in `~/yt-explainers/.cache/vo/`: editing one line re-voices only that line;
the same sentence in another video is free.

## Pronunciation fixes, in order of preference
1. **Lexicon** (global, forever): `yt names` auditions every proper noun not yet in
   `K/assets/data/lexicon.json` in 3 spellings (as written · syllabified · Devanagari) inside a carrier sentence →
   `names/NAMES.md` + mp3s. User picks → `yt names pick Zepto=1 Kaivalya=3`. A custom spelling also works:
   `yt names pick "Nykaa=Nai-kaa"`.
2. **Per-video** override in front matter: `say: {Kaivalya: "Kai-val-ya", "F&O": "F and O"}`.
3. Rephrase the line (best for ambiguous Hindi words — check with `yt tts "line"`).
4. Re-roll a take that sounds off (prosody, glitch, PITCH CHECK flag): ONLY after the user says yes, since every
   take costs Sarvam credits: `yt voice 12 --yes` (line ids from `yt plan`). Without `--yes` the engine refuses.
Quick listen to anything: `yt say "Nykaa ki kahani"` → prints the wav path.

## Known behaviour
- Latin brand names are said right ("Zepto"); Devanagari brand spellings are not ("ज़ेप्टो" → "zay-pto").
- hi-IN reads raw digits one by one, so the converter spells every number (years: दो हज़ार इक्कीस;
  1.5 → डेढ़, 2.5 → ढाई, 3.5 → साढ़े तीन; ₹ → रुपये; % → percent; x → गुना; Cr/L/K/Bn scales).
- Unknown Roman Hindi words go through Sarvam transliteration (cached in `~/yt-explainers/.cache/translit.json`).
  A wrong one: add it to the `HI` dict in `engine/hinglish.py` (shared by all videos).
- Each sentence is checked by whisper: if the heard word count is off by > 20 %, it's re-rolled automatically
  (up to 3 takes, best kept — you'll see `re-roll:` lines). Words whisper misses get interpolated timings.

## Steady narration (user, Dec 2026: no speed-ups or volume jumps)
Every sentence is time-stretched (pitch kept, ffmpeg atempo, max ±18 %) to `voice.rate` syllables/s and levelled
to `voice.level_db` speech loudness (brand.json; aryaman at pace 1.2 ≈ 7.9 syl/s). Temperature 0.5 for steadier
delivery. Changing these re-voices everything (they're in the cache key).
## Check the Hindi before voicing
`yt spoken` prints exactly what Sarvam receives for every line. Read all of it: a wrong Devanagari word
(बाज for baj, बाघ for badh, टोपोन for topon) is a wrong word in the video. Fix → `HI` in hinglish.py (shared),
names → `yt names pick "Kalyan=कल्याण"`, words that flip to English next to English words → add a comma or rephrase.

## Per-genre pace
`genres.<g>.voice: {rate, pause}` in brand.json overrides the speech rate (syl/s) and sentence pause for that genre
(docu: rate 7.2, pause 0.3 — heavier, steady documentary read; user, Dec 2026). Part of the cache key.

## Credits + consistency (user, Dec 2026)
- One request per sentence, all at the same `tts_temperature` (0.3). No automatic re-rolls (`YT_TRIES` defaults
  to 1). A whisper word-count mismatch is only printed as a note: it is usually numbers, not a bad take.
- `yt voice` ends with a free, local PITCH CHECK (median F0 per line vs the video). A line more than 30 % off sounds
  like a different voice: tell the user (line + time) and ask before re-rolling.
- Never change voice settings in brand.json without the user: they change every line, and cache-key fields
  (pace, temperature, rate, level_db, speaker, model) re-voice everything (credits).

## Two voices in one video (user, Dec 2026, Neuralink: "sounds like 2 people")
Sarvam sometimes answers a sentence in a lighter, higher register (~130-200 Hz) instead of aryaman's deep one
(~90-115 Hz). Each sentence is its own request, so it flips INSIDE lines and the per-line PITCH CHECK misses it.
- `yt voice pitch` (free) lists sentences above 1.15x the video median (`yt voice` prints it too).
- `yt voice fix 1.0 5.1 17.0 --yes --tries 3 --hz 122` re-voices ONLY those sentences (line.sentence, 0-based), keeps a take
  when its median pitch <= --hz, else the closest of --tries takes, and splices it into the cached line (other sentences
  untouched; original saved as <key>.orig.wav). Ask the user first with the exact ids, char count and tries.
- Emphatic hook lines and short "Lekin ek catch hai."-style lines tend to stay high even after 3 takes.
