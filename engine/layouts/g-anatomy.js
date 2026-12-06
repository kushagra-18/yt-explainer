// g-anatomy.js — anatomy: flat 2D side view of a person: brain (motor cortex), spinal cord, the nerve to the hand.
// A signal pulse travels brain -> cord -> nerve -> hand (the hand lifts), or stops at a spinal-cord break;
// a chip on the motor cortex can send it wirelessly over the break to a computer (the "flyover").
// Everything is computed from scene time only (seek-safe).
(function () {
  var L = Engine.layout, K = Engine.Kit, el = K.el;

  // cubic paths as [[x0,y0],[c1],[c2],[x1,y1]] segments; sampled by arc length
  function cub(s, t) { var u = 1 - t; return [u * u * u * s[0][0] + 3 * u * u * t * s[1][0] + 3 * u * t * t * s[2][0] + t * t * t * s[3][0], u * u * u * s[0][1] + 3 * u * u * t * s[1][1] + 3 * u * t * t * s[2][1] + t * t * t * s[3][1]]; }
  function lut(segs) {
    var pts = [], len = [0];
    segs.forEach(function (s, si) { for (var i = si ? 1 : 0; i <= 40; i++) pts.push({ p: cub(s, i / 40), seg: si }); });
    for (var i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i].p[0] - pts[i - 1].p[0], pts[i].p[1] - pts[i - 1].p[1]));
    return { pts: pts, len: len, total: len[len.length - 1] };
  }
  function at(T, u) { // u 0..1 along the path -> {p, seg}
    var d = Math.max(0, Math.min(1, u)) * T.total, i = 1;
    while (i < T.len.length - 1 && T.len[i] < d) i++;
    var a = T.pts[i - 1], b = T.pts[i], k = (d - T.len[i - 1]) / Math.max(1e-6, T.len[i] - T.len[i - 1]);
    return { p: [a.p[0] + (b.p[0] - a.p[0]) * k, a.p[1] + (b.p[1] - a.p[1]) * k], seg: b.seg };
  }
  function uOf(T, x, y) { var best = 0, bd = 1e9; T.pts.forEach(function (q, i) { var d = Math.hypot(q.p[0] - x, q.p[1] - y); if (d < bd) { bd = d; best = i; } }); return T.len[best] / T.total; }
  function d(segs) { return 'M' + segs[0][0].join(' ') + segs.map(function (s) { return ' C' + s[1].join(' ') + ' ' + s[2].join(' ') + ' ' + s[3].join(' '); }).join(''); }
  function rot(p, c, a) { var s = Math.sin(a), co = Math.cos(a), x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + x * co - y * s, c[1] + x * s + y * co]; }

  var SKIN = '#F2CBB0', SKIN2 = '#E5B191', LINE = '#13293D', BRAIN = '#F6B3C1', BRAIN2 = '#C9637D', NERVE = '#FFC233', DEAD = '#B7ACB2';
  var ELBOW = [712, 795];
  // the signal's road: motor cortex -> brainstem -> cord (to the arm branch) -> nerve -> shoulder -> elbow -> hand
  var ROAD = [
    [[596, 196], [584, 245], [556, 300], [545, 330]],
    [[545, 330], [546, 360], [538, 390], [535, 410]],
    [[535, 410], [532, 440], [522, 475], [518, 505]],
    [[518, 505], [545, 515], [575, 530], [600, 548]],
    [[600, 548], [620, 560], [640, 585], [650, 610]],
    [[650, 610], [670, 670], [695, 740], [712, 795]],
    [[712, 795], [800, 790], [920, 775], [1012, 768]]
  ];
  var CORD_LOW = [[[518, 505], [510, 600], [478, 690], [470, 760]], [[470, 760], [464, 850], [462, 980], [462, 1100]]];
  var BREAK = [527, 457];
  var ANCH = { cortex: [598, 200], cord: [482, 700], break: BREAK, nerve: [690, 720], hand: [1040, 768], chip: [604, 128], computer: [1540, 560], brain: [570, 240] };
  var CHIP = [604, 126], SCREEN = [1360, 470, 360, 226];
  var ARC = [[604, 104], [1120, -60], [1390, 300], [1470, 470]];

  L('anatomy', function (S, p, P) {
    var acc = P.accent;
    var tFire = S.at(p.fire, null), tCut = p.cut === true ? -1 : S.at(p.cut, null), tChip = S.at(p.chip, null);
    var tWire = S.at(p.wireless, tChip !== null ? tChip + 0.8 : null), tComp = S.at(p.computer, tWire);
    var showPC = tComp !== null || tWire !== null;
    var T = lut(ROAD), uBreak = uOf(T, BREAK[0], BREAK[1]), uElbow = uOf(T, ELBOW[0], ELBOW[1]);
    var AT = lut([ARC]);

    K.blob(S, 560, 560, 520, P.yellow);
    var svg = [];
    // body: head in profile (facing right), neck, torso
    svg.push('<path d="M430 300 C420 200 480 138 572 134 C662 131 716 185 722 250 L728 292 L762 336 L729 347 C733 366 729 380 722 388 C718 410 700 425 672 428 C640 432 626 442 622 470 L632 520 C700 532 760 566 772 630 L784 1100 L398 1100 L404 640 C410 572 440 532 500 516 C512 482 506 442 482 412 C452 382 432 342 430 300Z" fill="' + SKIN + '" stroke="' + LINE + '" stroke-width="6" stroke-linejoin="round"/>');
    svg.push('<circle cx="690" cy="268" r="9" fill="' + LINE + '"/><path d="M676 246 Q692 238 708 244" stroke="' + LINE + '" stroke-width="5" fill="none" stroke-linecap="round"/>');
    svg.push('<path d="M470 210 C520 150 640 140 700 205" stroke="#5A3A2E" stroke-width="0" fill="none"/>');
    // spine column (vertebrae) behind the cord
    var VS = lut(CORD_LOW);
    for (var v = 0; v < 13; v++) { var q = at(VS, 0.04 + v * 0.075).p; svg.push('<rect x="' + (q[0] - 30) + '" y="' + (q[1] - 13) + '" width="44" height="26" rx="9" fill="#FBF3EA" stroke="#C9B8AA" stroke-width="3"/>'); }
    // brain
    svg.push('<path d="M455 280 C445 210 500 160 570 158 C640 156 700 195 702 250 C704 290 680 315 650 320 C630 335 600 335 585 325 C560 340 520 335 505 318 C470 318 458 300 455 280Z" fill="' + BRAIN + '" stroke="' + BRAIN2 + '" stroke-width="5"/>');
    ['M480 250 C500 230 520 250 540 228', 'M620 200 C640 215 660 205 680 230', 'M630 270 C650 255 670 280 690 268', 'M480 292 C500 280 520 300 540 285', 'M510 190 C525 205 545 190 560 200'].forEach(function (g) { svg.push('<path d="' + g + '" stroke="#DA8EA2" stroke-width="5" fill="none" stroke-linecap="round"/>'); });
    svg.push('<path d="M578 160 C568 210 552 262 540 314" stroke="' + BRAIN2 + '" stroke-width="4" fill="none"/>');
    svg.push('<path class="mc" d="M600 163 C592 212 575 262 560 312" stroke="#E07D96" stroke-width="24" fill="none" stroke-linecap="round"/>');
    svg.push('<ellipse cx="490" cy="330" rx="42" ry="27" fill="#EFA1B2" stroke="' + BRAIN2 + '" stroke-width="4"/><path d="M458 325 L522 325 M462 338 L518 338" stroke="#D27F95" stroke-width="3"/>');
    svg.push('<path d="M545 320 C548 350 540 380 535 412" stroke="#E9A0B0" stroke-width="28" fill="none" stroke-linecap="round"/>');
    // cord + nerve (the road), lower cord
    svg.push('<path class="cordlow" d="' + d(CORD_LOW) + '" stroke="' + NERVE + '" stroke-width="13" fill="none" stroke-linecap="round"/>');
    svg.push('<path class="cordup" d="' + d(ROAD.slice(1, 3)) + '" stroke="' + NERVE + '" stroke-width="13" fill="none" stroke-linecap="round"/>');
    // arm: upper arm, then the forearm group (rotates about the elbow when the hand moves)
    svg.push('<path d="M640 590 L712 795" stroke="' + LINE + '" stroke-width="100" stroke-linecap="round"/><path d="M640 590 L712 795" stroke="' + SKIN2 + '" stroke-width="88" stroke-linecap="round"/>');
    svg.push('<path class="nerveA" d="' + d(ROAD.slice(3, 6)) + '" stroke="' + NERVE + '" stroke-width="7" fill="none" stroke-linecap="round"/>');
    svg.push('<g class="fore"><path d="M712 795 L985 772" stroke="' + LINE + '" stroke-width="86" stroke-linecap="round"/><path d="M712 795 L985 772" stroke="' + SKIN2 + '" stroke-width="74" stroke-linecap="round"/>' +
      '<path d="M975 738 C1010 726 1060 730 1092 744 C1112 752 1112 772 1092 778 L1040 786 C1060 800 1050 812 1030 808 L980 800 Z" fill="' + SKIN2 + '" stroke="' + LINE + '" stroke-width="6" stroke-linejoin="round"/>' +
      '<path class="nerveB" d="' + d(ROAD.slice(6)) + '" stroke="' + NERVE + '" stroke-width="7" fill="none" stroke-linecap="round"/>' +
      '<g class="mlines" opacity="0"><path d="M1120 720 l30 -18 M1128 752 l36 -4 M1120 786 l30 14" stroke="' + LINE + '" stroke-width="6" stroke-linecap="round"/></g></g>');
    // break
    svg.push('<g class="brk" opacity="0"><circle cx="' + BREAK[0] + '" cy="' + BREAK[1] + '" r="34" fill="' + P.bad + '" opacity=".22"/><path d="M' + (BREAK[0] - 20) + ' ' + (BREAK[1] - 12) + ' l12 8 l-6 6 l16 4 l-4 8 l16 -2" stroke="' + P.bad + '" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<rect x="' + (BREAK[0] - 16) + '" y="' + (BREAK[1] - 5) + '" width="32" height="10" fill="' + SKIN + '"/></g>');
    // motor cortex sparks
    for (var s = 0; s < 7; s++) svg.push('<path class="spk" d="M0 -14 L5 -3 L14 0 L5 3 L0 14 L-5 3 L-14 0 L-5 -3Z" fill="' + NERVE + '" stroke="' + LINE + '" stroke-width="2" opacity="0"/>');
    // chip + threads
    svg.push('<g class="chip" opacity="0"><path d="M592 140 L586 186 M600 142 L598 196 M610 140 L606 188 M618 136 L618 176" stroke="' + LINE + '" stroke-width="3"/><circle cx="' + CHIP[0] + '" cy="' + CHIP[1] + '" r="24" fill="' + LINE + '" stroke="' + acc + '" stroke-width="7"/><circle cx="' + CHIP[0] + '" cy="' + CHIP[1] + '" r="7" fill="' + acc + '"/></g>');
    // laptop + wireless arc
    if (showPC) {
      var sx = SCREEN[0], sy = SCREEN[1], sw = SCREEN[2], sh = SCREEN[3], grid = '';
      for (var g = 1; g < 6; g++) grid += '<path d="M' + (sx + 14 + g * (sw - 28) / 6) + ' ' + (sy + 14) + ' V' + (sy + sh - 14) + '" stroke="#2C4A9A" stroke-width="2"/>';
      for (var h = 1; h < 4; h++) grid += '<path d="M' + (sx + 14) + ' ' + (sy + 14 + h * (sh - 28) / 4) + ' H' + (sx + sw - 14) + '" stroke="#2C4A9A" stroke-width="2"/>';
      svg.push('<g class="pc" opacity="0"><rect x="' + (sx - 16) + '" y="' + (sy - 16) + '" width="' + (sw + 32) + '" height="' + (sh + 32) + '" rx="18" fill="' + LINE + '"/><rect x="' + sx + '" y="' + sy + '" width="' + sw + '" height="' + sh + '" rx="6" fill="#0E1B44"/>' + grid +
        '<circle class="tgt" r="20" fill="none" stroke="#FF5A36" stroke-width="6"/><circle class="cur" r="13" fill="#fff"/>' +
        '<path d="M' + (sx - 70) + ' ' + (sy + sh + 16) + ' H' + (sx + sw + 70) + ' L' + (sx + sw + 30) + ' ' + (sy + sh + 52) + ' H' + (sx - 30) + 'Z" fill="#2A3B52"/></g>');
      svg.push('<path class="arc" d="' + d([ARC]) + '" stroke="' + acc + '" stroke-width="8" fill="none" stroke-dasharray="18 14" stroke-linecap="round" opacity="0"/>');
      for (var w = 0; w < 3; w++) svg.push('<circle class="wdot" r="11" fill="' + NERVE + '" stroke="' + LINE + '" stroke-width="3" opacity="0"/>');
    }
    // the travelling pulse (glow + core + 3 trailing dots)
    svg.push('<g class="pulse" opacity="0"><circle r="30" fill="' + NERVE + '" opacity=".35"/><circle r="15" fill="' + NERVE + '" stroke="#fff" stroke-width="4"/></g>');
    for (var tr = 0; tr < 3; tr++) svg.push('<circle class="trail" r="' + (10 - tr * 2.5) + '" fill="' + NERVE + '" opacity="0"/>');
    svg.push('<g class="xmark" opacity="0"><circle cx="1150" cy="690" r="34" fill="' + P.bad + '"/><path d="M1136 676 l28 28 M1164 676 l-28 28" stroke="#fff" stroke-width="8" stroke-linecap="round"/></g>');

    var host = S.add('mid', el('div', '', 'position:absolute;left:0;top:0;width:1920px;height:1080px', K.svg(1920, 1080, svg.join(''), 'position:absolute;left:0;top:0;overflow:visible')));
    var Q = function (c) { return host.querySelector('.' + c); }, QA = function (c) { return [].slice.call(host.querySelectorAll('.' + c)); };
    var mc = Q('mc'), fore = Q('fore'), mlines = Q('mlines'), brk = Q('brk'), chip = Q('chip'), pc = Q('pc'), arc = Q('arc'), pulse = Q('pulse'), xmark = Q('xmark');
    var spk = QA('spk'), trail = QA('trail'), wdot = QA('wdot'), cur = Q('cur'), tgt = Q('tgt');
    var deadEls = [Q('cordlow'), Q('nerveA'), Q('nerveB')];

    // pulses: cue | [cues] | {at, every}
    var pl = p.pulse, starts = [];
    if (pl && typeof pl === 'object' && !Array.isArray(pl)) { var t0 = S.at(pl.at, tFire !== null ? tFire + 0.3 : 0.6); for (var x = t0; x < S.dur - 0.6; x += (pl.every || 1.6)) starts.push(x); }
    else if (pl !== undefined) [].concat(pl).forEach(function (c) { var tt = S.at(c, null); if (tt !== null) starts.push(tt); });
    else if (tFire !== null) starts.push(tFire + 0.35);
    var TRAVEL = 1.25;

    if (p.title) {
      var ti = S.add('mid', el('div', 'k', 'position:absolute;left:' + (showPC ? 1200 : 1180) + 'px;top:' + (showPC ? 850 : 70) + 'px;width:680px;font-size:80px;line-height:1.02;color:' + P.ink, K.rich(p.title)));
      S.anim(ti, 'wipe', 0.2, 0.55);
    }
    if (p.flyover && showPC) {
      var fl = S.add('mid', el('div', 'lab ac', 'left:880px;top:150px', K.icon('arrow-bend-up-right', 'currentColor', 34) + '<span>' + K.rich(p.flyover) + '</span>'));
      S.anim(fl, 'pop', S.at(p.flyAt, (tWire || 0) + 0.6), 0.4); S.sfx(S.at(p.flyAt, (tWire || 0) + 0.6), 'pop', 0.5);
    }
    // labels with leader lines to a body part
    var CHIPPOS = { cortex: [800, 140, 'l'], brain: [800, 140, 'l'], cord: [80, 640, 'r'], break: [80, 420, 'r'], nerve: [760, 880, 'l'], hand: [1090, 860, 'l'], chip: [0, 170, 'r'], computer: [1330, 800, 'l'] };
    (p.labels || []).forEach(function (Lb, i) {
      var t = S.at(Lb.at, S.slot(i, p.labels.length, 0.1, 0.6)), part = Lb.part || 'cortex', a = ANCH[part] || ANCH.cortex, c = CHIPPOS[part] || [Lb.x || 900, Lb.y || 300, 'l'];
      if (Lb.x !== undefined) c = [Lb.x, Lb.y, c[2]];
      var css = c[2] === 'r' ? 'right:' + (1920 - 400 + 40) + 'px;top:' + c[1] + 'px' : 'left:' + c[0] + 'px;top:' + c[1] + 'px';
      var n = S.add('fg', el('div', 'lab' + (Lb.ac ? ' ac' : ''), css, (Lb.icon ? K.icon(Lb.icon, 'currentColor', 34) : '') + '<span>' + K.rich(Lb.text) + '</span>'));
      var ex = c[2] === 'r' ? 400 - 40 : c[0], ey = c[1] + 34;
      var ln = S.add('fg', el('div', '', 'position:absolute;left:0;top:0', K.svg(1920, 1080, '<path class="draw" pathLength="1" d="M' + ex + ' ' + ey + ' L' + a[0] + ' ' + a[1] + '" stroke="' + LINE + '" stroke-width="4" fill="none"/><circle cx="' + a[0] + '" cy="' + a[1] + '" r="8" fill="' + LINE + '"/>', 'position:absolute;left:0;top:0;overflow:visible')));
      S.anim(n, 'pop', t, 0.4); S.anim(ln, 'draw', t + 0.1, 0.4); S.sfx(t, 'pop', 0.5);
    });
    if (tCut !== null && tCut >= 0) S.sfx(tCut, 'thud', 0.6);
    if (tChip !== null) S.sfx(tChip, 'pop', 0.6);
    if (tWire !== null) S.sfx(tWire, 'whoosh', 0.4);
    starts.forEach(function (t) { S.sfx(t, 'tick', 0.35); });

    S.every(function (lt) {
      var cutOn = tCut !== null && lt >= tCut, chipOn = tChip !== null && lt >= tChip;
      // motor cortex: glows and sparks once firing
      var fireK = tFire !== null ? K.clamp((lt - tFire) / 0.4, 0, 1) : 0;
      mc.setAttribute('stroke', fireK > 0 ? acc : '#E07D96');
      mc.setAttribute('stroke-width', (24 + 6 * fireK * (0.6 + 0.4 * Math.sin(lt * 9))).toFixed(1));
      spk.forEach(function (e, i) {
        if (!fireK) { e.setAttribute('opacity', 0); return; }
        var ph = (lt * 1.7 + i * 0.37) % 1, u = 0.08 + (i / 7) * 0.84, q = at(lut([[[600, 163], [592, 212], [575, 262], [560, 312]]]), u).p;
        var off = (i % 2 ? 1 : -1) * (22 + 26 * ph);
        e.setAttribute('transform', 'translate(' + (q[0] + off).toFixed(1) + ' ' + (q[1] - 8 * ph).toFixed(1) + ') scale(' + (0.4 + 0.8 * Math.sin(ph * Math.PI)).toFixed(2) + ')');
        e.setAttribute('opacity', (fireK * Math.sin(ph * Math.PI)).toFixed(2));
      });
      // break + dead road below it
      brk.setAttribute('opacity', cutOn ? Math.min(1, tCut < 0 ? 1 : (lt - tCut) / 0.3) : 0);
      deadEls.forEach(function (e) { e.setAttribute('stroke', cutOn ? DEAD : NERVE); });
      // chip
      if (chip) { var ck = chipOn ? K.E.back(K.clamp((lt - tChip) / 0.45, 0, 1)) : 0; chip.setAttribute('opacity', ck > 0 ? 1 : 0); chip.setAttribute('transform', 'translate(' + CHIP[0] + ' ' + CHIP[1] + ') scale(' + ck.toFixed(3) + ') translate(' + (-CHIP[0]) + ' ' + (-CHIP[1]) + ')'); }
      // pulses
      var lift = 0, shown = false, stopFlash = 0;
      starts.forEach(function (t0) {
        var k = (lt - t0) / TRAVEL;
        if (!chipOn && !cutOn && k > 1) { var a2 = lt - t0 - TRAVEL; if (a2 < 1.1) lift = Math.max(lift, Math.sin(Math.min(1, a2 / 1.1) * Math.PI)); }
        if (k < 0 || shown) return;
        var stopU = chipOn ? 0.03 : cutOn ? uBreak : 1, u = k * (chipOn ? 0.03 : 1);
        if (chipOn) { // signal goes up into the chip instead of down
          if (k > 1) return;
          var pp = [K.lerp(596, CHIP[0], k), K.lerp(196, CHIP[1], k)]; place(pp, 1 - Math.max(0, k - 0.8) * 5, []); shown = true; return;
        }
        if (u >= stopU) { if (cutOn && k - stopU < 0.35) stopFlash = Math.max(stopFlash, 1 - (k - stopU) / 0.35); return; }
        var q = at(T, u).p; if (u > uElbow) q = rot(q, ELBOW, -lift * 0.28);
        var tr = [1, 2, 3].map(function (j) { var uu = Math.max(0, u - j * 0.022), qq = at(T, uu).p; return uu > uElbow ? rot(qq, ELBOW, -lift * 0.28) : qq; });
        place(q, 1, tr); shown = true;
      });
      if (!shown) { pulse.setAttribute('opacity', 0); trail.forEach(function (e) { e.setAttribute('opacity', 0); }); }
      if (stopFlash > 0) { pulse.setAttribute('opacity', stopFlash.toFixed(2)); pulse.setAttribute('transform', 'translate(' + BREAK[0] + ' ' + BREAK[1] + ') scale(' + (1 + (1 - stopFlash) * 1.2).toFixed(2) + ')'); pulse.firstChild.setAttribute('fill', P.bad); }
      else pulse.firstChild.setAttribute('fill', NERVE);
      fore.setAttribute('transform', 'rotate(' + (-lift * 16).toFixed(2) + ' ' + ELBOW[0] + ' ' + ELBOW[1] + ')');
      mlines.setAttribute('opacity', (lift > 0.25 ? lift : 0).toFixed(2));
      // hand never moves while cut: show the X once a pulse has died at the break
      var xm = cutOn && !chipOn && starts.some(function (t0) { return lt > t0 + TRAVEL * uBreak; }) && p.noMove !== false;
      xmark.setAttribute('opacity', xm ? Math.min(1, (lt - (starts.filter(function (t0) { return lt > t0 + TRAVEL * uBreak; })[0] + TRAVEL * uBreak)) / 0.3) : 0);
      // laptop, arc, wireless dots, cursor
      if (pc) {
        var pk = tComp !== null ? K.clamp((lt - Math.min(tComp, tWire === null ? tComp : tWire) + 0.2) / 0.4, 0, 1) : 0;
        pc.setAttribute('opacity', pk.toFixed(2)); pc.setAttribute('transform', 'translate(0 ' + ((1 - pk) * 40).toFixed(1) + ')');
        var ak = tWire !== null ? K.clamp((lt - tWire) / 0.8, 0, 1) : 0;
        arc.setAttribute('opacity', ak > 0 ? 1 : 0); arc.style.strokeDashoffset = String(-lt * 60);
        arc.style.clipPath = 'none'; arc.setAttribute('stroke-dasharray', ak < 1 ? (AT.total * ak).toFixed(0) + ' ' + AT.total.toFixed(0) : '18 14');
        wdot.forEach(function (e, i) { if (ak < 1) { e.setAttribute('opacity', 0); return; } var u2 = ((lt - tWire - 0.8) * 0.9 + i / 3) % 1, q2 = at(AT, u2).p; e.setAttribute('cx', q2[0].toFixed(1)); e.setAttribute('cy', q2[1].toFixed(1)); e.setAttribute('opacity', Math.sin(u2 * Math.PI).toFixed(2)); });
        var ct = Math.max(0, lt - (tComp || 0)), sx = SCREEN[0], sy = SCREEN[1], sw = SCREEN[2], sh = SCREEN[3];
        var TG = [[0.78, 0.3], [0.25, 0.72], [0.7, 0.75], [0.3, 0.28]], seg = Math.floor(ct / 1.4) % 4, kk = K.E.io(Math.min(1, (ct % 1.4) / 0.9));
        var A = TG[(seg + 3) % 4], B = TG[seg];
        cur.setAttribute('cx', (sx + sw * K.lerp(A[0], B[0], ct > 0 ? kk : 0)).toFixed(1)); cur.setAttribute('cy', (sy + sh * K.lerp(A[1], B[1], ct > 0 ? kk : 0)).toFixed(1));
        tgt.setAttribute('cx', (sx + sw * B[0]).toFixed(1)); tgt.setAttribute('cy', (sy + sh * B[1]).toFixed(1));
      }
    });
    function place(q, op, tr) {
      pulse.setAttribute('opacity', op.toFixed(2)); pulse.setAttribute('transform', 'translate(' + q[0].toFixed(1) + ' ' + q[1].toFixed(1) + ')');
      trail.forEach(function (e, i) { if (!tr[i]) { e.setAttribute('opacity', 0); return; } e.setAttribute('cx', tr[i][0].toFixed(1)); e.setAttribute('cy', tr[i][1].toFixed(1)); e.setAttribute('opacity', (0.7 - i * 0.2).toFixed(2)); });
    }
    S.popZone = showPC ? { x: 860, y: 150, w: 420 } : { x: 1180, y: 900, w: 600 }; // keyword pops: under the arc / bottom right
  });
})();
