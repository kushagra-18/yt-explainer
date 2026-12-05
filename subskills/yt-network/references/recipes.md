# Scene recipes for network videos

All `@netmap` params: `K/engine/layouts/catalog.json` (netmap) and yt-explainer `references/video-format.md`.
`@railmap` is an alias. Cue words (`at:`) must be words spoken in that scene (`yt plan` lists them).

## Story beats → scenes (Mumbai local, approved Dec 2026)
| beat | scene |
|---|---|
| Hook number (ridership) | `@scene set station` + `vehicles [{kind: local}]` + crowd cast + `count` + an `ac` label comparison |
| "It began with one line" | `@netmap view [tight, wider] draw [{seg first, at: "train"}] train {steam: true} notes [{text: "34 km"}]` |
| "How did it become N km?" | `@netmap view [city, "full"] upto: final year` (the whole network appears at once) + `areas` "North?" |
| Opening day | `@scene station sign: "<old name>"` + `vehicles [{kind: steam}]` + `stamp {place, time}` |
| Day-one facts | same set, train passing + `labels` (coaches, passengers…) on the words + `title` |
| Each extension | `@netmap upto: <prev year> draw [{seg, at: "<year word>"}]` → year pill + ticker flip + labels |
| Geography / why | `@netmap view island areas [...]` (land names, "Samundar" ×3) or `notes` |
| Crisis that pushed growth | `@scene` (street/village) with worried cast + `stamp` year, then `@netmap grow [{st, at}]` catchments |
| Technology change (electric, AC, metro) | `@netmap glow [{seg, at}]` (yellow pulse) + `notes {text: "1500 V DC", ac: true}` |
| Closure | `@netmap cut [{seg, at}] years [{y, at}]` |
| Population/ridership trend | one `@bars` (the only chart) |
| New city / new zone | `@netmap areas [{text: "Navi Mumbai"}] notes [{text: "CIDCO, 1970"}]` then `@ride` (the old way: bus) |
| Bridge / big link opens | `@netmap draw [{seg}] train {segs: [prev, new]} notes [{text: "Creek par pul"}]` |
| Rapid phase | `@netmap view [a, b] viewAt [...] draw [3 segs on 3 year words]` |
| Today | `@netmap view [core, full] upto: final count {value: "450 km", label: "150 stations"}` |
| Cost of growth | `@scene station` crowd + `labels` capacity vs actual + `count {bad: true}` |
| Insight | `@netmap upto: final grow [all big stations on the punch word] areas [{text: "<insight line>"}]` |
| Outro | `@scene station time: dusk` + passing `local` + `title` |
| Real thing (hook, first train, hero milestone, today) | `@doc {img: "train", kb: "in", title: "...", credit: "DFCCIL, GODL-India, via Wikimedia Commons"}` (3-5 per video, never two in a row; Dec 2026) |

## Per network type
**Metro (inland city).** `proj: geo`, `base.bg: "land"`, rivers as `rivers` strokes (Yamuna ~8-10 units),
`water` rings for lakes, ridge/forest in `parks`. One colour per official line colour. Phases = DPR phases
(Phase 1/2/3/4); a scene per phase with 2-4 `draw`s. Use `train {}` on the first line; `grow` around interchanges.

**Airport.** `proj: xy` metres from the airport reference point. `base.smooth: false`, `base.areas` for the
airport boundary/aprons. Lines: `rwy` (style runway, width 45-60), `twy` (taxiway), metro/rail link (metro).
Terminals as `blocks` with years; `draw: [{block: "T2", at: "2008"}]` pops the building with a year pill.
`train {segs: ["rwy1"], kind: "plane", ease: "lin", dur: 3}` = take-off roll. Views: `all`, `{x, y, span}`.
Story: first strip → first terminal → runway 2 → new terminals → capacity numbers (passengers/yr, sourced).

**Freight corridor / expressway (national).** `proj: india`, stations = junctions/cities (lat/lon),
style `freight` (thick, double-rail look) or `road`. `states: [...]` to light up states the corridor crosses.
`train {kind: "truck"}` for roads, `{kind: "train"}` for DFC. Views as `[lat, lon, span]` with span 4-15°.
Story: congestion problem → plan/approval → sections opening by year → cargo/time savings (sourced).

## Thumbnails: 3 title + thumbnail pairs for YouTube Test & Compare (`yt thumb`)
Mumbai local set (approved Dec 2026): 1) photo "1 Train → 450 km" + "...kaise bana?" 2) map "Hamesha North ↑" +
"...hamesha north kyun badhi?" 3) compare 1853 | 2024 "171 saal ka safar" + "171 saal, 450 km: ...kaise phaila".
Full `thumbs:` block: ~/yt-explainers/videos/mumbai-local/video.md. Compare panels: keep the subject between the
headline (top ~240 px) and the label row (bottom ~100 px): widen span until it fits.

### Single photo variant (layout: photo)
```yaml
img:
  train: commons:File:Mumbai suburban railway emu 3.JPG     # Public domain; yt assets prints the licence
thumb: {photo: train, photo_pos: "46% 40%", kicker: "Mumbai Local", big1: "1 Train", big2: "450 km", sub: "Roz *62 lakh* log.|Yeh jaal bana kaise?", years: ["1853", "2024"], net: mumbai, map_view: core}
```
Pattern that works: kicker tag · white setup line · huge yellow payoff number · one short question ·
year chips. Photo on the right half (front of the vehicle), dark map fading in on the left. LOOK and adjust
`photo_pos` until the subject is fully visible and nothing overlaps the text.

## QA checklist for map scenes
- Labels: no two labels collide; notes don't cover a label or the moving marker's end point.
- The year ticker shows the year being narrated; pills appear at the right terminal.
- Camera ends with everything narrated in frame (no label cut at the top/bottom edge).
- Dark map only; no light map scenes mixed in.

## v2: split screen (`@split`) — map stays on screen while the story plays (trial, Dec 2026)
Use for "why it grew" beats (crisis, migration, policy, money). Keep full-screen @netmap for line openings
(the hero moment) and full-screen @scene for the hook, emotional peaks and the outro.
```
@split {storyTag: "1896-1898", focus: [{side: "story", at: 0}, {side: "map", at: "north"}], map: {view: ["island", "west"], viewAt: ["north", "march"], upto: 1873, yearText: "1898", count: {value: "45,000", label: "log, March 1898", at: "march"}}, story: {set: "village", cast: [{id: "a", preset: "employee", x: 620, prop: "box"}], do: [{who: "a", at: "nikle", move: 1300}]}}
```
- Story panel shows scene x 528-1392 only: put cast and labels there; no title/count on the story side.
- One side lit at a time (the other dims). Auto: map lit while it draws/grows/notes. Prefer explicit `focus`.
- Map side: legend/compass off by default; year badge and counter sit inside the map panel.

## Reel / Short (`format: short`, Dec 2026)
60-70 s, ~9 @netmap scenes, one line per milestone ("1854 mein Kalyan."), one reason per beat (geography, plague,
new city). Open on the full network + ridership count, cut to the empty map on "sirf ek line", end on the full
network again (loop). Views as `{lat, lon, span}`; span ≈ visible width too. See yt-explainer video-format.md.

## Freight corridor reference (DFC, Dec 2026): ~/yt-explainers/videos/dfc-corridor
- Net `nets/dfc.json` (proj india): context lines (Golden Quadrilateral) as style `main`, `year: 2100, quiet: true` so they
  stay hidden until a scene lists them in `show: [...]`.
- india proj views: the official outline is LCC, so the north is squeezed toward the top edge. Put the view centre ~0.5-1°
  north of the subject's middle and add ~15 % span, or Ludhiana/Delhi labels sit under the top chrome.
- Set `legend: false` on every @netmap that has `src:` (the legend box and the source tag both sit bottom-left).
- `arrows` from/to are objects: `{from: {st: "Dadri"}, to: {st: "JNPT"}}` (a bare string draws nothing). Endpoints of
  segments not yet shown: use `pins` for their names (labels only show for visible stations).
- Map `train` markers: start them shortly after the draw cue (`at: "<draw cue>+1"`), never on the scene's last word.
- Scene vehicle `freight` (engine, Dec 2026): `{kind: "freight", stack: 2, cars: 5, x: -700, to: 6400, at: [0.2, "<word>"], ease: "lin"}`
  = double-stack container train; `load: "coal"` = coal wagons; standing train: no `to`. Use `ease: "lin"` for a
  pass-by that lasts the whole scene (the default train ease "out" clears the frame in ~1 s).
- Front matter `end_title: "Agla video *yahan* hai"` replaces the explainer's "Agla case study" end-screen headline.
- Hindi traps fixed in HI: patri/patriyon (→ देशभक्तों!), juta (→ जूट), deri (→ डेरी), koyla, dino, usi, lag.
