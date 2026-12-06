---
name: yt-explainer
description: Make long-form 16:9 Hinglish YouTube videos end to end in flat 2D animation — business explainers / case studies (8-15 min), spooky ghost / horror stories (4-8 min) and "what if" hypothetical stories (4-8 min). Research or story, script, Sarvam voiceover, illustrated 2D sets with an acting cast, music, SFX, captions, upload pack. Use when the user wants a YouTube explainer, case study, business breakdown, horror / bhoot / ghost story, "kya hoga agar" / what-if video, or to continue / fix one in ~/yt-explainers/videos/.
---

# YT videos (explainer · horror · whatif)

One folder per video: `~/yt-explainers/videos/<slug>/`. The whole video is ONE text file, `video.md`
(narration paragraphs + one `@layout {...}` line per scene). The engine does everything else: voice, timing,
animation, SFX, music, captions, render. Your job per video is research/story, the script and the scenes.

Engine: `~/.claude/skills/yt-explainer` (K). CLI: `yt` (symlinked in ~/.local/bin → K/bin/yt; run it inside
the video folder, e.g. `cd ~/yt-explainers/videos/<slug> && yt plan`).

## Genres (front matter `genre:`)
| genre | length | look | music | script guide |
|---|---|---|---|---|
| `explainer` (default) | 8-15 min | Blush & Navy, Khand, day sets, some data | groove | `references/script-craft.md` |
| `horror` | 4-8 min | night sets, fog, flicker, serif titles (Crimson Pro), typewriter place/time stamps, no charts | dread drone + stingers | `references/story-craft.md` |
| `whatif` | 4-8 min | dusk/night sets, deep indigo + amber | ambient pads | `references/story-craft.md` |
| `docu` | 8-10 min | charcoal + deep red + yellow, night/dusk, `ruins`/`camp` sets, map-led (`@netmap` pins/arrows/zones) | lament (minor pads, sparse piano) | `references/script-craft.md` |

## Locked style (decided with the user; don't re-ask)
- Hinglish in **Roman script**. Explainers: Think School tone. Stories: campfire storyteller tone (story-craft.md).
- **Voice credits are the user's money (user, Dec 2026).** Voice each script ONCE. Never re-roll, re-voice or
  "try another take" without asking the user first. The engine enforces this: no automatic re-rolls, and
  `yt voice <ids>` refuses without `--yes`. Run `--yes` only after the user says yes to those exact line ids.
  Never change `pace`, `temperature`, `tts_temperature`, `rate`, `level_db`, the speaker or the model in brand.json
  unless the user asks: they change how every line sounds, and changing a value that is in the cache key re-voices
  (re-bills) every line of every video.
- **One voice, untouched (user, Dec 2026: "robotic", pitch jump on one line).** Every request goes out at the same low
  `tts_temperature` (0.3). Tempo levelling may stretch a take by at most ±8 % (`MAXSTRETCH`). No pitch shifting, no
  extra speed-up or slow-down effects on the voice. `yt voice` ends with a free PITCH CHECK. If it flags a line,
  tell the user which line and timestamp and ask before re-rolling.
- Voice for every genre: Sarvam `bulbul:v4-flash`, `aryaman_hi_ads`, pace 1.2 (`assets/brand.json`). Key from
  `SARVAM_API_KEY` (env / .env files) — never print it. The user rejected slow narrator voices.
- **Flat 2D only.** No 3D, no isometric (they looked bad and were removed). The default visual is an `@scene`:
  an illustrated set (street, city, highway, village, haveli, forest, corridor, room, station, office, store)
  with a code-drawn cast acting in it. No stick figures, no AI images, no host.
- **Few charts.** Charts/number cards ≤ 15 % of screen time in explainers, ≤ 10 % whatif, none in horror;
  never two in a row (`yt plan` enforces). Show things happening instead.
- **No bare text slides.** A plain blue card with 2 lines for 5 s breaks concentration (user, Nov 2026). Punch
  lines, questions and twists go on a live `@scene` as `title: "..."` with the cast reacting on the cue word
  (+ `labels` for the second line). `@statement` is a rare ≤ 5 s interrupt: max 1 per story video, 3 per
  explainer (`yt plan` warns). Highlighted words (`*x*`) must stay high-contrast (dark text on the bar).
- **No one-word highlight bars, no plain black title cards** (user, Dec 2026: "AI looking"). One text style;
  chapter/title cards ride on the next scene, blurred behind (`cardOverlay` genre flag, on in `docu`); titles on a
  frosted blur. Keep one steady voice pace: no silent cards, scene gaps ≈ line gaps (`lead`/`tail` flags).
  Tighten the script to hit the length; don't speed the voice up.
- **Number/counter SFX stay subtle (user, Dec 2026: "too loud").** The counting-tick (`counter`, gain 0.06, fading) and year-flip (`flip`, 0.14) sounds in `engine/audio.py` are background texture, never louder than that. Don't raise them.
- **Docu maps (user, Dec 2026, Dharavi):** political map look (ward borders, locality names, scale bar, legend), the subject area PAINTED solid from the first frame, real archival photos/maps (`@doc zoom/marks` dive) for history beats, real Commons photos instead of cartoon `@scene`s.
- **English videos:** front matter `lang: en` → English narration, Sarvam `nachiket_en_ads` (`voice_en` in
  brand.json), "Part N" chapter chips, English end screen; set `nudge:` for the subscribe line. ≈ 148 words/min.
- 1920x1080 30 fps. Deliver MP4 + SRT + upload pack.

## Workflow (two user checkpoints: script, 1-min preview)
1. **Brief.** Topic given? Ask only what's open: angle (explainer) / premise, setting and ending (stories),
   whether the user supplies the script, target length, the next video to tease. Don't re-ask the locked style.
2. **Research** (explainer, and whatif facts): WebSearch, every number gets a source in `research.md`.
   Horror: the story can be original or a retelling of a known folk legend (say "kehte hain…", never claim a
   made-up event is real news; no real private people's names).
3. **Script** → `yt new <slug>`, set `genre:`, write narration into `video.md`: front matter + chapters
   (`# Heading`) + paragraphs, **no `@layout` lines yet**. Follow the genre's script guide (≈ 165 words/min).
4. **Checkpoint 1 — script approval.** `yt plan` gives est. length. Show path, hook, chapter outline, length,
   (sources). Same message: name auditions `yt names` → user picks → `yt names pick A=1 B=3`.
5. **Scenes**: add one `@layout {...}` above each paragraph (`references/video-format.md` — read it every time).
   A new shot every 6-12 s (split long paragraphs). Mostly `@scene` with different sets / times / cam / cast
   beats; `@anatomy` for body/brain science; `@doc {clip}` for real CC footage; `@ride` for journeys; `@cash` for money; `@statement` for punch lines; a chart only when the number
   is the point. Time things to words with `at:` cues.
6. `yt plan` → fix every error/warning (unknown cue words print the scene's spoken words).
7. `yt assets` (only if photos/logos are used) → check `qa/assets.jpg`.
8. `yt voice` → voices every line (cached) and prints a PITCH CHECK. A bad take or a flagged line: tell the user
   (line, time, why) and re-roll only after they say yes: `yt voice 12 14 --yes`.
9. `yt qa` → **open every qa/sheet-*.jpg AND the full-size frames in qa/snaps for anything doubtful**:
   overlapping cast, characters standing in props, cut-off text, empty or too-dark frames, a scare that lands
   on the wrong word, wrong logo. Fix, rerun `yt qa <times>` on what you changed. Don't show the user until clean.
10. **Checkpoint 2:** `yt preview 0 60` → send `renders/preview.mp4`. Apply notes.
11. `yt render` → `renders/<slug>.mp4` + `upload/`.
12. **Thumbnails + titles for A/B (every long video, user Dec 2026):** add `thumbs:` (3 variants) to the front
    matter and run `yt thumb` → `upload/thumb-1..3.jpg` + `upload/AB-TEST.md`. Each variant is a different IDEA
    (e.g. real photo + payoff number · map + curiosity question · before/after map), with its own title that pays off
    the same promise as its thumbnail. All 3 words-true and sourced. Look at all 3. (`yt thumb --help`; Shorts can't be A/B tested.)
13. Hand over: video path, `upload/UPLOAD.md`, `description.txt`, `captions.srt`, `assets/CREDITS.md`.

## Network-growth videos (metro, rail, airport, freight corridor)
Use the **yt-network** sub-skill (`subskills/yt-network/SKILL.md`, linked as `~/.claude/skills/yt-network`): `@netmap` (alias `@railmap`) draws an
original dark map from `nets/<name>.json`; `yt net new|coords|check|list`, `yt spoken`, `yt thumb`.
Network videos also carry 3-5 real Commons photos inside the video (`@doc`, credited), not only on the thumbnail.

## Commands
| | |
|---|---|
| `yt new <slug>` | scaffold folder + template video.md |
| `yt plan` | validate; scenes, times, spoken words per scene, story/chart share |
| `yt build` | plan + index.html |
| `yt names` / `yt names pick A=1 B=word` | pronunciation auditions / save to lexicon |
| `yt spoken` | exact text the voice gets, per line: READ it all before `yt voice` |
| `yt voice [ids]` | voiceover (cached) / re-roll ids |
| `yt voice pitch` / `yt voice fix 3.1 7.0 --yes --tries 3` | per-sentence pitch check (free) / re-voice single sentences that came out in the lighter voice |
| `yt clips` | cut `clips:` footage (Commons CC video) into frame sheets for `@doc {clip}` |
| `yt net …` / `yt thumb` | network maps / thumbnail from `thumb:` (yt-network sub-skill) |
| `yt assets [--redo x] [--sheet]` | fetch `img:` images, cutouts, credits, contact sheet |
| `yt qa [t ...]` | labelled snapshot sheets → qa/ (full frames in qa/snaps) |
| `yt audio` | music + SFX + voice → .yt/mix.wav |
| `yt preview [a] [b]` | render a slice with final audio |
| `yt render` | full video + upload pack |
| `yt pack` | rebuild upload/ only |
| `yt thumb [n]` | 3 A/B thumbnails + titles from `thumbs:` → upload/thumb-N.jpg, AB-TEST.md |

## Token-saving rules
- Don't read engine source to make a video. `references/video-format.md` has every layout + example.
- Read only the reference you need: script → `script-craft.md` / `story-craft.md`; scenes → `video-format.md`;
  voice → `voice.md`; something broke → `troubleshooting.md`.
- `yt plan`/`yt qa` output is the feedback loop; fix video.md, never the generated index.html.
- Engine bug or a missing set/preset/prop? Fix it in K (shared by all videos), note it in troubleshooting.md.

## Hard rules
- Numbers in narration as digits are fine (`₹4,700 crore`, `62%`, `2019`) — the converter speaks them.
- Explainer facts: never invent a number, quote or headline. Market-data videos end with "education, not advice".
- Stories are fiction or folklore: frame them that way; no gore, no real victims, no real private people.
- Images: only `wiki:/commons:/openverse:/logo:` sources or the user's files; never AI images.
- Ask the user whenever a creative decision isn't covered here.
