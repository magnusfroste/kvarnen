/* kvarn-motor.js – the mill engine of "Världens spel": Kvarnen (nine men's morris) and
   Morabaraba share it. Three nested squares with 24 points; Morabaraba adds the diagonals
   through the corners, which also make mills.

   Points: square k (0 outer, 1 middle, 2 inner), position i (0 top left, then clockwise:
   1 top middle, 2 top right, 3 right middle, 4 bottom right, 5 bottom middle, 6 bottom left,
   7 left middle) is point k*8+i.

   Rules as played here (both games):
   - Players take turns. While a player has pieces in hand, a turn is placing one on an empty point.
   - When all are placed, a turn is moving one piece along a line to the next empty point.
   - A player with exactly three pieces left may fly: move to any empty point.
   - Three in a row on a line is a mill: the player then takes one of the opponent's pieces,
     but not one that stands in a mill unless all of them do.
   - A player who has fewer than three pieces left, or cannot move, loses.
   - quietLimit turns in the moving phase without a capture: a draw. A full board where the
     player to move cannot move (Morabaraba, 24 pieces on 24 points): a draw. */
(function () {
  'use strict';

  function skapa(opt) {
    var N = 24, PIECES = opt.pieces || 9, DIAG = !!opt.diagonals, QUIET = opt.quietLimit || 50;
    var points = [], adj = [], mills = [], millsOf = [], lines = [];
    var i, k;
    var pos = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]];
    for (k = 0; k < 3; k++) {
      var size = 3 - k; /* half-width in units: 3, 2, 1 */
      for (i = 0; i < 8; i++) points.push([3 + (pos[i][0] - 1) * size, 3 + (pos[i][1] - 1) * size]);
    }
    for (i = 0; i < N; i++) adj.push([]);
    function link(a, b) { adj[a].push(b); adj[b].push(a); lines.push([a, b]); }
    for (k = 0; k < 3; k++) for (i = 0; i < 8; i++) link(k * 8 + i, k * 8 + (i + 1) % 8);
    var spokes = DIAG ? [0, 1, 2, 3, 4, 5, 6, 7] : [1, 3, 5, 7];
    for (var s = 0; s < spokes.length; s++) { link(spokes[s], 8 + spokes[s]); link(8 + spokes[s], 16 + spokes[s]); }
    for (k = 0; k < 3; k++) for (i = 0; i < 8; i += 2) mills.push([k * 8 + i, k * 8 + i + 1, k * 8 + (i + 2) % 8]);
    for (s = 0; s < spokes.length; s++) mills.push([spokes[s], 8 + spokes[s], 16 + spokes[s]]);
    for (i = 0; i < N; i++) millsOf.push([]);
    for (k = 0; k < mills.length; k++) for (i = 0; i < 3; i++) millsOf[mills[k][i]].push(mills[k]);

    function initial() {
      var b = []; for (var j = 0; j < N; j++) b.push(0);
      return { board: b, turn: 1, hand: [0, PIECES, PIECES], quiet: 0, ply: 0 };
    }

    function onBoard(b, p) { var n = 0; for (var j = 0; j < N; j++) if (b[j] === p) n++; return n; }

    function inMill(b, at, p) {
      var ms = millsOf[at];
      for (var j = 0; j < ms.length; j++) {
        var m = ms[j];
        if (b[m[0]] === p && b[m[1]] === p && b[m[2]] === p) return true;
      }
      return false;
    }

    function takeable(b, o) {
      var all = [], loose = [];
      for (var j = 0; j < N; j++) if (b[j] === o) { all.push(j); if (!inMill(b, j, o)) loose.push(j); }
      return loose.length ? loose : all;
    }

    function canFly(s, p) { return s.hand[p] === 0 && onBoard(s.board, p) === 3; }

    function legal(s) {
      var p = s.turn, o = 3 - p, b = s.board, out = [], j, t, tk;
      if (s.hand[p] > 0) {
        for (j = 0; j < N; j++) if (!b[j]) {
          b[j] = p;
          var place = { t: 'place', at: j, who: p };
          if (inMill(b, j, p)) {
            tk = takeable(b, o);
            for (t = 0; t < tk.length; t++) out.push({ path: [j, tk[t]], steps: [[place], [{ t: 'take', at: tk[t] }]], takes: 1, to: j, take: tk[t] });
            if (!tk.length) out.push({ path: [j], steps: [[place]], takes: 0, to: j });
          } else out.push({ path: [j], steps: [[place]], takes: 0, to: j });
          b[j] = 0;
        }
        return out;
      }
      var fly = canFly(s, p);
      for (j = 0; j < N; j++) if (b[j] === p) {
        var dests = [];
        if (fly) { for (var d = 0; d < N; d++) if (!b[d]) dests.push(d); }
        else for (var a = 0; a < adj[j].length; a++) if (!b[adj[j][a]]) dests.push(adj[j][a]);
        for (var q = 0; q < dests.length; q++) {
          var to = dests[q], mv = { t: 'move', from: j, to: to };
          b[j] = 0; b[to] = p;
          if (inMill(b, to, p)) {
            tk = takeable(b, o);
            for (t = 0; t < tk.length; t++) out.push({ path: [j, to, tk[t]], steps: [[], [mv], [{ t: 'take', at: tk[t] }]], takes: 1, from: j, to: to, take: tk[t] });
          } else out.push({ path: [j, to], steps: [[], [mv]], takes: 0, from: j, to: to });
          b[to] = 0; b[j] = p;
        }
      }
      return out;
    }

    function apply(s, m) {
      var b = s.board.slice(), p = s.turn, hand = s.hand.slice();
      if (m.from == null) { b[m.to] = p; hand[p]--; } else { b[m.from] = 0; b[m.to] = p; }
      if (m.take != null) b[m.take] = 0;
      var placing = hand[1] > 0 || hand[2] > 0 || m.from == null;
      return { board: b, turn: 3 - p, hand: hand, quiet: m.take != null ? 0 : (placing ? 0 : s.quiet + 1), ply: s.ply + 1 };
    }

    function hasMove(s) {
      var p = s.turn, b = s.board;
      if (s.hand[p] > 0) { for (var j = 0; j < N; j++) if (!b[j]) return true; return false; }
      if (canFly(s, p)) { for (j = 0; j < N; j++) if (!b[j]) return true; return false; }
      for (j = 0; j < N; j++) if (b[j] === p) for (var a = 0; a < adj[j].length; a++) if (!b[adj[j][a]]) return true;
      return false;
    }

    function result(s) {
      var p = s.turn, o = 3 - p;
      for (var q = 1; q <= 2; q++) {
        if (onBoard(s.board, q) + s.hand[q] < 3) return { over: true, winner: 3 - q, reason: (q === 1 ? opt.text.ljusFa : opt.text.morkFa) };
      }
      if (!hasMove(s)) {
        if (onBoard(s.board, 0) === 0) return { over: true, winner: 0, reason: opt.text.fullt };
        return { over: true, winner: o, reason: p === 1 ? opt.text.ljusFast : opt.text.morkFast };
      }
      if (s.quiet >= QUIET) return { over: true, winner: 0, reason: opt.text.lugnt };
      return { over: false };
    }

    /* evaluation from the side to move */
    function evaluate(s) {
      var p = s.turn, o = 3 - p, b = s.board;
      var mat = (onBoard(b, p) + s.hand[p]) - (onBoard(b, o) + s.hand[o]);
      var two = 0, mob = 0, j, m;
      for (j = 0; j < mills.length; j++) {
        m = mills[j];
        var cp = 0, co = 0, ce = 0;
        for (var x = 0; x < 3; x++) { var v = b[m[x]]; if (v === p) cp++; else if (v === o) co++; else ce++; }
        if (cp === 2 && ce === 1) two++;
        if (co === 2 && ce === 1) two--;
        if (cp === 3) two += 0.5;
        if (co === 3) two -= 0.5;
      }
      if (s.hand[p] === 0 && s.hand[o] === 0) {
        for (j = 0; j < N; j++) if (b[j]) {
          var f = 0; for (var a = 0; a < adj[j].length; a++) if (!b[adj[j][a]]) f++;
          if (b[j] === p) mob += f; else mob -= f;
        }
      }
      return mat * 100 + two * 14 + mob * 3;
    }

    function count(s, p) {
      var n = onBoard(s.board, p);
      if (s.hand[1] > 0 || s.hand[2] > 0) return s.hand[p] + ' i handen · ' + n + ' på brädet';
      return n + ' på brädet' + (n === 3 ? ' · får flyga' : '');
    }

    function info(s) { return { hand: s.hand.slice(), on: [0, onBoard(s.board, 1), onBoard(s.board, 2)], quiet: s.quiet }; }

    function kind(m, k, disp) {
      if (m.from == null) return k === 0 ? 'dest' : 'take';
      return k === 0 ? 'select' : (k === 1 ? 'dest' : 'take');
    }

    function describe(s, prefix, cands, disp) {
      var T = opt.text, p = s.turn;
      var k = prefix.length;
      var c = cands[0];
      if (c && c.path.length > k && kind(c, k) === 'take') return T.taMill.replace('{o}', p === 1 ? 'mörk' : 'ljus');
      if (s.hand[p] > 0) return T.lagg.replace('{n}', s.hand[p]);
      if (canFly(s, p)) return k ? T.flygVart : T.flyg;
      return k ? T.flyttaVart : T.flytta;
    }

    function why(s, at, prefix, disp) {
      var T = opt.text, p = s.turn, k = prefix.length;
      if (k > 0 && (prefix.length === (s.hand[p] > 0 ? 1 : 2))) {
        if (disp[at] === 3 - p) return T.skyddad;
        return T.taMill.replace('{o}', p === 1 ? 'mörk' : 'ljus');
      }
      if (s.hand[p] > 0) return disp[at] ? T.upptagen : null;
      if (k === 0) {
        if (disp[at] === 3 - p) return T.inteDin;
        if (disp[at] === p) return T.fast;
        return T.valjForst;
      }
      return canFly(s, p) ? T.upptagen : T.bara1;
    }

    return {
      geo: { w: 6, h: 6, points: points, lines: lines },
      adj: adj, mills: mills, pieces: PIECES,
      initial: initial, legal: legal, apply: apply, result: result, evaluate: evaluate,
      count: count, info: info, kind: kind, describe: describe, why: why,
      inMill: inMill, maxDepth: 6, thinkMs: 1000,
      /* for tutorials: a position from strings of points */
      position: function (light, dark, handL, handD) {
        var s = initial();
        light.forEach(function (j) { s.board[j] = 1; });
        dark.forEach(function (j) { s.board[j] = 2; });
        s.hand = [0, handL, handD];
        return s;
      }
    };
  }

  window.KVARN = { skapa: skapa };
})();
