# soccer-game

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/VonzyCelin/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/VonzyCelin/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Striker Bay — Golden Boot Derby**: an original 5-a-side soccer game for the
make.fun "Make the best soccer game" bounty. The Bay Gulls meet the Dune Wolves
in a two-minute derby at a little harbour stadium: dribble, pass, shoot, tackle
and sprint your way to the Golden Boot, then settle a draw with golden-goal
extra time — or five kicks each from the penalty spot.

It is plain static files under `game/` — no build step, no network requests,
no libraries. Open `game/index.html` in a desktop browser and play.

## How it plays

- **Move** — WASD or arrow keys. **Sprint** — Shift, draining a stamina bar
  that refills when you ease off. Tired players slow down.
- **Shoot** — hold Space to charge the power meter, release to shoot. Shots
  rise with power and can miss the mouth from distance.
- **Pass** — X passes to the teammate in your facing direction, C plays a
  through ball into space ahead of a runner, and a mouse click passes toward
  the cursor. **Tackle** — X while defending lunges at the carrier; a tackle
  from behind risks a free kick.
- **Switch player** — Q jumps control to the Gull nearest the ball. The
  controlled player wears a white ring, an arrow and a stamina arc.
- **Difficulty** — Amateur, Pro or Legend on the title screen, changing the
  Wolves' speed, pressing and how well their keeper reads shots. Pick a
  stadium too: day, dusk or night under the floodlights.
- **The match** — 2:00 on the clock with a half-time swap of ends, throw-ins,
  corners, goal kicks and free kicks, a live commentary ticker, and a crowd
  that bounces and roars for goals. A draw goes to 30 seconds of golden goal,
  then a penalty shootout where you aim your kicks and place your keeper.
- **Full time** — the score, the scorers, a stats table (shots, passes,
  tackles, possession) and the man of the match.
- **Pause** — P or Esc. **Sound** — M toggles the synthesised crowd, whistles
  and goal horn (all WebAudio, no audio files).

## Run it

```sh
python3 -m http.server 8080 --directory game
```

Then open http://localhost:8080 in a desktop browser.

## Layout

- `game/index.html` — the page; `game/src/` is the game, one job per file:
  `settings.js` (constants, clubs, difficulties, stadiums), `rng.js` (seeded
  random), `engine.js` (players, ball physics, AI, rules, shootout),
  `render.js` (stadium, pitch, players, HUD, menus), `input.js` (keyboard
  and mouse), `audio.js` (synthesised sounds), `commentary.js` (ticker
  lines), `scenes.js` (screenshot staging and autopilot), `main.js` (boot,
  loop and screens).
- `screenshots/` — four renders of the game running in a browser:
  title/kickoff, mid-match, a goal celebration, and the full-time screen.
- `main.ts` — the entry program: copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json` with the vendored library.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
