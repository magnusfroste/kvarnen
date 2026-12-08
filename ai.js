/* ai.js – Kotten's thinking, shared by the board games in the series "Världens spel".
   One negamax search with alpha-beta pruning serves every game; each game's engine gives
   legal(s), apply(s, m), result(s) and evaluate(s) (seen from the side to move).
   Levels: snall – often a random move, otherwise one move ahead (a child can win);
           klurig – sees Kotten's move and the answer to it;
           mastare – searches deeper for about a second. */
(function () {
  'use strict';
  var WIN = 100000;
  var TIMEOUT = { timeout: true };

  function order(moves) {
    return moves.slice().sort(function (a, b) { return (b.takes || 0) - (a.takes || 0); });
  }

  function negamax(E, s, depth, alpha, beta, deadline) {
    var r = E.result(s);
    if (r.over) return r.winner === 0 ? 0 : (r.winner === s.turn ? WIN + depth : -WIN - depth);
    if (depth <= 0) return E.evaluate(s);
    if (deadline && Date.now() > deadline) throw TIMEOUT;
    var moves = order(E.legal(s));
    var best = -Infinity;
    for (var i = 0; i < moves.length; i++) {
      var v = -negamax(E, E.apply(s, moves[i]), depth - 1, -beta, -alpha, deadline);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }

  /* Scores every root move at a depth; returns [{m, v}] */
  function rootScores(E, s, depth, deadline, first) {
    var moves = order(E.legal(s));
    if (first) {
      var k = moves.indexOf(first);
      if (k > 0) { moves.splice(k, 1); moves.unshift(first); }
    }
    var out = [], alpha = -Infinity;
    for (var i = 0; i < moves.length; i++) {
      var v = -negamax(E, E.apply(s, moves[i]), depth - 1, -Infinity, -alpha + 1, deadline);
      out.push({ m: moves[i], v: v });
      if (v > alpha) alpha = v;
    }
    return out;
  }

  function pickBest(scored, noise) {
    var best = null, bv = -Infinity;
    for (var i = 0; i < scored.length; i++) {
      var v = scored[i].v + (noise ? Math.random() * noise : 0);
      if (v > bv) { bv = v; best = scored[i].m; }
    }
    return best;
  }

  function choose(E, s, level) {
    var moves = E.legal(s);
    if (!moves.length) return null;
    if (moves.length === 1) return moves[0];
    if (level === 'snall') {
      if (Math.random() < 0.4) return moves[Math.floor(Math.random() * moves.length)];
      return pickBest(rootScores(E, s, 1, 0), 60);
    }
    if (level === 'klurig') return pickBest(rootScores(E, s, 2, 0), 12);
    /* mastare: iterative deepening for about a second */
    var deadline = Date.now() + (E.thinkMs || 1000);
    var best = pickBest(rootScores(E, s, 2, 0), 4);
    for (var d = 3; d <= (E.maxDepth || 7); d++) {
      try { best = pickBest(rootScores(E, s, d, deadline, best), 2); } catch (e) {
        if (e === TIMEOUT) break; throw e;
      }
      if (Date.now() > deadline) break;
    }
    return best;
  }

  /* For tests: the best move at a fixed depth, no randomness. */
  function best(E, s, depth) {
    var moves = E.legal(s);
    if (!moves.length) return null;
    return pickBest(rootScores(E, s, depth || 2, 0), 0);
  }

  window.KOTTEN_AI = { choose: choose, best: best, WIN: WIN };
})();
