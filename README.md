# Kvarnen

Lägg ut nio pjäser, flytta dem och få tre i rad – en kvarn! Ett av världens äldsta brädspel. En app i serien **Världens spel** på Skolappar: lär dig reglerna steg för steg,
spela mot Kotten eller mot en kompis på samma skärm, och se var spelet kommer ifrån.
Adress: https://kvarnen.skolappar.org/ (inte publicerad ännu).

Plain HTML/CSS/JS, inget byggsteg, inga externa anrop när appen körs, fungerar offline (`sw.js`).

- `index.html` – sidan: startvy, spelvy och kortet "Var kommer spelet ifrån?"
- `app.js` – det här spelets regeltexter, övning ("Lär dig"), färger och kulturkortets innehåll
- `kvarn-motor.js` – regelmotorn (delas med Morabaraba: `KVARN.skapa({pieces: 9})`)
- `ram.js` – seriens gemensamma ram (bräde i SVG, tryck → drag, Kotten, övning, två spelare, slutruta)
- `ai.js` – Kottens sökning (negamax med alfa-beta), `karta.js` – världskarta och tidslinje
- `stil.css` – seriens utseende, `larare.html` – lärarsidan med Lgr22 och källor
- `kotten.js`, `kotten/`, `sma-ljud.js`, `Dockerfile`, `deploy/nginx.conf` – som i de andra apparna

## Regler (så som appen spelar dem)

- Varje spelare har nio pjäser. Brädet har tre fyrkanter i varandra med 24 punkter.
- Två spelare turas om. Ljus börjar.
- Först lägger man ut sina pjäser, en i taget, på tomma punkter där linjerna möts.
- När alla är utlagda flyttar man en pjäs ett steg längs en linje till en tom punkt.
- Tre egna pjäser i rad längs en linje är en kvarn. Den som gör en kvarn tar en av motståndarens pjäser – men inte en som står i en kvarn, om det finns andra att ta.
- Den som bara har tre pjäser kvar får flyga: flytta till vilken tom punkt som helst.
- Den som har färre än tre pjäser kvar, eller inte kan flytta, förlorar.
- Har ingen tagit en pjäs på 50 drag när alla är utlagda blir det oavgjort.

## Kotten

Snäll (ett drag framåt och ibland ett slumpdrag – går att slå), Klurig (ser motståndarens svar), Mästare (söker djupare i ungefär en sekund).

## Testkrok

```js
__kv.start(mode, level)  // mode 'kotten' | 'tva' | 'lar'; level 'snall' | 'klurig' | 'mastare' (for 'lar': step number)
__kv.fast(true)          // no animations, Kotten answers at once (for tests)
__kv.state()             // screen, mode, turn, board, prefix, busy, over, winner, reason, tut, errs
__kv.legal()             // the legal moves as tap paths (point numbers)
__kv.click(point)        // tap a point
__kv.play(path)          // tap a whole move
__kv.best(depth)         // the best move for the side to move (alpha-beta, no randomness)
__kv.solve()             // play the move the current tutorial step asks for
__kv.next()              // next tutorial step
```

## AI

Texten, reglerna i appen och spelets uppbyggnad skrevs med AI när spelet byggdes och ligger färdiga
i appen. Kotten är en vanlig sökning i webbläsaren. Inget skickas till någon AI när barnet spelar,
inget barns data lämnar enheten och barnet kan därför aldrig få ett oväntat svar.
