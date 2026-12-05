// f-split.js — SPLIT: the map stays on screen while the story plays beside it (v2 format, Dec 2026).
// @split {map: {...@netmap params}, story: {layout: "scene", ...params}, side: "left", ratio: 0.55, focus: [{side, at}]}
// Only one side is "lit" at a time: the other dims, so the eye always knows where to look.
// Auto focus: the map gets focus while it draws / grows / notes (its events), the story the rest of the time.
(function () {
  var K = Engine.Kit, el = K.el;

  function panel(S, box, inner, w) { // a sub-scene that draws into `box` but shares the parent's clock, tweens and sfx
    var q = Object.create(S);
    q.el = box;
    q.layers = {};
    ['bg', 'mid', 'fg'].forEach(function (k) { var l = el('div', 'layer L-' + k, w ? 'width:' + w + 'px' : ''); q.layers[k] = l; inner.appendChild(l); });
    q.add = function (parent, node) { (typeof parent === 'string' ? this.layers[parent] : parent).appendChild(node); return node; };
    q.camFn = null;
    return q;
  }

  Engine.layout('split', function (S, p, P) {
    var ratio = p.ratio || 0.55, mapLeft = (p.side || 'left') === 'left';
    var MW = Math.round(1920 * ratio), SW = 1920 - MW, GAP = 10;
    var mapBox = S.add('bg', el('div', '', 'position:absolute;top:0;height:1080px;overflow:hidden;' + (mapLeft ? 'left:0' : 'right:0') + ';width:' + MW + 'px;transition:none'));
    var stBox = S.add('bg', el('div', '', 'position:absolute;top:0;height:1080px;overflow:hidden;' + (mapLeft ? 'right:0' : 'left:0') + ';width:' + SW + 'px;background:#0D1620'));
    var mapInner = el('div', '', 'position:absolute;left:0;top:0;width:' + MW + 'px;height:1080px'); mapBox.appendChild(mapInner);
    // the story scene is authored in normal 1920 coordinates; its centre (x 960) sits in the middle of the panel
    var off = 960 - SW / 2 + (p.storyShift || 0);
    var stInner = el('div', '', 'position:absolute;top:0;left:' + (-off) + 'px;width:1920px;height:1080px'); stBox.appendChild(stInner);
    var M = panel(S, mapBox, mapInner, MW), St = panel(S, stBox, stInner);
    M.popZone = S.popZone; St.popZone = S.popZone;

    var mp = Object.assign({ legend: false, compass: false }, p.map || {}, { _w: MW });
    var nm = Engine.get('netmap');
    nm(M, mp, P);
    var sp = Object.assign({}, p.story || {}), sl = Engine.get(sp.layout || 'scene') || Engine.get('scene');
    delete sp.layout;
    sl(St, sp, P);
    S.camFn = function (lt) { if (St.camFn) St.camFn(lt); };

    // divider
    S.add('mid', el('div', '', 'position:absolute;top:0;height:1080px;width:' + GAP + 'px;left:' + ((mapLeft ? MW : SW) - GAP / 2) + 'px;background:' + (p.divider || '#F4EEE3') + ';box-shadow:0 0 24px rgba(0,0,0,.55);z-index:5'));
    // small panel tags help the viewer read the layout in the first second
    if (p.tags !== false) {
      var tg = function (txt, left, color) { var n = S.add('mid', el('div', 'k', 'position:absolute;bottom:40px;left:' + left + 'px;font-size:28px;letter-spacing:.06em;padding:8px 14px 3px;border-radius:6px;background:' + color + ';color:#13293D;z-index:6', K.esc(txt))); S.anim(n, 'fade', 0.3, 0.4); return n; };
      if (p.storyTag) tg(p.storyTag, (mapLeft ? MW : 0) + 40, '#FFC233');
    }

    // focus: dim the side that isn't speaking
    var spans = (nm.events ? nm.events(mp) : []);
    var manual = (p.focus || []).map(function (f, i) { return { side: f.side, t: S.at(f.at, i ? S.slot(i, p.focus.length, 0.1, 0.9) : 0) }; }).sort(function (a, b) { return a.t - b.t; });
    var want = function (lt) {
      if (manual.length) { var s = manual[0].side; manual.forEach(function (f) { if (lt >= f.t) s = f.side; }); return s; }
      for (var i = 0; i < spans.length; i++) if (lt >= spans[i][0] && lt <= spans[i][1]) return 'map';
      return 'story';
    };
    var level = { map: 1, story: 1 };
    var last = null;
    S.every(function (lt) {
      // deterministic smooth focus: average the wanted state over the last 0.35 s (seek-safe, no stored velocity)
      var m = 0, n = 6; for (var i = 0; i < n; i++) m += want(lt - 0.35 * i / (n - 1)) === 'map' ? 1 : 0; m /= n;
      var dimMap = 1 - 0.45 * (1 - m), dimStory = 1 - 0.45 * m;
      mapBox.style.filter = 'brightness(' + dimMap.toFixed(3) + ') saturate(' + (0.6 + 0.4 * dimMap).toFixed(3) + ')';
      stBox.style.filter = 'brightness(' + dimStory.toFixed(3) + ') saturate(' + (0.6 + 0.4 * dimStory).toFixed(3) + ')';
    });
    S.popZone = { x: (mapLeft ? MW : 0) + 60, y: 80, w: SW - 120 };
  });
})();
