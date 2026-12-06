// e-netmap.js — NETMAP (alias RAILMAP): an original, code-drawn network map that grows piece by piece.
// Works for any network stored as data (K/assets/data/nets/<name>.json or <video>/nets/<name>.json):
// suburban rail, metro, freight corridors, expressways, airports (runways, taxiways, terminal blocks).
// proj: "geo" ([lat, lon]) | "xy" ([x, y] metres, y = north) | "india" ([lat, lon] on the official India outline).
// Schema + scene recipes: the yt-network skill (SKILL.md, references/net-schema.md).
(function () {
  var K = Engine.Kit, el = K.el;

  function smooth(P, closed) { // Catmull-Rom (clamped handles) through projected points
    var n = P.length; if (n < 2) return '';
    var d = 'M' + P[0][0].toFixed(1) + ' ' + P[0][1].toFixed(1);
    for (var i = 0; i < (closed ? n : n - 1); i++) {
      var p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
      if (!closed) { if (i === 0) p0 = p1; if (i + 2 >= n) p3 = p2; }
      var seg = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), cl = function (dx, dy) { var m = Math.hypot(dx, dy), lim = seg * 0.35; return m > lim && m > 0 ? [dx * lim / m, dy * lim / m] : [dx, dy]; };
      var h1 = cl((p2[0] - p0[0]) / 6, (p2[1] - p0[1]) / 6), h2 = cl((p3[0] - p1[0]) / 6, (p3[1] - p1[1]) / 6);
      d += ' C' + (p1[0] + h1[0]).toFixed(1) + ' ' + (p1[1] + h1[1]).toFixed(1) + ' ' + (p2[0] - h2[0]).toFixed(1) + ' ' + (p2[1] - h2[1]).toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d + (closed ? 'Z' : '');
  }
  function straight(P, closed) { return P.map(function (q, i) { return (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join(' ') + (closed ? 'Z' : ''); }
  function nice(n) { return String(n).split('~')[0]; }

  // projection for a net: returns {prj(a, b) -> [x, y], ukm: world units per km, h(a, b, span) -> view height}
  function projection(N) {
    var proj = N.proj || 'geo';
    if (proj === 'xy') return { prj: function (x, y) { return [x, -y]; }, ukm: 1000, h: function (a, b, span) { return span; } };
    if (proj === 'india') {
      var M = window.YT_MAP, f = M.fit;
      var pf = function (lat, lon) { var v = [lon, lat, lon * lat, lon * lon, lat * lat, 1]; return [f[0].reduce(function (s, c, i) { return s + c * v[i]; }, 0), f[1].reduce(function (s, c, i) { return s + c * v[i]; }, 0)]; };
      var a = pf(22, 78), b = pf(23, 78);
      return { prj: pf, ukm: Math.abs(b[1] - a[1]) / 111, h: function (lat, lon, span) { return Math.abs(pf(lat + span / 2, lon)[1] - pf(lat - span / 2, lon)[1]); } };
    }
    // geo: equirectangular, 1000 units per degree of latitude
    var lats = [], lons = []; Object.keys(N.st || {}).forEach(function (k) { lats.push(N.st[k][0]); lons.push(N.st[k][1]); });
    var lat0 = N.origin ? N.origin[0] : Math.max.apply(null, lats.concat([0])) + 1, lon0 = N.origin ? N.origin[1] : Math.min.apply(null, lons.concat([999])) - 1;
    var mid = lats.length ? (Math.max.apply(null, lats) + Math.min.apply(null, lats)) / 2 : 20;
    var kx = 1000 * Math.cos(mid * Math.PI / 180);
    return { prj: function (lat, lon) { return [(lon - lon0) * kx, (lat0 - lat) * 1000]; }, ukm: 1000 / 111, h: function (a, b, span) { return span * 1000; } };
  }

  function netmap(S, p, P) {
    p = p || {};
    var NETS = window.YT_NETS || {}, N = NETS[p.net || 'mumbai'], NS = 'http://www.w3.org/2000/svg', VW = p._w || (window.YT && window.YT.W) || 1920, VH = p._h || (window.YT && window.YT.H) || 1080, SH = !!(window.YT && window.YT.short); // _w: panel width (split screen); SH: vertical short
    var TOP = SH ? 250 : 52; // vertical: keep chrome below the app's top bar
    // vertical: a view's span fits a centre box (CH px tall, centre at CY of the frame); the map still fills the frame,
    // but what is narrated stays clear of the header/year chrome above and the captions below
    var CH = SH ? 1060 : VH, CY = SH ? 0.45 : 0.5;
    if (!N) { S.add('mid', el('div', 'k', 'position:absolute;left:100px;top:100px;font-size:60px;color:red', 'net "' + K.esc(p.net) + '" not found')); return; }
    var PR = projection(N), prj = PR.prj, B = N.base || {};
    var lines = N.lines || {}, segsAll = N.segs || {}, blocksAll = N.blocks || {}, stAll = N.st || {};
    var dark = p.dark !== undefined ? !!p.dark : p.theme ? p.theme === 'dark' : N.dark !== undefined ? !!N.dark : true; // nets are dark by default (user, Dec 2026)
    var T = dark ? { land: '#21314A', sea: '#0D1620', edge: '#2E4A63', wave: '#3E6A8C', park: '#20392F', wl: '#5F86A6', ink: '#F4EEE3', halo: '#0D1620', dot: '#0D1620', panel: 'rgba(13,22,32,.88)', panelInk: '#F4EEE3', noteBg: '#F4EEE3', noteInk: '#13293D', glow: 0.45, block: '#3A5170', blockEdge: '#7FA3C6', runway: '#55606E', state: '#2A3C55', stateHi: '#35507A' }
                 : { land: '#F7EEDF', sea: '#BBD7E6', edge: '#9EC3D8', wave: '#FFFFFF', park: '#DCE7CB', wl: '#5E8FAA', ink: P.ink || '#13293D', halo: '#FFF8F2', dot: '#FFFFFF', panel: 'rgba(255,248,242,.94)', panelInk: P.ink || '#13293D', noteBg: P.ink || '#13293D', noteInk: '#FFF8F2', glow: 0, block: '#E3D6C2', blockEdge: '#8C7B66', runway: '#8E949C', state: '#F3E9DA', stateHi: '#F7D9C9' };
    if (dark && N.theme) Object.assign(T, N.theme); // per-net palette (e.g. charcoal documentary maps)
    var inkC = T.ink;
    var STYLE = { rail: { w: 10, halo: 16, glow: 1, dots: 1 }, metro: { w: 9, halo: 14, glow: 1, dots: 1 }, freight: { w: 14, halo: 22, glow: 1, dots: 1, inner: 1 },
                  road: { w: 8, halo: 13, glow: 0, dots: 0 }, main: { w: 5, halo: 9, glow: 0, dots: 0, dash: '2 10' }, track: { w: 6, halo: 10, glow: 0, dots: 0 }, // track: context rail drawn from real geometry, no dots (Dec 2026)
                  runway: { world: 1, dots: 0 }, taxiway: { world: 1, dots: 0 } };
    var styleOf = function (lnId) { var ln = lines[lnId] || {}; return STYLE[ln.style || (lnId === 'main' ? 'main' : 'rail')] || STYLE.rail; };

    // which segments / blocks are on the map, and how
    var draws = (p.draw || []).map(function (d) { return typeof d === 'string' ? (blocksAll[d] ? { block: d } : { seg: d }) : d; });
    var drawSeg = draws.filter(function (d) { return d.seg; }), drawBlk = draws.filter(function (d) { return d.block; });
    var upto = p.upto || 0, show = p.show || [];
    var on = function (id, o, isDrawn) { return isDrawn || (o.year !== undefined && o.year <= upto) || show.indexOf(id) >= 0 || (p.upto === 'all'); };
    if (p.upto === 'all') upto = 99999;
    var segIds = Object.keys(segsAll).filter(function (id) { return on(id, segsAll[id], drawSeg.some(function (d) { return d.seg === id; })); });
    var blkIds = Object.keys(blocksAll).filter(function (id) { return on(id, blocksAll[id], drawBlk.some(function (d) { return d.block === id; })); });
    var cuts = (p.cut || []).map(function (c) { return typeof c === 'string' ? { seg: c } : c; });
    var W = function (q) { return prj(q[0], q[1]); };
    var posOf = function (o) { if (o.st && stAll[o.st]) return W(stAll[o.st]); if (o.pos) return W(o.pos); if (o.lat !== undefined) return prj(o.lat, o.lon); if (o.x !== undefined) return prj(o.x, o.y); return null; };

    // ── camera ──
    var fitAll = function () {
      var pts = []; segIds.forEach(function (id) { segsAll[id].via.forEach(function (s) { if (stAll[s]) pts.push(W(stAll[s])); }); });
      blkIds.forEach(function (id) { blocksAll[id].poly.forEach(function (q) { pts.push(W(q)); }); });
      if (!pts.length) Object.keys(stAll).forEach(function (k) { pts.push(W(stAll[k])); });
      var xs = pts.map(function (q) { return q[0]; }), ys = pts.map(function (q) { return q[1]; });
      var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
      var h = Math.max(y1 - y0, (x1 - x0) * CH / VW) * (SH ? 1.12 : 1.3) + 1e-3;
      return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 + h * 0.03, h: h };
    };
    var vw = function (v) {
      if (v === 'all' || (v === undefined && !(N.views || {}).core)) return fitAll();
      var a = typeof v === 'string' ? (N.views || {})[v] : v.lat !== undefined ? [v.lat, v.lon, v.span] : [v.x, v.y, v.span];
      if (!a) return fitAll();
      var c = prj(a[0], a[1]); return { cx: c[0], cy: c[1], h: PR.h(a[0], a[1], a[2]) };
    };
    var V = Array.isArray(p.view) ? p.view.map(vw) : [vw(p.view || 'core')];
    var v0 = V[0], v1 = V[V.length - 1];
    var vt = Array.isArray(p.viewAt) ? [S.at(p.viewAt[0], 0), S.at(p.viewAt[1], S.dur)] : [0, S.dur];
    var cam = function (lt) {
      var k = K.E.io(K.clamp((lt - vt[0]) / Math.max(0.5, vt[1] - vt[0]), 0, 1));
      var h = Math.exp(K.lerp(Math.log(v0.h), Math.log(v1.h), k)) * (1 + 0.025 * (lt / Math.max(S.dur, 1))); // slow drift: never frozen
      var cx = K.lerp(v0.cx, v1.cx, k), cy = K.lerp(v0.cy, v1.cy, k), hv = h * VH / CH, w = hv * VW / VH;
      return { x: cx - w / 2, y: cy - hv * CY, w: w, h: hv, s: CH / h };
    };

    // ── static base ──
    var g = '<defs><filter id="rmblur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter><pattern id="rmw" width="26" height="26" patternUnits="userSpaceOnUse"><path d="M0 13 q6.5 -5 13 0 t13 0" fill="none" stroke="' + T.wave + '" stroke-opacity="' + (dark ? '.25' : '.22') + '" stroke-width="1.4" vector-effect="non-scaling-stroke"/></pattern></defs>';
    var bgSea = B.bg === 'sea' || (B.bg === undefined && (B.land || []).length > 0) || N.proj === 'india';
    g += '<rect x="-1e6" y="-1e6" width="2e6" height="2e6" fill="' + (bgSea ? T.sea : T.land) + '"/>' + (bgSea ? '<rect x="-1e6" y="-1e6" width="2e6" height="2e6" fill="url(#rmw)"/>' : '');
    var ring = function (r, closed) { var P2 = r.map(W); return B.smooth === false ? straight(P2, closed) : smooth(P2, closed); };
    if (N.proj === 'india' && window.YT_MAP) {
      var hs = p.states || [];
      Object.keys(window.YT_MAP.states).forEach(function (n) { g += '<path d="' + window.YT_MAP.states[n] + '" fill="' + (hs.indexOf(n) >= 0 ? T.stateHi : T.state) + '" stroke="' + T.edge + '" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>'; });
    }
    (B.land || []).forEach(function (r) { g += '<path d="' + ring(r, true) + '" fill="' + T.land + '" stroke="' + T.edge + '" stroke-width="3" vector-effect="non-scaling-stroke"/>'; });
    (B.parks || []).forEach(function (r) { g += '<path d="' + ring(r, true) + '" fill="' + T.park + '" opacity=".9"/>'; });
    (B.water || []).forEach(function (r) { var d = ring(r, true); g += '<path d="' + d + '" fill="' + T.sea + '" stroke="' + T.edge + '" stroke-width="3" vector-effect="non-scaling-stroke"/><path d="' + d + '" fill="url(#rmw)"/>'; });
    (B.rivers || []).forEach(function (r) { g += '<path d="' + ring(r[1], false) + '" fill="none" stroke="' + T.sea + '" stroke-width="' + r[0] + '" stroke-linecap="round" stroke-linejoin="round"/>'; });
    (B.isles || []).forEach(function (q) { var c = W(q); g += '<circle cx="' + c[0].toFixed(1) + '" cy="' + c[1].toFixed(1) + '" r="' + q[2] + '" fill="' + T.land + '" stroke="' + T.edge + '" stroke-width="2" vector-effect="non-scaling-stroke"/>'; });
    (B.areas || []).forEach(function (a) { g += '<path d="' + ring(a.poly, true) + '" fill="' + (a.color || T.park) + '" opacity="' + (a.opacity || 0.6) + '"/>'; }); // aprons, airport boundary, industrial zones
    (B.borders || []).forEach(function (r) { g += '<path d="' + straight(r.map(W), false) + '" fill="none" stroke="' + (T.border || T.wl) + '" stroke-width="2.2" stroke-dasharray="9 7" stroke-linecap="round" vector-effect="non-scaling-stroke" opacity=".85"/>'; }); // national borders (dashed)
    var svgEl = S.add('bg', el('div', '', 'position:absolute;inset:0', '<svg xmlns="' + NS + '" width="' + VW + '" height="' + VH + '" viewBox="0 0 ' + VW + ' ' + VH + '" style="display:block"><g class="geo">' + g + '</g><g class="bk"></g><g class="ar"></g><g class="ln"></g><g class="gl"></g><g class="sc"></g></svg>')).firstChild;
    var gBk = svgEl.querySelector('.bk'), gAr = svgEl.querySelector('.ar'), gLn = svgEl.querySelector('.ln'), gGl = svgEl.querySelector('.gl'), gSc = svgEl.querySelector('.sc');
    var mk = function (tag, attrs, parent) { var n = document.createElementNS(NS, tag); for (var a in attrs) n.setAttribute(a, attrs[a]); if (parent) parent.appendChild(n); return n; };
    var scaled = []; // screen-sized items: {n, x, y, show(lt)}
    var addScaled = function (x, y, inner, show, cls) { var n = mk('g', { 'class': cls || '' }, gSc); n.innerHTML = inner; scaled.push({ n: n, x: x, y: y, show: show }); return n; };
    var halo = 'paint-order="stroke" stroke="' + T.halo + '" stroke-linejoin="round"';
    (B.labels || []).forEach(function (w) { var c = prj(w[1], w[2]); addScaled(c[0], c[1], '<text text-anchor="middle" transform="rotate(' + (w[3] || 0) + ')" font-family="Khand" font-weight="600" font-size="26" letter-spacing="6" fill="' + T.wl + '" opacity=".9">' + K.esc(w[0]) + '</text>', null, 'rm-wl'); });

    // ── blocks (terminal buildings, depots, hubs): pop up when drawn ──
    var tBlk = {}; drawBlk.forEach(function (d, i) { tBlk[d.block] = { t: S.at(d.at, S.slot(i, draws.length, 0.05, 0.7)), d: d.dur || 0.8, label: d.label, pop: d.pop }; });
    var events = [];
    blkIds.forEach(function (id) {
      var b = blocksAll[id], P2 = b.poly.map(W), cx = 0, cy = 0; P2.forEach(function (q) { cx += q[0]; cy += q[1]; }); cx /= P2.length; cy /= P2.length;
      var col = b.color || (b.line && lines[b.line] ? lines[b.line].color : T.block);
      var gp = mk('g', {}, gBk);
      // zone options (Dec 2026): opacity, edge, edgeW, dash, hatch (diagonal stripes, km spacing), pop: 'fade' (no scale-up), smooth
      var dPath = b.smooth ? smooth(P2, true) : straight(P2, true);
      if (b.hatch) {
        var hid = 'rmh-' + id.replace(/[^a-z0-9]/gi, ''), sp = (b.hatch === true ? 0.32 : b.hatch) * PR.ukm;
        var pat = mk('pattern', { id: hid, width: sp.toFixed(3), height: sp.toFixed(3), patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, mk('defs', {}, gp));
        mk('rect', { width: (sp * 0.42).toFixed(3), height: sp.toFixed(3), fill: col, 'fill-opacity': b.hatchOpacity || 0.55 }, pat);
        mk('path', { d: dPath, fill: col, 'fill-opacity': b.opacity !== undefined ? b.opacity : 0.18 }, gp);
        mk('path', { d: dPath, fill: 'url(#' + hid + ')' }, gp);
      }
      var path = mk('path', { d: dPath, fill: b.hatch ? 'none' : col, 'fill-opacity': b.opacity !== undefined ? b.opacity : b.color || b.line ? 0.85 : 1, stroke: b.edge || T.blockEdge, 'stroke-width': b.edgeW || 2, 'stroke-dasharray': b.dash || 'none', 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' }, gp);
      var D = tBlk[id];
      if (D) {
        var fadeOnly = (D.pop || b.pop) === 'fade';
        S.tw(D.t, D.d, function (k) { gp.setAttribute('opacity', K.clamp(fadeOnly ? k : k * 2, 0, 1)); if (!fadeOnly) gp.setAttribute('transform', 'translate(' + cx + ' ' + cy + ') scale(' + (0.6 + 0.4 * k) + ') translate(' + (-cx) + ' ' + (-cy) + ')'); }, fadeOnly ? 'io' : 'back');
        S.sfx(D.t, 'thud', 0.5);
        if (!b.quiet && b.year) events.push({ t: D.t, y: b.year });
      }
      if (b.label && (D ? D.label !== false : p.blockLabels !== false)) {
        var t0 = D ? D.t + D.d * 0.5 : 0;
        var lab = addScaled(cx, cy, '<text y="12" text-anchor="middle" font-family="Khand" font-weight="700" font-size="' + (b.size || 36) + '" fill="' + inkC + '" ' + halo + ' stroke-width="9">' + K.esc(b.label).toUpperCase() + '</text>' +
          (D && b.year && !b.quiet ? '<g transform="translate(-43 26)"><rect width="86" height="40" rx="20" fill="' + (b.line && lines[b.line] ? lines[b.line].color : P.accent) + '"/><text x="43" y="31" text-anchor="middle" font-family="Khand" font-weight="700" font-size="30" fill="#FFFFFF">' + b.year + '</text></g>' : ''),
          function (lt) { return lt >= t0; }, 'rm-blk');
        if (t0 > 0) lab._pop = t0;
      }
    });

    // ── segments ──
    var tDraw = {}; drawSeg.forEach(function (d, i) { tDraw[d.seg] = { t: S.at(d.at, S.slot(i, draws.length, 0.05, 0.7)), d: d.dur || 1.8 }; });
    var segs = segIds.map(function (id) {
      var sg = segsAll[id], ln = lines[sg.line] || { color: P.accent, name: sg.line }, st = styleOf(sg.line);
      var xy = sg.via.map(function (s) { return W(stAll[s]); });
      var cum = [0]; for (var i = 1; i < xy.length; i++) cum.push(cum[i - 1] + Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]));
      var L = cum[cum.length - 1];
      var cutT = null; cuts.forEach(function (c) { if (c.seg === id) cutT = S.at(c.at, S.slot(0, 1, 0.4)); });
      var closed = sg.until && upto >= sg.until && cutT === null;
      var nss = { 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke', fill: 'none' };
      var gw = null, hl, pl, inner = null, cl = null;
      if (st.world) { // runway / taxiway: real width in world units, painted tarmac + centreline
        var wd = (sg.width || ln.width || (ln.style === 'taxiway' ? 23 : 45)) * (N.proj === 'xy' ? 1 : PR.ukm / 1000);
        hl = mk('polyline', { fill: 'none', stroke: T.blockEdge, 'stroke-width': wd * 1.12, 'stroke-linecap': 'butt', 'stroke-linejoin': 'round', opacity: 0.5 }, gLn);
        pl = mk('polyline', { fill: 'none', stroke: ln.style === 'taxiway' ? ln.color || T.runway : T.runway, 'stroke-width': wd, 'stroke-linecap': 'butt', 'stroke-linejoin': 'round' }, gLn);
        cl = mk('polyline', Object.assign({ stroke: ln.style === 'taxiway' ? '#FFD23F' : '#FFFFFF', 'stroke-width': 2.5, 'stroke-linecap': 'butt' }, nss, { 'stroke-linecap': 'butt' }), gLn);
      } else {
        if (T.glow && st.glow) gw = mk('polyline', Object.assign({ stroke: ln.color, 'stroke-width': st.w * 3, opacity: T.glow, filter: 'url(#rmblur)' }, nss), gLn);
        hl = mk('polyline', Object.assign({ stroke: dark ? '#0D1620' : '#FFF8F2', 'stroke-width': st.halo }, nss), gLn);
        pl = mk('polyline', Object.assign({ stroke: ln.color, 'stroke-width': st.w }, nss), gLn);
        if (st.dash) pl.setAttribute('stroke-dasharray', st.dash);
        if (st.inner) inner = mk('polyline', Object.assign({ stroke: dark ? '#0D1620' : '#FFF8F2', 'stroke-width': 3, opacity: 0.85 }, nss), gLn);
      }
      var D = tDraw[id];
      var prog = function (lt) { return D ? K.E.io(K.clamp((lt - D.t) / D.d, 0, 1)) : 1; };
      var at = function (u) { // point at length u
        for (var i = 1; i < cum.length; i++) if (cum[i] >= u) { var f = (u - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]); return [K.lerp(xy[i - 1][0], xy[i][0], f), K.lerp(xy[i - 1][1], xy[i][1], f), Math.atan2(xy[i][1] - xy[i - 1][1], xy[i][0] - xy[i - 1][0])]; }
        var n = xy.length - 1; return [xy[n][0], xy[n][1], Math.atan2(xy[n][1] - xy[n - 1][1], xy[n][0] - xy[n - 1][0])];
      };
      if (D && !sg.quiet) events.push({ t: D.t, y: sg.year });
      return { id: id, sg: sg, ln: ln, st: st, xy: xy, cum: cum, L: L, hl: hl, gw: gw, pl: pl, inner: inner, cl: cl, prog: prog, at: at, D: D, cutT: cutT, closed: closed, quietLine: !st.dots };
    });
    var SEG = {}; segs.forEach(function (s) { SEG[s.id] = s; });

    // ── stations (dot appears when the drawing passes it) ──
    var stVis = {};
    segs.forEach(function (s) { s.sg.via.forEach(function (nm, i) { (stVis[nm] = stVis[nm] || []).push({ s: s, f: s.cum[i] / Math.max(1e-6, s.L) }); }); });
    var rename = p.rename || {}, sides = p.side || {};
    var labelSet = {};
    if (p.labels === 'all') Object.keys(stVis).forEach(function (n) { if (!/~/.test(n) || !stVis[nice(n)]) labelSet[n] = 1; });
    else (p.labels || []).forEach(function (n) { labelSet[n] = 1; });
    drawSeg.forEach(function (d) { if (d.label === false || !segsAll[d.seg]) return; var v = segsAll[d.seg].via; labelSet[v[v.length - 1]] = 1; });
    var shown = function (nm, lt) { var a = stVis[nm] || []; for (var i = 0; i < a.length; i++) { var s = a[i].s; if (s.cutT === null && s.closed) continue; if (s.prog(lt) >= a[i].f - 1e-4) return true; } return false; };
    var firstT = function (nm) { var a = stVis[nm] || [], best = 0; a.forEach(function (o) { if (o.s.D) best = Math.max(best, o.s.D.t + o.s.D.d * o.f); }); return best; };
    var terminals = {}; segs.forEach(function (s) { if (!s.quietLine) { terminals[s.sg.via[0]] = 1; terminals[s.sg.via[s.sg.via.length - 1]] = 1; } });
    Object.keys(stVis).forEach(function (nm) {
      var q = stAll[nm], c = W(q), big = labelSet[nm] || terminals[nm];
      var dotted = stVis[nm].some(function (o) { return !o.s.quietLine; });
      if (dotted || labelSet[nm]) {
        var col = stVis[nm][0].s.ln.color;
        addScaled(c[0], c[1], '<circle r="' + (big ? 10 : 6.5) + '" fill="' + (big && dark ? '#F4EEE3' : T.dot) + '" stroke="' + (big ? (dark ? '#0D1620' : inkC) : col) + '" stroke-width="' + (big ? 5 : 3.5) + '"/>', function (lt) { return shown(nm, lt); });
      }
      if (labelSet[nm]) {
        var side = sides[nm] || q[2] || 'r', txt = K.esc(rename[nm] || nice(nm)).toUpperCase();
        var ax = side === 'l' ? -20 : side === 'b' || side === 't' ? 0 : 20, ay = side === 'b' ? 46 : side === 't' ? -24 : 12, anc = side === 'l' ? 'end' : side === 'b' || side === 't' ? 'middle' : 'start';
        var t0 = firstT(nm);
        var lab = addScaled(c[0], c[1], '<text x="' + ax + '" y="' + ay + '" text-anchor="' + anc + '" font-family="Khand" font-weight="700" font-size="' + (p.labelSize || 38) + '" fill="' + inkC + '" ' + halo + ' stroke-width="9">' + txt + '</text>', function (lt) { return shown(nm, lt); });
        lab.dataset.t0 = t0;
        if (t0 > 0) S.sfx(t0, 'pop', 0.4);
      }
    });

    // ── year pills on the end of each newly drawn segment ──
    drawSeg.forEach(function (d) {
      var s = SEG[d.seg]; if (!s || s.sg.quiet || d.label === false) return;
      var nm = s.sg.via[s.sg.via.length - 1], q = stAll[nm], c = W(q);
      var side = sides[nm] || q[2] || 'r', txt = K.esc(rename[nm] || nice(nm)).toUpperCase();
      var w = 86, tw = txt.length * 17 + 20;
      var ax = side === 'l' ? -20 - tw - w - 8 : side === 'b' || side === 't' ? -w / 2 : 20 + tw + 8, ay = side === 'b' ? 60 : side === 't' ? -96 : -22;
      var t0 = s.D.t + s.D.d;
      addScaled(c[0], c[1], '<g transform="translate(' + ax + ' ' + ay + ')"><rect width="' + w + '" height="42" rx="21" fill="' + s.ln.color + '"/><text x="' + w / 2 + '" y="32" text-anchor="middle" font-family="Khand" font-weight="700" font-size="32" fill="#FFFFFF">' + K.esc(s.sg.yearText || s.sg.year) + '</text></g>', function (lt) { return lt >= t0; }, 'rm-pill');
    });

    // ── electric glow / pulse along a segment ──
    (p.glow || []).forEach(function (o, i) {
      o = typeof o === 'string' ? { seg: o } : o;
      var s = SEG[o.seg]; if (!s) return;
      var t = S.at(o.at, S.slot(i, 1, 0.3));
      var gp = mk('polyline', { points: s.xy.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' '), fill: 'none', stroke: o.color || '#FFD23F', 'stroke-width': 7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0 }, gGl);
      gp.dataset.glow = '1'; gp._t = t;
      S.sfx(t, 'switch', 0.6);
    });

    // ── towns / catchments growing around stations ──
    (p.grow || []).forEach(function (o, i) {
      var c = posOf(o); if (!c) return;
      var t = S.at(o.at, S.slot(i, (p.grow || []).length, 0.2, 0.8)), r = (o.r || 1.6) * PR.ukm; // r in km
      var blob = mk('circle', { cx: c[0].toFixed(1), cy: c[1].toFixed(1), r: 0, fill: dark ? '#FFD9A0' : P.accent, 'fill-opacity': dark ? 0.26 : 0.16, stroke: dark ? '#FFD9A0' : P.accent, 'stroke-opacity': dark ? 0.75 : 0.5, 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }, gAr);
      S.tw(t, 1.2, function (k) { blob.setAttribute('r', (r * k).toFixed(2)); }, 'back');
    });

    // ── area labels (big names: Navi Mumbai, Salsette, Airside...) ──
    (p.areas || []).forEach(function (o, i) {
      var c = posOf(o); if (!c) return; var t = S.at(o.at, S.slot(i, (p.areas || []).length, 0.2, 0.7));
      // flag (img: a flag image) sits left of the name: country / territory labels read at a glance (docu, Dec 2026)
      var fs = (o.size || 52), fl = o.img && o.img.src ? fs * 1.55 : 0, tw = String(o.text).length * fs * 0.5;
      var flagSvg = fl ? '<g transform="translate(' + (-(tw / 2) - fl * 1.2 - 16).toFixed(1) + ' ' + (-fl * 0.62).toFixed(1) + ')"><rect x="-3" y="-3" width="' + (fl * 1.2 + 6).toFixed(1) + '" height="' + (fl * 0.8 + 6).toFixed(1) + '" rx="4" fill="' + T.halo + '"/><image href="' + o.img.src + '" width="' + (fl * 1.2).toFixed(1) + '" height="' + (fl * 0.8).toFixed(1) + '" preserveAspectRatio="xMidYMid slice"/></g>' : '';
      var n = addScaled(c[0], c[1], '<g transform="translate(' + (fl ? (fl * 0.6 + 8).toFixed(1) : 0) + ' 0)">' + flagSvg + '<text text-anchor="middle" font-family="Khand" font-weight="700" font-size="' + fs + '" letter-spacing="3" fill="' + (o.color || P.accent) + '" ' + halo + ' stroke-width="10">' + K.esc(o.text).toUpperCase() + '</text></g>', function (lt) { return lt >= t; }, 'rm-area');
      n._pop = t; S.sfx(t, 'pop', 0.4);
    });

    // ── notes (chip with a pointer) ──
    (p.notes || []).forEach(function (o, i) {
      var c = posOf(o); if (!c) return;
      var t = S.at(o.at, S.slot(i, (p.notes || []).length, 0.2, 0.7));
      var txt = K.esc(o.text), w = txt.length * 15 + 44, dx = o.dx === undefined ? 40 : o.dx, dy = o.dy === undefined ? -110 : o.dy;
      var n = addScaled(c[0], c[1], '<line x1="0" y1="0" x2="' + dx + '" y2="' + dy + '" stroke="' + inkC + '" stroke-width="3"/><g transform="translate(' + (dx < 0 ? dx - w : dx) + ' ' + (dy - 30) + ')"><rect width="' + w + '" height="56" rx="10" fill="' + (o.ac ? P.accent : T.noteBg) + '"/><text x="' + w / 2 + '" y="40" text-anchor="middle" font-family="Khand" font-weight="700" font-size="34" fill="' + (o.ac ? '#FFFFFF' : T.noteInk) + '">' + txt.toUpperCase() + '</text></g>', function (lt) { return lt >= t; }, 'rm-note');
      n._pop = t; S.sfx(t, 'pop', 0.45);
    });

    // ── pins: places that are not on any segment (towns, camps, crossings). mark: dot | x (emptied) | ring ──
    (p.pins || []).forEach(function (o, i) {
      o = typeof o === 'string' ? { st: o } : o;
      var c = posOf(o); if (!c) return;
      var t = o.at === undefined && p.pinsAt === 0 ? 0 : S.at(o.at, S.slot(i, (p.pins || []).length, 0.1, 0.6));
      var q = o.st ? stAll[o.st] : null, side = o.side || (q && q[2]) || 'r', txt = K.esc(o.text || (o.st ? nice(o.st) : '')).toUpperCase();
      var col = o.color || (o.mark === 'x' ? P.accent : inkC), mark = o.mark || 'dot', sz = o.size || p.labelSize || 34;
      var m = mark === 'x' ? '<g stroke="' + T.halo + '" stroke-width="13" stroke-linecap="round"><path d="M-13 -13 L13 13 M13 -13 L-13 13"/></g><g stroke="' + col + '" stroke-width="7" stroke-linecap="round"><path d="M-13 -13 L13 13 M13 -13 L-13 13"/></g>'
            : mark === 'ring' ? '<circle r="16" fill="none" stroke="' + T.halo + '" stroke-width="9"/><circle r="16" fill="none" stroke="' + col + '" stroke-width="5"/>'
            : '<circle r="9" fill="' + col + '" stroke="' + T.halo + '" stroke-width="5"/>';
      var ax = side === 'l' ? -26 : side === 'b' || side === 't' ? 0 : 26, ay = side === 'b' ? 50 : side === 't' ? -28 : 12, anc = side === 'l' ? 'end' : side === 'b' || side === 't' ? 'middle' : 'start';
      var n = addScaled(c[0], c[1], m + (txt ? '<text x="' + ax + '" y="' + ay + '" text-anchor="' + anc + '" font-family="Khand" font-weight="700" font-size="' + sz + '" fill="' + (o.textColor || inkC) + '" ' + halo + ' stroke-width="9">' + txt + '</text>' : ''), function (lt) { return lt >= t; }, 'rm-pin');
      if (t > 0) { n._pop = t; S.sfx(t, mark === 'x' ? 'thud' : 'pop', mark === 'x' ? 0.45 : 0.35); }
    });

    // ── arrows: displacement / movement flows, drawn on cue (from/to = st | pos [lat, lon]) ──
    (p.arrows || []).forEach(function (o, i) {
      var a = posOf(o.from || {}), b = posOf(o.to || {}); if (!a || !b) return;
      var t = S.at(o.at, S.slot(i, (p.arrows || []).length, 0.15, 0.7)), d = o.dur || 1.6, col = o.color || P.yellow || '#E8C547';
      var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dx = b[0] - a[0], dy = b[1] - a[1], bend = o.bend === undefined ? 0.18 : o.bend;
      var cx2 = mx - dy * bend, cy2 = my + dx * bend, dd = 'M' + a[0].toFixed(2) + ' ' + a[1].toFixed(2) + ' Q' + cx2.toFixed(2) + ' ' + cy2.toFixed(2) + ' ' + b[0].toFixed(2) + ' ' + b[1].toFixed(2);
      var wdt = o.width || 9;
      // world-unit strokes (a non-scaling stroke measures dashes in screen space, which breaks the draw-on)
      var s0 = CH / Math.max(1e-6, v0.h), wW = wdt / s0;
      var under = mk('path', { d: dd, fill: 'none', stroke: T.halo, 'stroke-width': (wW + 8 / s0).toFixed(4), 'stroke-linecap': 'round', opacity: 0.85 }, gGl);
      var ln2 = mk('path', { d: dd, fill: 'none', stroke: col, 'stroke-width': wW.toFixed(4), 'stroke-linecap': 'round' }, gGl);
      var Ltot = (ln2.getTotalLength ? ln2.getTotalLength() : 0) || Math.hypot(dx, dy) * 1.1;
      Ltot += wW * 2;
      [under, ln2].forEach(function (pp) { pp.setAttribute('stroke-dasharray', Ltot.toFixed(4) + ' ' + (Ltot * 2).toFixed(4)); pp.setAttribute('stroke-dashoffset', Ltot.toFixed(4)); });
      var ang = Math.atan2(b[1] - cy2, b[0] - cx2) * 180 / Math.PI;
      var head = addScaled(b[0], b[1], '<g transform="rotate(' + ang.toFixed(1) + ')"><path d="M8 0 L-26 -18 L-18 0 L-26 18 Z" fill="' + col + '" stroke="' + T.halo + '" stroke-width="4" stroke-linejoin="round"/></g>', function (lt) { return lt >= t + d * 0.92; }, 'rm-arrow');
      S.tw(t, d, function (k) { var off = (Ltot * (1 - k)).toFixed(4); under.setAttribute('stroke-dashoffset', off); ln2.setAttribute('stroke-dashoffset', off); }, 'io');
      S.sfx(t, 'whoosh', 0.35);
      if (o.label) { var lc = posOf(o.labelAt ? { pos: o.labelAt } : {}) || [cx2, cy2]; var nl = addScaled(lc[0], lc[1], '<text text-anchor="middle" font-family="Khand" font-weight="700" font-size="' + (o.size || 34) + '" fill="' + col + '" ' + halo + ' stroke-width="9">' + K.esc(o.label).toUpperCase() + '</text>', function (lt) { return lt >= t + d * 0.5; }, 'rm-area'); nl._pop = t + d * 0.5; }
    });

    // ── moving marker along one or more segments: train | steam | plane | truck ──
    var trains = p.train ? (Array.isArray(p.train) ? p.train : [p.train]) : [];
    trains.forEach(function (o) {
      var list = (o.segs || [o.seg]).map(function (id) { return SEG[id] || null; }).filter(Boolean); if (!list.length) return;
      var rev = !!o.reverse, total = list.reduce(function (a, s) { return a + s.L; }, 0);
      var t = S.at(o.at, S.slot(0, 1, 0.15)), d = o.dur || 4, kind = o.kind || (o.steam ? 'steam' : 'train');
      var fillC = dark ? '#F4EEE3' : inkC, edge = dark ? '#0D1620' : '#FFF8F2';
      var icon = kind === 'plane' ? '<path d="M44 0 L10 -6 L-6 -40 L-18 -40 L-8 -6 L-30 -4 L-40 -16 L-48 -16 L-42 0 L-48 16 L-40 16 L-30 4 L-8 6 L-18 40 L-6 40 L10 6 Z" fill="' + fillC + '" stroke="' + edge + '" stroke-width="4" stroke-linejoin="round"/>'
               : kind === 'truck' ? '<rect x="-50" y="-16" width="70" height="32" rx="5" fill="' + fillC + '" stroke="' + edge + '" stroke-width="4"/><rect x="22" y="-14" width="26" height="28" rx="6" fill="#FFD23F" stroke="' + edge + '" stroke-width="4"/>'
               : '<rect x="-44" y="-17" width="88" height="34" rx="17" fill="' + fillC + '" stroke="' + edge + '" stroke-width="5"/><rect x="14" y="-9" width="18" height="18" rx="4" fill="#FFD23F"/><rect x="-30" y="-7" width="14" height="14" rx="3" fill="' + (dark ? '#2E4A63' : '#FFF8F2') + '" opacity=".8"/><rect x="-10" y="-7" width="14" height="14" rx="3" fill="' + (dark ? '#2E4A63' : '#FFF8F2') + '" opacity=".8"/>';
      var body = (kind === 'steam' ? '<circle class="pf" r="0"/><circle class="pf" r="0"/><circle class="pf" r="0"/><circle class="pf" r="0"/>' : '') + '<g class="tb">' + icon + '</g>';
      var n = addScaled(0, 0, body, function (lt) { return lt >= t && lt <= t + d + 0.6; }, 'rm-train');
      var item = scaled[scaled.length - 1];
      S.every(function (lt) {
        var k = (o.ease === 'lin' ? K.E.lin : K.E.io)(K.clamp((lt - t) / d, 0, 1)), u = (rev ? 1 - k : k) * total, acc = 0, pnt = null;
        for (var i = 0; i < list.length; i++) { if (u <= acc + list[i].L || i === list.length - 1) { pnt = list[i].at(Math.min(list[i].L, u - acc)); break; } acc += list[i].L; }
        if (!pnt) return;
        item.x = pnt[0]; item.y = pnt[1];
        n.querySelector('.tb').setAttribute('transform', 'rotate(' + (pnt[2] * 180 / Math.PI + (rev ? 180 : 0)).toFixed(1) + ')' + (kind === 'plane' ? ' scale(' + (1 + 0.25 * Math.sin(k * Math.PI)) + ')' : ''));
        [].forEach.call(n.querySelectorAll('.pf'), function (c, j) {
          var ph = ((lt * 1.6 + j / 4) % 1), a = pnt[2] + (rev ? Math.PI : 0), dd = 26 + ph * 56;
          c.setAttribute('cx', (-Math.cos(a) * dd).toFixed(1)); c.setAttribute('cy', (-Math.sin(a) * dd - 16 - ph * 40).toFixed(1));
          c.setAttribute('r', (9 + ph * 22).toFixed(1)); c.setAttribute('fill', dark ? '#B9BCC4' : '#6E7078'); c.setAttribute('opacity', ((1 - ph) * 0.7).toFixed(2));
        });
      });
      S.sfx(t, kind === 'steam' ? 'whistle' : kind === 'plane' ? 'whoosh-low' : kind === 'truck' ? 'carpass' : 'horn', 0.5);
    });

    // ── chrome: year ticker, legend, title, counter, compass ──
    (p.years || []).forEach(function (e, i) { events.push({ t: S.at(e.at, S.slot(i, p.years.length, 0.1, 0.8)), y: e.y }); });
    events.sort(function (a, b) { return a.t - b.t; });
    var baseYear = p.yearText || (events.length ? null : (upto && upto < 99999 ? String(upto) : null));
    if (p.year !== false && (events.length || baseYear)) {
      var yb = S.add('mid', el('div', '', 'position:absolute;right:' + (SH ? 56 : 64) + 'px;top:' + TOP + 'px;padding:18px 30px 6px;border-radius:14px;background:' + (dark ? '#F4EEE3' : 'var(--deep)') + ';color:' + (dark ? '#13293D' : 'var(--ondeep)') + ';font:700 120px/0.9 var(--fd),sans-serif;letter-spacing:.02em;box-shadow:0 16px 30px -14px rgba(0,0,0,.45);transform-origin:100% 0', K.esc(baseYear || String(events[0].y))));
      S.anim(yb, 'pop', baseYear ? 0.15 : Math.max(0.15, events[0].t - 0.1), 0.45);
      var lastY = null;
      S.every(function (lt) { var y = baseYear || String(events[0].y); events.forEach(function (e) { if (lt >= e.t) y = String(e.y); }); if (y !== lastY) { yb.textContent = y; lastY = y; } });
      events.forEach(function (e, i) { if (i > 0 || baseYear) { S.tw(e.t, 0.35, function (k) { yb.style.scale = String(1 + 0.12 * Math.sin(k * Math.PI)); }); S.sfx(e.t, 'flip', 0.45); } });
    }
    if (p.legend !== false && !(SH && p.legend === undefined)) { // vertical: no legend unless asked (it collides with the northern lines)
      // items: lines in use + blocks with a `legend` text (zones, Dec 2026) — or an explicit list: legend: [{text, color, kind: line|zone|hatch|dot|dash, at}]
      var items = [];
      if (Array.isArray(p.legend)) items = p.legend.map(function (it, i) { return { text: it.text, color: it.color || P.accent, kind: it.kind || 'zone', t: it.at !== undefined ? S.at(it.at, 0) : 0 }; });
      else {
        var used = []; segs.forEach(function (s) { if ((!s.quietLine || s.ln.legend) && s.ln.name && used.indexOf(s.sg.line) < 0) used.push(s.sg.line); });
        used.forEach(function (lnId) { var first = null; segs.forEach(function (s) { if (s.sg.line === lnId) { var tt = s.D ? s.D.t : 0; first = first === null ? tt : Math.min(first, tt); } }); items.push({ text: lines[lnId].name, color: lines[lnId].color, kind: 'line', t: first || 0 }); });
        var seenLg = {};
        blkIds.forEach(function (id) { var b = blocksAll[id]; if (!b.legend || seenLg[b.legend]) return; seenLg[b.legend] = 1; items.push({ text: b.legend, color: b.color || T.block, kind: b.hatch ? 'hatch' : b.dash && b.opacity === 0 ? 'dash' : 'zone', t: tBlk[id] ? tBlk[id].t : 0 }); });
      }
      if (items.length) {
        var lg = S.add('mid', el('div', '', 'position:absolute;left:' + (SH ? 56 : 64) + 'px;' + (SH ? 'top:' + TOP + 'px;transform:scale(.86);transform-origin:0 0' : 'bottom:56px') + ';display:flex;flex-direction:column;gap:12px;padding:18px 24px 14px;border-radius:14px;background:' + T.panel + ';box-shadow:0 12px 26px -14px rgba(0,0,0,.35)'));
        items.forEach(function (it) {
          var sw = it.kind === 'line' ? '<span style="display:inline-block;width:54px;height:12px;border-radius:6px;background:' + it.color + '"></span>'
            : it.kind === 'dot' ? '<span style="display:inline-block;width:54px;text-align:center"><span style="display:inline-block;width:22px;height:22px;border-radius:50%;background:' + it.color + ';border:3px solid ' + T.panelInk + '"></span></span>'
            : it.kind === 'dash' ? '<span style="display:inline-block;width:50px;height:30px;border:3px dashed ' + it.color + ';border-radius:4px"></span>'
            : it.kind === 'hatch' ? '<span style="display:inline-block;width:54px;height:34px;border-radius:5px;border:2px solid ' + it.color + ';background:repeating-linear-gradient(45deg,' + it.color + ' 0 5px,transparent 5px 11px)"></span>'
            : '<span style="display:inline-block;width:54px;height:34px;border-radius:5px;background:' + it.color + ';opacity:.85;border:2px solid ' + it.color + '"></span>';
          var row = el('div', '', 'display:flex;align-items:center;gap:14px;font:700 30px/1 var(--fd),sans-serif;color:' + T.panelInk + ';text-transform:uppercase', sw + K.esc(it.text));
          lg.appendChild(row);
          if (it.t > 0) S.anim(row, 'left', it.t, 0.4, { dist: 40 }); else row.style.opacity = 1;
        });
      }
    }
    // scale bar (Dec 2026): true distance at the current zoom; `scale: true` on the scene or the net (`"scale": true`), off on india/xy unless asked
    var scaleBar = null;
    if ((p.scale !== undefined ? p.scale : N.scale) && !SH) {
      scaleBar = S.add('mid', el('div', '', 'position:absolute;right:' + (p.compass === false ? 64 : 150) + 'px;bottom:62px;display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:12px 16px 10px;border-radius:10px;background:' + T.panel + ';font:700 26px/1 var(--fd),sans-serif;color:' + T.panelInk, '<span class="sbl">1 km</span><span class="sbb" style="display:block;height:12px;border:3px solid ' + T.panelInk + ';border-top:none;width:100px"></span>'));
    }
    if (p.title) {
      var tt2 = S.add('mid', el('div', 'k stt', 'position:absolute;left:64px;top:' + TOP + 'px;max-width:' + Math.min(1200, VW - 140) + 'px;font-size:72px;line-height:1;padding:16px 26px 8px;background:var(--deep);color:var(--ondeep);border-radius:8px', K.rich(p.title)));
      S.fit(tt2, Math.min(1200, VW - 140)); S.anim(tt2, 'wipe', 0.1, 0.5);
    }
    if (p.count) {
      var cc = p.count, tc = S.at(cc.at, S.slot(0, 1, 0.35));
      var box = S.add('mid', el('div', 'counter' + (cc.bad ? ' bad' : ''), 'top:' + (p.year === false ? TOP + 4 : TOP + 158) + 'px', '<b>' + K.esc(cc.value) + '</b><small>' + K.esc(cc.label || '') + '</small>'));
      S.anim(box, 'pop', tc, 0.45); if (K.parseNum(cc.value)) { S.anim(box.firstChild, 'count', tc, 1.2); S.sfx(tc, 'counter', 0.5); }
    }
    if (p.compass !== false && !SH) S.add('mid', el('div', '', 'position:absolute;right:70px;bottom:60px;width:64px;height:86px', K.svg(64, 86, '<path d="M32 6 L50 56 L32 46 L14 56Z" fill="' + inkC + '"/><text x="32" y="84" text-anchor="middle" font-family="Khand" font-weight="700" font-size="26" fill="' + inkC + '">N</text>')));

    // ── per frame ──
    var glows = [].slice.call(gGl.querySelectorAll('[data-glow]'));
    S.every(function (lt) {
      var C = cam(lt), inv = 1 / C.s;
      if (scaleBar) { var pxKm = PR.ukm * VW / C.w, kmT = 240 / pxKm, stp = [0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500], km = stp[0]; stp.forEach(function (v) { if (v <= kmT) km = v; }); scaleBar.lastChild.style.width = (km * pxKm).toFixed(0) + 'px'; scaleBar.firstChild.textContent = km < 1 ? Math.round(km * 1000) + ' m' : km + ' km'; }
      svgEl.setAttribute('viewBox', C.x.toFixed(2) + ' ' + C.y.toFixed(2) + ' ' + C.w.toFixed(2) + ' ' + C.h.toFixed(2));
      segs.forEach(function (s) {
        var k = s.prog(lt), u = k * s.L, out = [];
        var parts = [s.pl, s.hl, s.gw, s.inner, s.cl].filter(Boolean);
        if (k <= 0) { parts.forEach(function (x) { x.setAttribute('points', ''); }); return; }
        for (var i = 0; i < s.xy.length; i++) { if (s.cum[i] <= u) out.push(s.xy[i]); else { var e = s.at(u); out.push([e[0], e[1]]); break; } }
        var str = out.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ');
        parts.forEach(function (x) { x.setAttribute('points', str); });
        if (s.inner) s.inner.setAttribute('stroke-dasharray', (16 * inv).toFixed(2) + ' ' + (12 * inv).toFixed(2));
        if (s.cl) s.cl.setAttribute('stroke-dasharray', (30 * inv).toFixed(2) + ' ' + (22 * inv).toFixed(2));
        var dead = s.closed || (s.cutT !== null && lt >= s.cutT);
        if (dead && s.gw) s.gw.setAttribute('opacity', 0);
        if (dead) { var dk = s.cutT !== null ? K.clamp((lt - s.cutT) / 0.6, 0, 1) : 1; s.pl.setAttribute('stroke', dk > 0.5 ? '#9AA0A8' : s.ln.color); s.pl.setAttribute('stroke-dasharray', dk > 0.5 ? '3 14' : 'none'); s.pl.setAttribute('stroke-width', dk > 0.5 ? 6 : s.st.w || 10); }
      });
      glows.forEach(function (gp) {
        var u = lt - gp._t; if (u < 0) { gp.setAttribute('opacity', 0); return; }
        gp.setAttribute('opacity', (0.95 * K.clamp(u / 0.3, 0, 1)).toFixed(2));
        gp.setAttribute('stroke-width', (7 * inv).toFixed(2));
        gp.setAttribute('stroke-dasharray', (26 * inv).toFixed(2) + ' ' + (22 * inv).toFixed(2));
        gp.setAttribute('stroke-dashoffset', (-(u * 160) * inv).toFixed(2));
      });
      scaled.forEach(function (it) {
        var vis = !it.show || it.show(lt);
        it.n.style.display = vis ? '' : 'none';
        if (!vis) return;
        var pop = 1;
        if (it.n._pop !== undefined) pop = K.E.back(K.clamp((lt - it.n._pop) / 0.4, 0, 1));
        else if (it.n.dataset.t0 && +it.n.dataset.t0 > 0) pop = K.E.back(K.clamp((lt - +it.n.dataset.t0) / 0.35, 0, 1));
        it.n.setAttribute('transform', 'translate(' + it.x.toFixed(2) + ' ' + it.y.toFixed(2) + ') scale(' + (inv * Math.max(0.01, pop)).toFixed(5) + ')');
      });
    });
  }
  Engine.layout('netmap', netmap);
  Engine.layout('railmap', netmap);
  netmap.events = function (p) { // moments the map is 'doing something' (split screen gives it focus then)
    var out = [];
    (p.draw || []).forEach(function (d) { if (typeof d.at === 'number') out.push([d.at - 0.3, d.at + (d.dur || 1.8) + 0.6]); });
    ['grow', 'notes', 'areas', 'glow', 'cut'].forEach(function (k) { (p[k] || []).forEach(function (o) { if (o && typeof o.at === 'number') out.push([o.at - 0.3, o.at + 1.6]); }); });
    [].concat(p.train || []).forEach(function (o) { if (typeof o.at === 'number') out.push([o.at - 0.3, o.at + (o.dur || 4)]); });
    if (p.count && typeof p.count.at === 'number') out.push([p.count.at - 0.3, p.count.at + 1.6]);
    return out;
  };
})();
