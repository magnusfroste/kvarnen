/* ram.js – the shared frame of the series "Världens spel" (Skolappar).
   One file, identical in every board game of the series. It draws the board from the
   engine's geometry, turns taps into moves, lets Kotten think (ai.js), runs the tutorial
   ("Lär dig"), the two-player mode and the card "Var kommer spelet ifrån?".

   A move from an engine is { path: [point, ...], steps: [[event, ...], ...], takes }:
   path[i] is the point the player taps as the i-th tap, steps[i] what happens on the board
   at that tap ({t:'place', at, who}, {t:'move', from, to}, {t:'take', at}). The frame never
   needs to know the rules: it narrows the legal moves tap by tap.

   VARLDEN.start(cfg) – cfg is written in each game's app.js. */
(function () {
  'use strict';

  var SVGNS = 'http://www.w3.org/2000/svg';
  var errs = window.__errs = window.__errs || [];
  window.addEventListener('error', function (e) { errs.push(String(e.message || e)); });
  window.addEventListener('unhandledrejection', function (e) { errs.push(String(e.reason || e)); });

  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, parent, text) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function sel(tag, attrs, parent) {
    var e = document.createElementNS(SVGNS, tag);
    if (attrs) for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function ljud(n) { try { if (window.__sma) window.__sma(n); } catch (e) { /* tyst */ } }
  function rapport(namn, v) { try { if (window.skolappar && window.skolappar.event) window.skolappar.event(namn, v); } catch (e) { /* valfritt */ } }

  /* ------------------------------------------------------------------ */
  var cfg, E, geo;
  var G = {
    screen: 'start', mode: null, level: 'snall', s: null,
    cands: [], prefix: [], disp: null, ids: null, nextId: 1,
    busy: false, over: null, last: null, fast: false,
    tut: null, games: 0, factIx: 0, rotated: false, gen: 0
  };
  var svg, gLines, gMarks, gPieces, gHints, pieceEls = {};

  function namn(p) {
    if (G.mode === 'tva') return cfg.namn[p];
    return p === 1 ? 'Du' : 'Kotten';
  }
  function pjasOrd(n) { return n === 1 ? cfg.ord.en : cfg.ord.flera; }

  /* ---------------- dubbeltryck ----------------
     Ett andra tryck på samma punkt (eller samma ställe utanför brädet) inom 450 ms räknas inte:
     en sten som lyfts och genast släpps, ett drag som görs två gånger, en knapp som dyker upp
     under fingret. Tryck på brädet medan Kotten drar räknas inte heller. När brädet eller en
     ruta ändras av sig själv (Kotten har dragit, slutrutan kommer, brädet vänds) räknas inga
     tryck alls på 450 ms – sparr(). */
  var SPARR = 450, sparrTill = 0, senastTryck = null, stoppaKlick = false;
  function sparr(ms) { sparrTill = Date.now() + (ms || SPARR); }
  document.addEventListener('pointerdown', function (e) {
    var t = e.target && e.target.closest && e.target.closest('button, #brade');
    if (!t) return;
    var nu = Date.now(), punkt = t.id === 'brade' ? punktVid(e) : null, f = senastTryck;
    var igen = f && nu - f.t < SPARR && (punkt !== null && f.punkt !== null ? punkt === f.punkt :
      Math.abs(e.clientX - f.x) < 40 && Math.abs(e.clientY - f.y) < 40);
    if (nu < sparrTill || igen || (G.busy && punkt !== null)) {
      stoppaKlick = true;
      e.stopImmediatePropagation(); e.preventDefault();
      return;
    }
    stoppaKlick = false;
    senastTryck = { t: nu, x: e.clientX, y: e.clientY, punkt: punkt };
  }, true);
  document.addEventListener('click', function (e) {
    var stopp = stoppaKlick;
    stoppaKlick = false;
    if (stopp && e.detail) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);

  /* ---------------- screens ---------------- */
  function visa(id) {
    var vs = document.querySelectorAll('.vy');
    for (var i = 0; i < vs.length; i++) vs[i].classList.toggle('aktiv', vs[i].id === 'vy-' + id);
    G.screen = id;
    if (id === 'spel') { anpassa(); }
    var v = $('vy-' + id); if (v) v.scrollTop = 0;
  }
  function stangRutor() {
    var r = document.querySelectorAll('.ruta');
    for (var i = 0; i < r.length; i++) r[i].hidden = true;
  }

  /* ---------------- board drawing ---------------- */
  function bygg() {
    var plats = $('bradplats');
    svg = sel('svg', { id: 'brade', role: 'img', 'aria-label': 'Spelbrädet' }, plats);
    var defs = sel('defs', null, svg);
    var gl = sel('radialGradient', { id: 'g-ljus', cx: '38%', cy: '32%', r: '70%' }, defs);
    sel('stop', { offset: '0%', 'stop-color': cfg.farg.ljus[0] }, gl);
    sel('stop', { offset: '100%', 'stop-color': cfg.farg.ljus[1] }, gl);
    var gm = sel('radialGradient', { id: 'g-mork', cx: '38%', cy: '32%', r: '70%' }, defs);
    sel('stop', { offset: '0%', 'stop-color': cfg.farg.mork[0] }, gm);
    sel('stop', { offset: '100%', 'stop-color': cfg.farg.mork[1] }, gm);
    var gb = sel('linearGradient', { id: 'g-brade', x1: '0', y1: '0', x2: '1', y2: '1' }, defs);
    sel('stop', { offset: '0%', 'stop-color': cfg.farg.brade[0] }, gb);
    sel('stop', { offset: '100%', 'stop-color': cfg.farg.brade[1] }, gb);
    sel('rect', { id: 'brade-bg', rx: '0.35', fill: 'url(#g-brade)' }, svg);
    if (cfg.farg.ytmonster) sel('rect', { id: 'brade-yta', rx: '0.35', fill: 'none' }, svg);
    gLines = sel('g', { class: 'linjer' }, svg);
    gMarks = sel('g', { class: 'markeringar' }, svg);
    gPieces = sel('g', { class: 'pjaser' }, svg);
    gHints = sel('g', { class: 'mal' }, svg);
    svg.addEventListener('pointerdown', tryck);
    ritaLinjer();
  }

  function xy(i) {
    var p = geo.points[i];
    if (!G.rotated) return [p[0], p[1]];
    return [geo.h - p[1], p[0]];
  }

  function ritaLinjer() {
    var w = G.rotated ? geo.h : geo.w, h = G.rotated ? geo.w : geo.h, m = 0.62;
    svg.setAttribute('viewBox', (-m) + ' ' + (-m) + ' ' + (w + 2 * m) + ' ' + (h + 2 * m));
    var bg = $('brade-bg');
    bg.setAttribute('x', -m + 0.08); bg.setAttribute('y', -m + 0.08);
    bg.setAttribute('width', w + 2 * m - 0.16); bg.setAttribute('height', h + 2 * m - 0.16);
    while (gLines.firstChild) gLines.removeChild(gLines.firstChild);
    for (var i = 0; i < geo.lines.length; i++) {
      var a = xy(geo.lines[i][0]), b = xy(geo.lines[i][1]);
      sel('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1] }, gLines);
    }
    for (var j = 0; j < geo.points.length; j++) {
      var c = xy(j);
      sel('circle', { cx: c[0], cy: c[1], r: 0.09, class: 'punkt' }, gLines);
    }
    for (var id in pieceEls) placeraEl(pieceEls[id]);
  }

  /* Portrait: the board takes the room it needs and the column is centred; landscape: the
     board fills its cell. A wide board (Fanorona) stands up when the cell is tall. */
  function anpassa() {
    if (!svg || G.screen !== 'spel') return;
    var plats = $('bradplats'), kropp = plats.parentNode;
    plats.style.height = ''; kropp.style.gridTemplateRows = ''; kropp.style.alignContent = '';
    var r = plats.getBoundingClientRect();
    if (!r.width || !r.height) return;
    /* stand the board up only when that makes it clearly bigger */
    var bw = geo.w + 1.24, bh = geo.h + 1.24;
    var rot = !!geo.rotateInPortrait && Math.min(r.width / bh, r.height / bw) > 1.15 * Math.min(r.width / bw, r.height / bh);
    if (rot !== G.rotated) { G.rotated = rot; ritaLinjer(); ritaAllt(); sparr(); }
    var land = window.matchMedia && window.matchMedia('(min-aspect-ratio: 1/1)').matches;
    if (land) return;
    var vb = svg.viewBox.baseVal, asp = vb.width / vb.height;
    var h = Math.floor(Math.min(r.height, r.width / asp));
    plats.style.height = h + 'px';
    kropp.style.gridTemplateRows = 'auto auto auto auto';
    kropp.style.alignContent = 'center';
  }

  function placeraEl(e) {
    var c = xy(e.__at);
    e.style.transform = 'translate(' + c[0] + 'px,' + c[1] + 'px)';
  }

  function nyPjas(at, who) {
    var g = sel('g', { class: 'pjas ' + (who === 1 ? 'ljus' : 'mork') }, gPieces);
    sel('circle', { r: 0.34, cx: 0.03, cy: 0.05, class: 'skugga' }, g);
    sel('circle', { r: 0.33, fill: who === 1 ? 'url(#g-ljus)' : 'url(#g-mork)', class: 'kropp' }, g);
    sel('circle', { r: 0.2, class: 'ring' }, g);
    g.__at = at; g.__id = G.nextId++;
    g.style.transition = 'none';
    placeraEl(g);
    pieceEls[g.__id] = g;
    return g;
  }

  /* rebuild pieces from G.disp without animation */
  function nollstallPjaser() {
    for (var id in pieceEls) pieceEls[id].remove();
    pieceEls = {};
    G.ids = [];
    for (var i = 0; i < G.disp.length; i++) {
      G.ids[i] = 0;
      if (G.disp[i]) G.ids[i] = nyPjas(i, G.disp[i]).__id;
    }
  }

  function tid(ms) { return G.fast ? 0 : ms; }

  function handelse(ev) {
    if (ev.t === 'place') {
      G.disp[ev.at] = ev.who;
      var g = nyPjas(ev.at, ev.who);
      G.ids[ev.at] = g.__id;
      g.classList.add('ny');
      ljud('plats');
    } else if (ev.t === 'move') {
      var e = pieceEls[G.ids[ev.from]];
      G.disp[ev.to] = G.disp[ev.from]; G.disp[ev.from] = 0;
      G.ids[ev.to] = G.ids[ev.from]; G.ids[ev.from] = 0;
      if (e) {
        e.style.transition = G.fast ? 'none' : '';
        e.__at = ev.to; placeraEl(e);
      }
      ljud('plats');
    } else if (ev.t === 'take') {
      var t = pieceEls[G.ids[ev.at]];
      G.disp[ev.at] = 0; G.ids[ev.at] = 0;
      if (t) {
        delete pieceEls[t.__id];
        t.classList.add('bort');
        setTimeout(function () { t.remove(); }, tid(380));
      }
      ljud('plock');
    }
  }

  function ritaMarkeringar() {
    while (gMarks.firstChild) gMarks.removeChild(gMarks.firstChild);
    while (gHints.firstChild) gHints.removeChild(gHints.firstChild);
    var i;
    if (G.last) {
      for (i = 0; i < G.last.length; i++) {
        var c = xy(G.last[i]);
        sel('circle', { cx: c[0], cy: c[1], r: 0.42, class: 'senast' }, gMarks);
      }
    }
    if (G.tut && G.tut.hint && !G.prefix.length) {
      for (i = 0; i < G.tut.hint.length; i++) {
        var h = xy(G.tut.hint[i]);
        sel('circle', { cx: h[0], cy: h[1], r: 0.46, class: 'tips' }, gMarks);
      }
    }
    if (G.prefix.length) {
      var p0 = xy(G.prefix[G.prefix.length - 1]);
      if (G.disp[G.prefix[G.prefix.length - 1]]) sel('circle', { cx: p0[0], cy: p0[1], r: 0.43, class: 'vald' }, gMarks);
    }
    var mine = minTur();
    if (!mine || G.busy || G.over) return;
    var nx = nastaKlick();
    for (var p in nx) {
      var q = xy(+p), kind = nx[p];
      if (kind === 'dest' && G.prefix.length === 0) continue; /* placing: every empty point, no dots */
      if (kind === 'dest') sel('circle', { cx: q[0], cy: q[1], r: 0.15, class: 'mal-dest' }, gHints);
      else if (kind === 'take') sel('circle', { cx: q[0], cy: q[1], r: 0.42, class: 'mal-ta' }, gHints);
      else if (kind === 'choose') sel('circle', { cx: q[0], cy: q[1], r: 0.42, class: 'mal-valj' }, gHints);
      else if (kind === 'select' && G.prefix.length === 0 && cfg.visaValbara) sel('circle', { cx: q[0], cy: q[1], r: 0.4, class: 'mal-valbar' }, gHints);
    }
  }

  function ritaAllt() {
    if (!G.disp) return;
    nollstallPjaser();
    ritaMarkeringar();
  }

  /* what the next tap can be: {point: kind} */
  function nastaKlick() {
    var k = G.prefix.length, out = {};
    for (var i = 0; i < G.cands.length; i++) {
      var m = G.cands[i];
      if (m.path.length > k) out[m.path[k]] = E.kind(m, k, G.disp);
    }
    return out;
  }

  /* ---------------- turns ---------------- */
  function minTur() {
    if (!G.s || G.over) return false;
    if (G.mode === 'tva') return true;
    return G.s.turn === 1;
  }

  function nyttLage(s) {
    G.s = s;
    G.disp = s.board.slice();
    G.prefix = [];
    G.alla = E.legal(s); G.cands = G.alla.slice();
    nollstallPjaser();
  }

  function startaSpel(mode, level) {
    G.gen++;
    stangRutor();
    G.mode = mode; G.level = level || G.level; G.over = null; G.last = null; G.tut = null; G.busy = false;
    $('lektion-knappar').hidden = true;
    visa('spel');
    $('spel-rubrik').textContent = mode === 'tva' ? 'Två spelare' : 'Mot Kotten · ' + nivaNamn(G.level);
    nyttLage(E.initial());
    efterDrag();
  }

  function nivaNamn(l) { return { snall: 'Snäll', klurig: 'Klurig', mastare: 'Mästare' }[l] || l; }

  function efterDrag() {
    var r = E.result(G.s);
    uppdateraPanel();
    if (r.over) { slut(r); return; }
    if (G.tut) { ritaMarkeringar(); return; }
    if (G.mode === 'kotten' && G.s.turn === 2) {
      G.busy = true;
      prata(cfg.text.kottenTanker || 'Hmm … jag tänker.', 'tanker');
      ritaMarkeringar();
      var gen = G.gen;
      setTimeout(function () { if (gen === G.gen) kottenDrar(); }, tid(550));
    } else {
      prata(uppmaning(), '');
      ritaMarkeringar();
    }
  }

  function uppmaning() {
    var base = E.describe(G.s, G.prefix, G.cands, G.disp);
    if (G.mode === 'tva') return namn(G.s.turn) + 'a ' + cfg.ord.flera + 's tur. ' + base;
    return base;
  }

  function kottenDrar() {
    var m;
    try { m = window.KOTTEN_AI.choose(E, G.s, G.level); } catch (e) { errs.push(String(e && e.message || e)); }
    if (!m) { G.busy = false; efterDrag(); return; }
    spelaDrag(m, function () {
      var sagt = m.takes ? (cfg.text.kottenTog || 'Jag tog en!') : (cfg.text.dinTur || 'Din tur!');
      G.busy = false;
      sparr();
      efterDrag();
      if (!G.over && m.takes) prata(sagt + ' ' + uppmaning(), '');
    });
  }

  /* play all steps of a move with small pauses, then commit */
  function spelaDrag(m, klar) {
    var gen = G.gen;
    G.busy = true;
    G.disp = G.s.board.slice();
    nollstallPjaser();
    G.prefix = [];
    ritaMarkeringar();
    var i = 0;
    function steg() {
      if (gen !== G.gen) return;   /* ett nytt spel har börjat */
      if (i >= m.steps.length) {
        G.last = lastOf(m);
        G.s = E.apply(G.s, m);
        G.alla = E.legal(G.s); G.cands = G.alla.slice();
        G.disp = G.s.board.slice();
        G.busy = false;
        ritaAllt();
        klar();
        return;
      }
      var evs = m.steps[i++];
      for (var k = 0; k < evs.length; k++) handelse(evs[k]);
      setTimeout(steg, evs.length ? tid(380) : tid(120));
    }
    steg();
  }

  function lastOf(m) {
    var out = [];
    for (var i = 0; i < m.steps.length; i++) for (var k = 0; k < m.steps[i].length; k++) {
      var ev = m.steps[i][k];
      if (ev.t === 'place') out.push(ev.at);
      if (ev.t === 'move') { if (!out.length) out.push(ev.from); out.push(ev.to); }
    }
    return out;
  }

  /* the human's move is complete */
  function genomfor(m) {
    G.last = lastOf(m);
    var fore = G.s;
    G.s = E.apply(G.s, m);
    G.alla = E.legal(G.s); G.cands = G.alla.slice();
    G.prefix = [];
    $('klar').hidden = true;
    G.disp = G.s.board.slice();
    if (G.tut) { lektionKoll(m, fore); return; }
    var gen = G.gen;
    setTimeout(function () { if (gen === G.gen) { ritaAllt(); efterDrag(); } }, tid(260));
  }

  /* ---------------- taps ---------------- */
  /* A tap is for the nearest point within half a step of the board (0.5) or TRYCK_PX on the
     screen, whichever is larger: a child's fingertip needs about 44 px even where the points sit
     closer (Fanorona on a phone). The nearest point wins, so two points never share a spot and a
     tap between two points never goes to a third one further away. */
  var TRYCK_PX = 24;
  function punktVid(ev) {
    var pt = svg.createSVGPoint();
    pt.x = ev.clientX; pt.y = ev.clientY;
    var ctm = svg.getScreenCTM();
    if (!ctm) return -1;
    var p = pt.matrixTransform(ctm.inverse());
    var r = Math.max(0.5, TRYCK_PX / (Math.sqrt(ctm.a * ctm.a + ctm.b * ctm.b) || 1));
    var best = -1, bd = r * r;
    for (var i = 0; i < geo.points.length; i++) {
      var c = xy(i), dx = c[0] - p.x, dy = c[1] - p.y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  function tryck(ev) {
    ev.preventDefault();
    var p = punktVid(ev);
    if (p >= 0) klick(p);
  }

  function klick(p) {
    if (G.screen !== 'spel' || G.busy || !minTur()) return false;
    var k = G.prefix.length;
    var next = G.cands.filter(function (m) { return m.path.length > k && m.path[k] === p && same(m.path, G.prefix, k); });
    if (!next.length) {
      /* only a piece is lifted: tap it again to put it down, or lift another */
      if (k > 0 && oforandrad()) {
        var again = p === G.prefix[0];
        G.prefix = []; G.cands = G.alla.slice(); $('klar').hidden = true;
        if (again) { ljud('plock'); prata(uppmaning(), ''); ritaMarkeringar(); return true; }
        if (G.cands.some(function (m) { return m.path[0] === p; })) return klick(p);
      }
      ljud('pet');
      var why = E.why ? E.why(G.s, p, G.prefix, G.disp) : '';
      prata(why || cfg.text.inteDar || 'Där går det inte.', 'fel');
      skaka(p);
      return false;
    }
    G.prefix.push(p);
    var steps = next[0].steps[k] || [];
    for (var i = 0; i < steps.length; i++) handelse(steps[i]);
    if (!steps.length) ljud('plock');
    G.cands = G.cands.filter(function (m) { return m.path.length >= G.prefix.length && same(m.path, G.prefix, G.prefix.length); });
    var hela = G.cands.filter(function (m) { return m.path.length === G.prefix.length; });
    var langre = G.cands.filter(function (m) { return m.path.length > G.prefix.length; });
    if (hela.length && !langre.length) { genomfor(hela[0]); return true; }
    $('klar').hidden = !hela.length;
    prata(uppmaning(), '');
    ritaMarkeringar();
    return true;
  }

  /* no events have happened yet on the board in this turn (only a selection) */
  function oforandrad() {
    for (var i = 0; i < G.disp.length; i++) if (G.disp[i] !== G.s.board[i]) return false;
    return true;
  }

  function same(a, b, n) { for (var i = 0; i < n; i++) if (a[i] !== b[i]) return false; return true; }

  function klarHar() {
    var hela = G.cands.filter(function (m) { return m.path.length === G.prefix.length; });
    if (hela.length) genomfor(hela[0]);
  }

  function skaka(p) {
    var id = G.ids[p];
    var e = id && pieceEls[id];
    var c = xy(p);
    var r = sel('circle', { cx: c[0], cy: c[1], r: 0.4, class: 'nej' }, gMarks);
    setTimeout(function () { r.remove(); }, tid(500));
    if (e) { e.classList.add('skaka'); setTimeout(function () { e.classList.remove('skaka'); }, tid(400)); }
  }

  /* ---------------- talk and panel ---------------- */
  function prata(t, mood) {
    var b = $('bubbla');
    b.textContent = t;
    b.className = 'bubbla' + (mood ? ' ' + mood : '');
    $('kotten-spel').classList.toggle('tanker', mood === 'tanker');
  }

  function uppdateraPanel() {
    for (var p = 1; p <= 2; p++) {
      var chip = $('spelare-' + p);
      chip.querySelector('.namn').textContent = namn(p);
      chip.querySelector('.info').textContent = E.count(G.s, p);
      chip.classList.toggle('pa-tur', !G.over && G.s.turn === p);
    }
  }

  /* ---------------- end of game ---------------- */
  function slut(r) {
    G.over = r;
    G.busy = false;
    G.games++;
    uppdateraPanel();
    ritaMarkeringar();
    var rubrik, text;
    if (r.winner === 0) { rubrik = 'Oavgjort!'; text = r.reason || 'Ingen vann den här gången.'; }
    else if (G.mode === 'tva') { rubrik = cfg.namn[r.winner] + 'a ' + cfg.ord.flera + ' vann!'; text = r.reason || ''; }
    else if (r.winner === 1) { rubrik = 'Du vann!'; text = (r.reason ? r.reason + ' ' : '') + 'Kotten bugar: bra spelat!'; ljud('stjarna'); }
    else { rubrik = 'Kotten vann den här gången.'; text = (r.reason ? r.reason + ' ' : '') + 'Vill du försöka igen?' + (G.level !== 'snall' ? ' Prova en snällare Kotten om det var svårt.' : ''); }
    rapport('round', G.mode === 'kotten' ? (r.winner === 1 ? 1 : 0) : 1);
    prata(rubrik, r.winner === 1 || G.mode === 'tva' ? 'glad' : '');
    $('slut-rubrik').textContent = rubrik;
    $('slut-text').textContent = text;
    var f = cfg.ursprung.fakta[G.factIx++ % cfg.ursprung.fakta.length];
    $('slut-fakta').textContent = f.text;
    var gen = G.gen;
    setTimeout(function () { if (gen === G.gen) { $('slut').hidden = false; sparr(); } }, tid(700));
  }

  /* ---------------- tutorial ---------------- */
  function startaLektion(i) {
    G.gen++;
    stangRutor();
    G.mode = 'lar'; G.over = null; G.last = null; G.busy = false;
    visa('spel');
    $('spel-rubrik').textContent = 'Lär dig';
    var steg = cfg.lektion[i];
    G.tut = { i: i, n: cfg.lektion.length, hint: steg.hint || null, done: false, tries: 0 };
    nyttLage(steg.lage());
    $('lektion-knappar').hidden = false;
    $('nasta').hidden = true; $('igen').hidden = true; $('klar').hidden = true;
    $('lektion-steg').textContent = 'Steg ' + (i + 1) + ' av ' + cfg.lektion.length;
    uppdateraPanel();
    prata(steg.text, '');
    ritaMarkeringar();
  }

  function lektionKoll(m, fore) {
    var steg = cfg.lektion[G.tut.i];
    ritaAllt();
    uppdateraPanel();
    var ok = false;
    try { ok = steg.mal(m, G.s, fore); } catch (e) { errs.push(String(e.message || e)); }
    G.tut.hint = null;
    if (ok) {
      G.tut.done = true;
      ljud('stjarna');
      G.over = { lektion: true };
      prata(steg.bra || 'Bra!', 'glad');
      ritaMarkeringar();
      $('nasta').hidden = false;
      $('nasta').textContent = G.tut.i + 1 < cfg.lektion.length ? 'Nästa' : 'Klart! Spela mot Kotten';
      $('igen').hidden = true;
    } else {
      G.tut.tries++;
      G.over = { lektion: true };
      prata(steg.fel || 'Inte riktigt. Försök igen!', 'fel');
      ritaMarkeringar();
      $('igen').hidden = false;
    }
  }

  function nastaLektion() {
    if (!G.tut) return;
    if (G.tut.i + 1 < cfg.lektion.length) startaLektion(G.tut.i + 1);
    else { G.tut = null; valjNiva(); }
  }

  /* ---------------- level choice ---------------- */
  function valjNiva() {
    stangRutor();
    $('niva').hidden = false;
  }

  /* ---------------- origin card ---------------- */
  function byggUrsprung() {
    var u = cfg.ursprung, v = $('ursprung-innehall');
    var karta = el('figure', { class: 'karta-ram' }, v);
    karta.appendChild(VARLDEN_KARTA.rita(u.plats, u.platsNamn));
    var km = VARLDEN_KARTA.avstand(u.plats);
    var mil = Math.round(km / 100) * 10;
    var cap = el('figcaption', null, karta);
    el('b', null, cap, u.platsNamn);
    el('span', null, cap, ' · ' + u.varldsdel + ' · ungefär ' + mil + ' mil (' + (Math.round(km / 100) * 100).toLocaleString('sv-SE') + ' km) från Stockholm');

    var tl = el('section', { class: 'kort' }, v);
    el('h3', null, tl, 'Tidslinjen');
    tl.appendChild(VARLDEN_KARTA.tidslinje(u.ar, u.arOsakert));
    el('p', null, tl, u.tidText);

    if (u.osakert) {
      var b = el('section', { class: 'kort osakert' }, v);
      el('span', { class: 'bricka' }, b, 'Vi vet inte säkert');
      el('p', null, b, u.osakert);
    }

    var vd = el('section', { class: 'kort' }, v);
    el('h3', null, vd, 'Visste du?');
    var ul = el('ul', null, vd);
    for (var i = 0; i < u.fakta.length; i++) el('li', null, ul, u.fakta[i].text);

    var ord = el('section', { class: 'kort ord' }, v);
    el('h3', null, ord, 'Ett ord på originalspråket');
    var w = el('p', { class: 'ordet', lang: u.ord.lang }, ord, u.ord.ord);
    if (u.ord.skrift) { el('span', { class: 'skrift', lang: u.ord.lang, dir: 'auto' }, w, ' ' + u.ord.skrift); }
    el('p', null, ord, u.ord.forklaring);
    if (u.ord.uttal) el('p', { class: 'uttal' }, ord, 'Uttal ungefär: ' + u.ord.uttal);

    var fam = el('section', { class: 'kort slakt' }, v);
    el('h3', null, fam, 'Släktträdet');
    el('p', null, fam, u.slakt);

    var k = el('p', { class: 'kallor' }, v);
    k.appendChild(document.createTextNode('Källor och mer för vuxna finns på '));
    el('a', { href: 'larare.html#kultur' }, k, 'lärarsidan');
    k.appendChild(document.createTextNode('.'));
  }

  /* ---------------- build the DOM ---------------- */
  function byggSpelvy() {
    var v = $('vy-spel');
    v.innerHTML =
      '<header class="spel-topp">' +
      '<button class="tillbaka" id="till-meny" aria-label="Till menyn">‹ Meny</button>' +
      '<h2 id="spel-rubrik"></h2>' +
      '<button class="liten" id="borja-om">Börja om</button>' +
      '</header>' +
      '<div class="spel-kropp">' +
      '<div class="bradplats" id="bradplats"></div>' +
      '<aside class="panel">' +
      '<div class="kotten-rad"><canvas id="kotten-spel" width="160" height="160" aria-hidden="true"></canvas>' +
      '<p class="bubbla" id="bubbla" aria-live="polite"></p></div>' +
      '<div class="spelare">' +
      '<div class="chip" id="spelare-1"><span class="sten ljus"></span><span class="namn"></span><span class="info"></span></div>' +
      '<div class="chip" id="spelare-2"><span class="sten mork"></span><span class="namn"></span><span class="info"></span></div>' +
      '</div>' +
      '<div class="knappar">' +
      '<button class="stor gul" id="klar" hidden>Klar – sluta här</button>' +
      '<div id="lektion-knappar" hidden><span id="lektion-steg"></span>' +
      '<button class="stor" id="igen" hidden>Försök igen</button>' +
      '<button class="stor gron" id="nasta" hidden>Nästa</button></div>' +
      '</div>' +
      '</aside></div>';

    var app = $('app');
    var slutR = el('div', { class: 'ruta', id: 'slut', hidden: '' }, app);
    slutR.innerHTML = '<div class="ruta-inner" role="dialog" aria-modal="true" aria-labelledby="slut-rubrik">' +
      '<h2 id="slut-rubrik"></h2><p id="slut-text"></p>' +
      '<div class="visste"><b>Visste du?</b> <span id="slut-fakta"></span></div>' +
      '<div class="rad"><button class="stor gron" id="slut-igen">Spela igen</button>' +
      '<button class="stor" id="slut-ursprung">Var kommer spelet ifrån?</button>' +
      '<button class="stor" id="slut-meny">Till menyn</button></div></div>';

    var nivaR = el('div', { class: 'ruta', id: 'niva', hidden: '' }, app);
    var h = '<div class="ruta-inner" role="dialog" aria-modal="true" aria-labelledby="niva-rubrik">' +
      '<h2 id="niva-rubrik">Hur klurig ska Kotten vara?</h2><div class="nivaer">';
    var besk = { snall: 'Kotten tänker ett drag och gör ibland misstag.', klurig: 'Kotten ser ditt svar på sitt drag.', mastare: 'Kotten tänker länge. Svårt!' };
    for (var i = 0; i < cfg.nivaer.length; i++) {
      var l = cfg.nivaer[i];
      h += '<button class="stor niva-knapp" data-niva="' + l + '"><b>' + nivaNamn(l) + '</b><span>' + besk[l] + '</span></button>';
    }
    h += '</div><p class="liten-text">Du har de ljusa ' + cfg.ord.flera + 'na och börjar.</p><button class="stor" id="niva-stang">Tillbaka</button></div>';
    nivaR.innerHTML = h;

    $('till-meny').onclick = function () { ljud('knapp'); G.gen++; G.tut = null; G.busy = false; stangRutor(); visa('start'); };
    $('borja-om').onclick = function () {
      ljud('knapp');
      if (G.busy) return;
      if (G.tut) startaLektion(G.tut.i); else startaSpel(G.mode, G.level);
    };
    $('klar').onclick = function () { ljud('knapp'); klarHar(); };
    $('nasta').onclick = function () { ljud('knapp'); nastaLektion(); };
    $('igen').onclick = function () { ljud('knapp'); startaLektion(G.tut.i); };
    $('slut-igen').onclick = function () { ljud('knapp'); startaSpel(G.mode, G.level); };
    $('slut-meny').onclick = function () { ljud('knapp'); stangRutor(); visa('start'); };
    $('slut-ursprung').onclick = function () { ljud('knapp'); stangRutor(); visa('ursprung'); };
    $('niva-stang').onclick = function () { ljud('knapp'); stangRutor(); if (G.screen !== 'start') visa('start'); };
    var nk = nivaR.querySelectorAll('.niva-knapp');
    for (var j = 0; j < nk.length; j++) nk[j].onclick = function () { ljud('knapp'); startaSpel('kotten', this.getAttribute('data-niva')); };
  }

  function kopplaMeny() {
    var bs = document.querySelectorAll('[data-g]');
    for (var i = 0; i < bs.length; i++) bs[i].onclick = function () {
      ljud('knapp');
      var g = this.getAttribute('data-g');
      if (g === 'lar') startaLektion(0);
      else if (g === 'kotten') valjNiva();
      else if (g === 'tva') startaSpel('tva');
      else if (g === 'ursprung') visa('ursprung');
      else if (g === 'start') visa('start');
    };
  }

  function ritaKotten() {
    var cs = document.querySelectorAll('canvas.kotten');
    var c2 = $('kotten-spel');
    var all = Array.prototype.slice.call(cs);
    if (c2) all.push(c2);
    all.forEach(function (c) {
      var x = c.getContext('2d');
      x.clearRect(0, 0, c.width, c.height);
      if (window.KOTTEN) window.KOTTEN.draw(x, c.width / 2, c.height / 2, c.width * 0.96);
    });
  }

  /* a small picture of the board for the start screen: wood or stone, lines and pieces */
  function ritaStartbild() {
    var box = $('start-bild');
    if (!box || !cfg.bild) return;
    var w = geo.w, h = geo.h, m = 0.62;
    var sv = sel('svg', { viewBox: (-m) + ' ' + (-m) + ' ' + (w + 2 * m) + ' ' + (h + 2 * m), role: 'img', 'aria-label': 'Ett spelbräde med pjäser' }, box);
    var defs = sel('defs', null, sv);
    [['sb-ljus', cfg.farg.ljus], ['sb-mork', cfg.farg.mork]].forEach(function (d) {
      var g = sel('radialGradient', { id: d[0], cx: '38%', cy: '32%', r: '70%' }, defs);
      sel('stop', { offset: '0%', 'stop-color': d[1][0] }, g);
      sel('stop', { offset: '100%', 'stop-color': d[1][1] }, g);
    });
    var gb = sel('linearGradient', { id: 'sb-brade', x1: '0', y1: '0', x2: '1', y2: '1' }, defs);
    sel('stop', { offset: '0%', 'stop-color': cfg.farg.brade[0] }, gb);
    sel('stop', { offset: '100%', 'stop-color': cfg.farg.brade[1] }, gb);
    sel('rect', { x: -m + 0.08, y: -m + 0.08, width: w + 2 * m - 0.16, height: h + 2 * m - 0.16, rx: 0.35, fill: 'url(#sb-brade)' }, sv);
    var gl = sel('g', { class: 'linjer' }, sv);
    geo.lines.forEach(function (l) {
      var a = geo.points[l[0]], b = geo.points[l[1]];
      sel('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1] }, gl);
    });
    cfg.bild.forEach(function (pc) {
      var p = geo.points[pc[0]];
      sel('circle', { cx: p[0] + 0.03, cy: p[1] + 0.05, r: 0.34, fill: 'rgb(0 0 0 / 24%)' }, sv);
      sel('circle', { cx: p[0], cy: p[1], r: 0.33, fill: pc[1] === 1 ? 'url(#sb-ljus)' : 'url(#sb-mork)', stroke: 'rgb(0 0 0 / 38%)', 'stroke-width': 0.03 }, sv);
    });
  }

  /* ---------------- start ---------------- */
  function start(c) {
    cfg = c; E = c.motor; geo = E.geo;
    cfg.text = cfg.text || {};
    byggSpelvy();
    bygg();
    byggUrsprung();
    ritaStartbild();
    kopplaMeny();
    ritaKotten();
    setTimeout(ritaKotten, 600);
    window.addEventListener('resize', function () { anpassa(); });
    if (window.ResizeObserver) new ResizeObserver(function () { anpassa(); }).observe($('vy-spel'));
    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
    window[cfg.hook] = krok();
  }

  /* ---------------- test hook ---------------- */
  function krok() {
    return {
      start: function (mode, level) {
        if (mode === 'lar') startaLektion(level || 0); else startaSpel(mode || 'kotten', level || 'snall');
        return this.state();
      },
      fast: function (on) { G.fast = on !== false; return G.fast; },
      state: function () {
        var r = G.s ? E.result(G.s) : null;
        return {
          screen: G.screen, mode: G.mode, level: G.level,
          turn: G.s && G.s.turn, board: G.s && G.s.board.slice(), disp: G.disp && G.disp.slice(),
          info: G.s && E.info ? E.info(G.s) : null,
          prefix: G.prefix.slice(), busy: G.busy,
          over: !!(r && r.over), winner: r && r.over ? r.winner : null, reason: r && r.reason,
          bubbla: $('bubbla') && $('bubbla').textContent,
          endShown: !$('slut').hidden,
          tut: G.tut ? { i: G.tut.i, n: G.tut.n, done: G.tut.done } : null,
          rotated: G.rotated,
          errs: errs.slice()
        };
      },
      legal: function () { return G.cands.map(function (m) { return m.path.slice(); }); },
      click: function (p) { return klick(p); },
      /* the point a tap at (x, y) on the screen is for, -1 for none */
      hit: function (x, y) {
        var e = document.elementFromPoint(x, y);
        return e && e.closest('#brade') ? punktVid({ clientX: x, clientY: y }) : -1;
      },
      klar: function () { klarHar(); return this.state(); },
      play: function (path) {
        for (var i = 0; i < path.length; i++) if (!klick(path[i])) return false;
        if (G.prefix.length) klarHar();
        return true;
      },
      best: function (depth) {
        var m = window.KOTTEN_AI.best(E, G.s, depth || 2);
        return m ? m.path.slice() : null;
      },
      solve: function () {
        var steg = cfg.lektion[G.tut.i];
        var ms = E.legal(G.s);
        for (var i = 0; i < ms.length; i++) {
          var ok = false;
          try { ok = steg.mal(ms[i], E.apply(G.s, ms[i]), G.s); } catch (e) { ok = false; }
          if (ok) { this.play(ms[i].path); return ms[i].path; }
        }
        return null;
      },
      next: function () { nastaLektion(); return this.state(); },
      screen: function (id) { stangRutor(); visa(id); return G.screen; },
      engine: E
    };
  }

  window.VARLDEN = { start: start };
})();
