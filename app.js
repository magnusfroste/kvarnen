/* Kvarnen – nine men's morris, in the series "Världens spel" (Skolappar).
   Rules, board and AI: kvarn-motor.js + ai.js; frame, tutorial and origin card: ram.js.
   Test hook: window.__kv (see README). */
'use strict';
(function () {
  var TEXT = {
    lagg: 'Lägg en pjäs på en tom punkt. Kvar i handen: {n}.',
    flytta: 'Tryck på en pjäs som du vill flytta.',
    flyttaVart: 'Tryck dit den ska – ett steg längs en linje.',
    flyg: 'Tre kvar – nu får du flyga! Tryck på en pjäs.',
    flygVart: 'Tryck på vilken tom punkt som helst.',
    taMill: 'Kvarn! Tryck på en {o} pjäs och ta den.',
    skyddad: 'Den står i en kvarn och är skyddad. Ta en annan.',
    upptagen: 'Där står det redan en pjäs.',
    inteDin: 'Den pjäsen är inte din.',
    fast: 'Den pjäsen är instängd och kan inte flytta.',
    valjForst: 'Tryck först på en av dina pjäser.',
    bara1: 'Bara ett steg längs en linje, till en tom punkt.',
    ljusFa: 'De ljusa har färre än tre pjäser kvar.',
    morkFa: 'De mörka har färre än tre pjäser kvar.',
    ljusFast: 'De ljusa är instängda och kan inte flytta.',
    morkFast: 'De mörka är instängda och kan inte flytta.',
    fullt: 'Brädet är fullt och ingen kan flytta.',
    lugnt: 'Ingen har tagit en pjäs på 50 drag.'
  };
  var E = KVARN.skapa({ pieces: 9, diagonals: false, quietLimit: 50, text: TEXT });
  var P = E.position;
  var tog = function (m) { return m.take != null; };

  VARLDEN.start({
    id: 'kvarnen', hook: '__kv', motor: E,
    ord: { en: 'pjäs', flera: 'pjäser' },
    namn: { 1: 'Ljus', 2: 'Mörk' },
    nivaer: ['snall', 'klurig', 'mastare'],
    bild: [[0, 1], [1, 1], [9, 2], [10, 2], [11, 2], [3, 1], [15, 1], [22, 2], [20, 1], [6, 2], [13, 1]],
    farg: { ljus: ['#fffbf2', '#d8c8a4'], mork: ['#7a5236', '#2e1c10'], brade: ['#e9c995', '#c9975a'] },
    text: { kottenTanker: 'Hmm … jag tänker.', kottenTog: 'Kvarn! Jag tog en av dina.', dinTur: 'Din tur!' },
    lektion: [
      { text: 'Det här är kvarnbrädet. Tryck på en punkt där linjerna möts för att lägga din första pjäs.',
        lage: function () { return P([], [], 9, 9); },
        mal: function (m) { return m.from == null; },
        bra: 'Bra! I början turas ni om att lägga ut era nio pjäser, en i taget.' },
      { text: 'Två av dina pjäser står på samma linje. Lägg den tredje på den lysande punkten. Tre i rad kallas en kvarn!',
        hint: [2],
        lage: function () { return P([0, 1], [12, 21], 7, 7); },
        mal: tog,
        fel: 'Lägg den på den lysande punkten, så blir det tre i rad.',
        bra: 'Kvarn! När du gör en kvarn får du ta en av motståndarens pjäser.' },
      { text: 'Kottens tre pjäser högst upp står i en kvarn. De är skyddade! Gör en egen kvarn och ta den pjäs som står ensam.',
        hint: [6],
        lage: function () { return P([0, 7], [8, 9, 10, 20], 6, 5); },
        mal: tog,
        fel: 'Lägg pjäsen i hörnet nere till vänster, så blir det tre i rad.',
        bra: 'Precis! En pjäs i en kvarn får man bara ta om alla står i kvarnar.' },
      { text: 'Nu är alla pjäser utlagda. Flytta en pjäs ett steg längs en linje. Tryck först på pjäsen, sedan på en tom punkt.',
        lage: function () { return P([1, 3, 13, 15, 22], [5, 10, 17, 19, 8], 0, 0); },
        mal: function (m) { return m.from != null; },
        bra: 'Bra! Man flyttar bara ett steg i taget, längs linjerna.' },
      { text: 'Flytta pjäsen som lyser till hörnet uppe till höger. Då blir det tre i rad – en kvarn!',
        hint: [3, 2],
        lage: function () { return P([0, 1, 3, 15], [12, 14, 21, 18], 0, 0); },
        mal: tog,
        fel: 'Flytta den lysande pjäsen upp till hörnet.',
        bra: 'Kvarn! Man kan göra kvarnar när man flyttar också.' },
      { text: 'Du har bara tre pjäser kvar. Då får du flyga till vilken tom punkt som helst! Flyg till hörnet uppe till höger.',
        hint: [20, 2],
        lage: function () { return P([0, 1, 20], [9, 12, 14, 22], 0, 0); },
        mal: function (m) { return tog(m) && E.adj[m.from].indexOf(m.to) < 0; },
        fel: 'Flyg med pjäsen som lyser, ända upp till hörnet.',
        bra: 'Du flög! Med tre pjäser kvar kan man överraska.' },
      { text: 'Kotten har bara tre pjäser kvar. Gör en kvarn och ta en – då har Kotten för få och du vinner!',
        hint: [19, 18],
        lage: function () { return P([16, 17, 19, 5, 13], [0, 6, 12], 0, 0); },
        mal: function (m, after) { return E.result(after).winner === 1; },
        fel: 'Flytta den lysande pjäsen uppåt, så blir det tre i rad.',
        bra: 'Du vann! Den som har färre än tre pjäser, eller inte kan flytta, förlorar. Nu kan du spela!' }
    ],
    ursprung: {
      plats: [23.72, 37.97],
      platsNamn: 'Medelhavet – Romarriket',
      varldsdel: 'Europa',
      ar: { ar: 100, text: 'Romarriket' },
      tidText: 'Kvarnen har spelats åtminstone sedan Romarriket, för ungefär 2 000 år sedan. På vikingatiden fanns den i Norden, och på medeltiden spelades den i hela Europa.',
      osakert: 'Bräden har också hittats i egyptiska tempel och i grekiska Troja. Men det är svårt att veta när de ristades – de kan vara gjorda långt senare än templen. Forskarna vet inte säkert hur gammalt spelet är.',
      fakta: [
        { text: 'Ett kvarnbräde är inristat i stenen på det romerska torget i Aten.' },
        { text: 'Kvarnbräden har hittats i vikingatida gravskepp. Spelet fick följa med på den sista resan.' },
        { text: 'På medeltiden ristade munkar in kvarnbräden i stenbänkarna i klostergångar.' },
        { text: 'År 1996 räknade en dator ut att kvarnen slutar oavgjort om båda spelar helt perfekt.' }
      ],
      ord: { ord: 'merellus', lang: 'la', forklaring: 'Latin för spelpjäs. Det engelska namnet på spelet, nine men’s morris, kommer troligen från det ordet.', uttal: 'me-rel-lus' },
      slakt: 'Kvarnspelen: Kvarnen i Europa och Morabaraba i södra Afrika är syskon – samma idé, tre i rad på ett bräde av linjer.'
    }
  });
})();
