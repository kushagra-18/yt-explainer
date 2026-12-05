---
name: yt-network
description: Make Hinglish YouTube explainers about how an infrastructure NETWORK started and grew — suburban rail (Mumbai local), metro systems, airports (terminals, runways), freight corridors (DFC), expressways, ports, bus/BRT — told on an original, animated, dark map that draws each line/terminal in the year it opened, plus 2D scenes with trains, a real-photo thumbnail and fact-checked Hindi narration. Builds on the yt-explainer engine. Use whenever the user wants a video on the history / expansion / growth / timeline of a metro, railway, airport, terminal, corridor, highway or "how X network got built", even if they only name the network ("Delhi metro pe video banao", "Navi Mumbai airport", "DFC ka video").
---

# Network-growth videos (sub-skill of yt-explainer)

The proven format (Mumbai local, Dec 2026, user-approved): one real network, its story in 4-6 big phases,
and an **original dark map that grows line by line** with year badges, carried by short 2D scenes.
Engine, CLI and locked style are yt-explainer's: read `~/.claude/skills/yt-explainer/SKILL.md` first
(Hinglish Roman script, aryaman voice, flat 2D, few charts, `yt plan → yt voice → yt qa → yt preview → yt render`).
This file adds what is specific to network videos. References here:
- `references/net-schema.md` — the network JSON (stations, segments, blocks, base map, views, projections).
- `references/recipes.md` — scene recipes per story beat, per network type, with copy-paste @netmap lines.

## User decisions (don't re-ask)
- **100 % fact-driven.** Every year, length, count, date in narration, on a map pill or the thumbnail has a source
  in `research.md`. Disputed facts (e.g. the 1853 engine names) are left out or said with "kehte hain".
  Superlatives ("world's busiest") only if a source says exactly that — otherwise use a sourced number.
- **Concise.** Only the important phases; 5-8 min. Many small extensions → group them in one scene.
- **Map: 100 % original and dark.** Hand-traced coast/rivers from lat/lon key points (no map tiles, no OSM
  screenshots); `@netmap` is dark by default. Station positions are real (Wikipedia coordinates).
- **Narration must sound even**: same speed and loudness throughout (engine levels every sentence:
  `voice.rate`, `voice.level_db` in brand.json). Before `yt voice`, run `yt spoken` and read EVERY line's
  Devanagari for wrong words (बाज/बज, बाघ/बढ़, टोपोन/तोपों…). Wrong Hindi word → add to `HI` in
  `engine/hinglish.py`; wrong name → `yt names pick "Name=देवनागरी"`; English-context drift → rephrase/comma.
- **Highlighted title words**: dark text on a full yellow bar (engine default now).
- **Thumbnail**: real photo (Public domain / CC0 on Commons first; CC BY only with credit) + dark map + Khand
  text, via `yt thumb`. No AI images.
- **Real-world photos INSIDE the video, not only on the thumbnail (user, Dec 2026: "more engagement").** The DFC
  video had none and the user asked why. Every network video carries 3-5 real photos as full-screen `@doc` shots
  (natural grade, slow Ken Burns, on-screen `credit`), 4-7 s each, on beats where the real thing matters:
  the hook (show the actual train/terminal/corridor within the first 15 s), the first train / opening day
  (archival photo if one exists), the hero milestone (double-stack train, new terminal, bridge), and today/outro.
  Never two photos in a row; the map and the 2D scenes still carry the story.
  Sources: Wikimedia Commons first (Public domain, CC0, GODL-India, CC BY / BY-SA with credit). Fetch with `img:`
  (`commons:File:...`), check the licence `yt assets` prints, put the credit on screen (`credit:`) AND in the
  description (add it to `sources:`). No AI images, no stock with unclear rights, no portraits of officials as
  the subject. Collect candidates during research (step 2) and LOOK at `qa/assets.jpg`. If Commons has fewer than
  3 usable photos, say so at Checkpoint 1 instead of padding with weak ones.
- No end-screen tease unless the user gives the next video.

## Workflow
1. **Brief** (only what's open): which network, angle (why it grew the way it did), length, end date, tease.
2. **Research** → `research.md`: a dated table of every opening/extension/milestone you'll show
   (segment, from → to, date, source), plus 3-5 "why" drivers (geography, crisis, policy, money, demand)
   and 2-3 numbers for hook/stakes (ridership, length, stations, cost, cargo). Primary sources first
   (operator, PIB, CAG, annual reports), then Wikipedia + major news. Note conflicts and pick one.
   Also list 3-5 real photo candidates (Commons file, licence, author, which beat it serves) in research.md.
3. **Script** (yt-explainer/references/script-craft.md): hook with the most surprising number → "1 line se
   N km kaise?" open loop → 4-6 chapters = phases, each ending on the *reason* for the next phase → payoff
   "X ne line nahi banayi, line ne X banaya"-style insight. Checkpoint 1: show hook, chapters, length, sources.
4. **Build the net** (`references/net-schema.md`):
   `yt net new <name> --proj geo|xy|india` → list stations (null) → `yt net coords <name>` (Wikipedia) →
   trace base land/water rings → segments with years from research.md → `yt net check <name>` and LOOK:
   every station on land, lines in the right order, no label nonsense. Fix, re-check. Shared nets live in
   `K/assets/data/nets/` (reusable across videos); video-only nets in `<video>/nets/`.
5. **Scenes** (`references/recipes.md`): one @netmap per phase beat (draw the new segment on the year word),
   alternating with @scene (station set + `local`/`steam`/`freight` trains), @ride, @flow, ≤ 1 chart, and 3-5 real
   photos as `@doc {img, kb: "in", credit: "Author, licence, via Wikimedia Commons"}` on the hook / first train /
   hero milestone / today beats (see User decisions). New shot every 6-12 s.
6. `yt plan` (validates every seg/station/view name) → `yt spoken` (read all Hindi) → `yt voice` →
   read its PITCH CHECK (flagged line = sounds like another voice: tell the user, re-roll only on their yes,
   `yt voice <id> --yes`; never spend voice credits on your own) → `yt qa`
   (open the sheets; check map labels don't collide, notes don't cover labels, year badge right) →
   Checkpoint 2: `yt preview 0 15` → `yt render`.
7. **Thumbnail**: fetch a photo under `img:` (`commons:File:...` — check the licence printed by `yt assets`),
   fill `thumb:` in front matter, `yt thumb`, LOOK, iterate. Put any required credit in the description.
8. Hand over: video, upload/ (thumbnail, description with sources + photo credit, captions, chapters).

## Network types → map setup (details in recipes.md)
| type | proj | lines styles | extras |
|---|---|---|---|
| suburban rail / metro (city) | `geo` | rail / metro, one colour per line | coast + creeks rings, `grow` catchments, `train` marker |
| airport (terminals, runways) | `xy` metres | runway (width m), taxiway, metro/rail links | `blocks` = terminals with year, `train {kind: plane}` |
| freight corridor / expressway / national rail | `india` | freight / road / rail | `states: [...]` highlight, `train {kind: truck}` |
| port / industrial hub | `geo` or `xy` | road / rail / freight | `blocks` = berths, yards |

## Commands added for this format
`yt net new|coords|check|list` · `yt spoken` (exact TTS text per line) · `yt thumb` (upload/thumbnail.jpg).
