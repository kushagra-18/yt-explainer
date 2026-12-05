# Network JSON (`nets/<name>.json` or `K/assets/data/nets/<name>.json`)

Reference implementation: `K/assets/data/nets/mumbai.json` (87 stations, 5 lines, 21 segments, traced coast).
`K` = `~/.claude/skills/yt-explainer`. Renderer: `K/engine/layouts/e-netmap.js`. Validation: `yt plan`.

```jsonc
{
  "name": "Delhi Metro",
  "proj": "geo",              // geo: [lat, lon] | xy: [x, y] metres (y = north) | india: [lat, lon] on the official India outline
  "dark": true,               // default true (user preference); scene param dark: false overrides
  "origin": [29.0, 76.8],     // geo only, optional: top-left lat/lon of the world space (auto from stations)
  "base": {
    "bg": "land",             // "sea" for coastal cities (then draw land rings), "land" for inland (then draw water rings)
    "smooth": true,           // Catmull-Rom smoothing of rings; false for airport plans (straight edges)
    "land":  [ [[lat, lon], ...] ],          // closed rings, hand-traced key points (5-50 per coast)
    "water": [ [[lat, lon], ...] ],          // bays, creeks, lakes carved out of the land
    "rivers": [ [widthWorldUnits, [[lat, lon], ...]] ],   // geo: 1000 units = 1° lat (≈ 111 km) -> 7 ≈ 0.8 km wide
    "parks": [ [[lat, lon], ...] ],          // green areas (national park, ridge)
    "isles": [ [lat, lon, radiusUnits] ],
    "areas": [ {"poly": [[...]], "color": "#2A3A2E", "opacity": 0.5} ],   // airport boundary, aprons, zones
    "labels": [ ["ARABIAN SEA", lat, lon, rotateDeg] ]                    // water / region names (small caps)
  },
  "lines": {                  // style: rail | metro | freight | road | main (dotted mainline) | runway | taxiway
    "red":  {"name": "Red Line", "color": "#E63946", "style": "metro"},
    "rwy":  {"name": "Runways", "color": "#55606E", "style": "runway", "width": 45}
  },
  "st": {                     // [a, b, labelSide]  side: l | r | t | b ; null = fetch with `yt net coords`
    "Rithala": [28.7208, 77.1072, "l"],
    "Bandra~h": [19.0545, 72.8455, "r"]   // "~suffix" = same name drawn at an offset (parallel line); label shows "Bandra"
  },
  "wiki": {"Kashmere Gate": "Kashmere Gate metro station"},   // optional exact Wikipedia titles for yt net coords
  "segs": {                   // one entry per opening: the unit you draw in a scene
    "r2002": {"line": "red", "year": 2002, "via": ["Shahdara", "Tis Hazari"]},
    "r2003": {"line": "red", "year": 2003, "via": ["Tis Hazari", "Rithala"], "yearText": "Oct 2003"},
    "w1873": {"line": "western", "year": 1873, "until": 1930, "via": ["Churchgate", "Colaba"]},   // closed in 1930 (dashed grey after)
    "c1856": {"line": "central", "year": 1856, "quiet": true, "via": [...]},   // shown, no year pill / ticker (unnarrated part)
    "rwy1":  {"line": "rwy", "year": 1972, "via": ["09", "27"], "width": 60}   // runway: width in metres
  },
  "blocks": {                 // polygons that pop up: terminals, depots, yards, berths
    "T3": {"poly": [[x, y], ...], "year": 2010, "label": "T3", "line": "red"|null, "color": "#3A5170", "quiet": false}
  },
  "views": {                  // named cameras [a, b, span]: geo/india span = degrees of latitude on screen height; xy = metres
    "core": [19.17, 72.96, 0.68], "island": [18.985, 72.835, 0.17]
  }
}
```

## Rules of thumb
- **One segment per opening date** (that's what a scene draws). Split a line where its history splits
  (Mumbai: Virar–Borivali and Borivali–Grant Rd electrified in different years → two segs).
- `via` order = drawing direction (draw outward from where it started).
- Segment years must match research.md; `quiet: true` for context lines you don't narrate (no year shown).
- Parallel lines sharing a corridor: give the second line its own `Name~x` stations offset ~0.004° (≈ 400 m).
- Coast tracing: walk the shore south → north (or around) with a point at every headland/bay; check that every
  station sits on land in `yt net check`. Close land rings with a far-away box; carve bays with water rings.
- Views: add a preset for each phase's area (`island`, `core`, `navi`, `full`); `view: "all"` auto-fits what's shown.
- xy airports: origin at the airport reference point; runway ends as stations (`09L`, `27R`); terminals as
  blocks traced from the official airport layout plan (cite it in research.md); keep it schematic.
- india proj: coordinates are lat/lon; highlight states with the scene param `states: ["Uttar Pradesh", ...]`
  (names as in `K/assets/data/india.json`).
