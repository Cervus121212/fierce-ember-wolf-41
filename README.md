# Ember & Frost — Clash of the Twin Storms

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/Cervus121212/fierce-ember-wolf-41/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/Cervus121212/fierce-ember-wolf-41/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

An original two-player fighting game for one keyboard and one screen, built
for the [best two-player fighting game](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200)
bounty on make.fun. Two fighters duel on the Stormbridge at dusk: pick from
three originals — Ember the flame duelist, Frost the ice striker, Boulder
the stone brawler — then settle it best of three rounds, 60 seconds a round.

## How to play

```sh
node serve.ts
# open http://localhost:8080
```

| | P1 | P2 |
|---|---|---|
| Move | A / D | ← / → |
| Jump | W | ↑ |
| Block | S (hold) | ↓ (hold) |
| Jab (fast, short) | F | , |
| Kick (longer reach, slower) | G | . |
| Bolt (ranged, 25 energy) | H | / |
| Uppercut (close, huge, 40 energy) | T | M |

P pauses, M mutes, R rematches after K.O., Q returns to the title screen.
Mouse works too: click FIGHT, click a fighter card to lock it, click
REMATCH.

## What makes it a fight, not a button-masher

- **Four moves with distinct reach and recovery** — jab is fast and short,
  kick reaches further but recovers slower, bolts fight from across the
  stage, uppercuts launch up close. Each fighter's damage, speed, health
  and bolt speed differ, so the match-up changes with the pick.
- **Reads that pay off** — block beats the predictable string (chip damage
  only), jump over a bolt, two bolts meeting in mid-air cancel each other.
- **Feel** — hitstop freezes the action on every landed hit, hit sparks
  and damage numbers land where the fist does, the camera zooms in on the
  duel, and inputs pressed mid-move are buffered (0.3 s) so they come out
  the moment you recover instead of being swallowed.
- **Complete match flow** — title, fighter select with stat bars, round
  intros, a 60-second timer, K.O. banners, best-of-3 rounds, match-end
  screen and rematch.

## Layout

- `game/index.html` — the page; `game/src/` holds the game, one file per
  job: `config.js` (tuning + roster + move data), `fighter.js` (physics,
  move state machine, hit resolution), `projectiles.js` (bolts, sparks,
  embers, damage numbers), `render.js` (stage, fighters, HUD, screens),
  `game.js` (match flow + deterministic shot presets), `input.js`
  (two independent control sets), `audio.js` (synthesised WebAudio SFX),
  `random.js` (seeded RNG), `main.js` (boot + fixed-timestep loop).
- `main.ts` — the hand-in program (Node 22 stdlib only): copies `game/`
  and `screenshots/` to `/output` and writes `dossier.json`.
- `serve.ts` — a tiny static server for local play.
- `tools/playtest.mjs` — headless Chromium (CDP) playtest: 30 checks over
  the real game plus the 4 deterministic screenshots.
- `screenshots/` — 4 real renders of the game's own code at 1280×720:
  title, fighter select, mid-fight, K.O. (taken with `?shot=` presets,
  `shots.json` lists them).

## Checks

```sh
node tools/playtest.mjs        # 30/30 checks + 4 screenshots
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

Both `main.ts` runs write byte-identical output (verified: identical
sha256 across two runs, dossier 358,074 bytes).
