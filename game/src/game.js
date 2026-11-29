// Match flow: title → fighter select → rounds → K.O. → match end,
// plus pause and rematch. Also holds the deterministic shot presets
// (?shot=start|select|fight|ko) that stage exact, reproducible frames
// for the screenshots.

import {
  VIEW_W, FIGHTER_ORDER, FIGHTERS, ROUND_TIME, ROUNDS_TO_WIN, MOVES,
} from './config.js';
import { createFighter, updateFighter, separateFighters } from './fighter.js';
import { createEffects, updateEffects, effectApi } from './projectiles.js';
import { P1_KEYS, P2_KEYS, readPlayer } from './input.js';
import { drawTitle, drawSelect, drawFight, drawMatchEnd } from './render.js';

export function createGame(seed) {
  return {
    scene: 'title', // title | select | fight | end
    phase: 'intro', // intro | fight | ko | paused (fight scene only)
    phaseT: 0,
    round: 1,
    timer: ROUND_TIME,
    time: 0,
    seed,
    fx: createEffects(seed),
    p1: null,
    p2: null,
    introText: 'FIGHT!',
    koText: '',
    winner: null,
    select: [
      { cursor: 'ember', locked: false },
      { cursor: 'frost', locked: false },
    ],
    shot: null,
  };
}

function startRound(g) {
  const fx = g.fx;
  const p1Def = g.p1 ? g.p1.def : FIGHTERS.ember;
  const p2Def = g.p2 ? g.p2.def : FIGHTERS.frost;
  const p1Wins = g.p1 ? g.p1.roundsWon : 0;
  const p2Wins = g.p2 ? g.p2.roundsWon : 0;
  g.p1 = createFighter(p1Def, 420, 1);
  g.p2 = createFighter(p2Def, 860, -1);
  g.p1.roundsWon = p1Wins;
  g.p2.roundsWon = p2Wins;
  g.timer = ROUND_TIME;
  g.phase = 'intro';
  g.phaseT = 0;
  g.introText = 'FIGHT!';
  fx.bolts.length = 0;
  fx.sparks.length = 0;
  fx.numbers.length = 0;
  fx.shake = 0;
  fx.hitstop = 0;
}

export function startMatch(g, audio) {
  g.scene = 'fight';
  g.round = 1;
  startRound(g);
  if (audio) audio.round();
}

function endRound(g, audio) {
  // Called when a round ends by K.O. or by the timer.
  const p1 = g.p1;
  const p2 = g.p2;
  let winner = null;
  if (p1.hp <= 0 && p2.hp <= 0) winner = null;
  else if (p1.hp <= 0) winner = p2;
  else if (p2.hp <= 0) winner = p1;
  else winner = p1.hp === p2.hp ? null : (p1.hp > p2.hp ? p1 : p2);
  if (winner) winner.roundsWon += 1;
  g.winner = winner;
  g.phase = 'ko';
  g.phaseT = 0;
  g.koText = winner
    ? `${winner.def.name} TAKES ROUND ${g.round}`
    : `ROUND ${g.round} — A DRAW`;
  if (audio) audio.ko();
}

function advanceAfterKo(g) {
  if (g.p1.roundsWon >= ROUNDS_TO_WIN || g.p2.roundsWon >= ROUNDS_TO_WIN) {
    g.scene = 'end';
    return;
  }
  g.round += 1;
  startRound(g);
}

function updateFight(g, input, dt, audio) {
  const fx = g.fx;
  const api = effectApi(fx);
  g.phaseT += dt;

  if (g.phase === 'intro') {
    if (g.phaseT >= 0.9) {
      g.phase = 'fight';
      g.phaseT = 0;
    }
    updateEffects(fx, g.p1, g.p2, dt, audio);
    return;
  }

  if (g.phase === 'ko') {
    updateEffects(fx, g.p1, g.p2, dt, audio);
    updateFighter(g.p1, g.p2, { left: false, right: false }, dt, api, null);
    updateFighter(g.p2, g.p1, { left: false, right: false }, dt, api, null);
    if (g.phaseT >= 2.2) advanceAfterKo(g);
    return;
  }

  // Fighting phase.
  g.timer -= dt;
  const p1In = readPlayer(input, P1_KEYS);
  const p2In = readPlayer(input, P2_KEYS);
  if (fx.hitstop > 0) {
    updateEffects(fx, g.p1, g.p2, dt, audio);
    return;
  }
  updateFighter(g.p1, g.p2, p1In, dt, api, audio);
  updateFighter(g.p2, g.p1, p2In, dt, api, audio);
  separateFighters(g.p1, g.p2);
  updateEffects(fx, g.p1, g.p2, dt, audio);

  if (g.p1.hp <= 0 || g.p2.hp <= 0) {
    endRound(g, audio);
    return;
  }
  if (g.timer <= 0) {
    g.timer = 0;
    endRound(g, audio);
  }
}

function cycleCursor(sel, dir) {
  const i = FIGHTER_ORDER.indexOf(sel.cursor);
  const n = (i + dir + FIGHTER_ORDER.length) % FIGHTER_ORDER.length;
  sel.cursor = FIGHTER_ORDER[n];
}

function updateSelect(g, input, audio) {
  const [s1, s2] = g.select;
  if (!s1.locked) {
    if (input.tapped(P1_KEYS, 'left')) { cycleCursor(s1, -1); if (audio) audio.select(); }
    if (input.tapped(P1_KEYS, 'right')) { cycleCursor(s1, 1); if (audio) audio.select(); }
    if (input.tapped(P1_KEYS, 'jab')) { s1.locked = true; if (audio) audio.select(); }
  }
  if (!s2.locked) {
    if (input.tapped(P2_KEYS, 'left')) { cycleCursor(s2, -1); if (audio) audio.select(); }
    if (input.tapped(P2_KEYS, 'right')) { cycleCursor(s2, 1); if (audio) audio.select(); }
    if (input.tapped(P2_KEYS, 'jab')) { s2.locked = true; if (audio) audio.select(); }
  }
  // Mouse: click a card to lock it for the next unlocked player.
  if (input.mouse.clicked) {
    const cards = g._cards || [];
    for (const c of cards) {
      const r = c.rect;
      if (input.mouse.clickX >= r.x && input.mouse.clickX <= r.x + r.w &&
          input.mouse.clickY >= r.y && input.mouse.clickY <= r.y + r.h) {
        if (!s1.locked) { s1.cursor = c.id; s1.locked = true; }
        else if (!s2.locked) { s2.cursor = c.id; s2.locked = true; }
        if (audio) audio.select();
        break;
      }
    }
  }
  if (s1.locked && s2.locked) {
    if (input.anyTapped(['Enter', 'Space']) ||
        (input.mouse.clicked && input.mouse.clickX > 490 && input.mouse.clickX < 790 &&
         input.mouse.clickY > 580 && input.mouse.clickY < 638)) {
      g.p1 = createFighter(FIGHTERS[s1.cursor], 420, 1);
      g.p2 = createFighter(FIGHTERS[s2.cursor], 860, -1);
      startMatch(g, audio);
    }
  }
}

export function updateGame(g, input, dt, audio) {
  g.time += dt;

  // Global keys.
  if (input.anyTapped(['KeyM'])) {
    const muted = audio.toggleMute();
    g.mutedNote = muted;
  }
  if (input.anyTapped(['KeyP', 'Escape']) && g.scene === 'fight' && g.phase !== 'ko') {
    g.phase = g.phase === 'paused' ? 'fight' : 'paused';
    g.phaseT = 0;
  }
  if (g.scene === 'fight' && g.phase === 'paused') {
    if (input.anyTapped(['KeyR'])) {
      g.round = 1;
      g.p1.roundsWon = 0;
      g.p2.roundsWon = 0;
      startRound(g);
    }
    if (input.anyTapped(['KeyQ'])) {
      g.scene = 'title';
      g.select = [
        { cursor: 'ember', locked: false },
        { cursor: 'frost', locked: false },
      ];
    }
    return;
  }

  switch (g.scene) {
    case 'title': {
      if (input.anyTapped(['Enter', 'Space']) ||
          (input.mouse.clicked && input.mouse.clickX > 490 && input.mouse.clickX < 790 &&
           input.mouse.clickY > 420 && input.mouse.clickY < 478)) {
        audio.unlock();
        g.scene = 'select';
        if (audio) audio.select();
      }
      break;
    }
    case 'select':
      updateSelect(g, input, audio);
      break;
    case 'fight':
      updateFight(g, input, dt, audio);
      break;
    case 'end': {
      if (input.anyTapped(['KeyR']) ||
          (input.mouse.clicked && input.mouse.clickX > 380 && input.mouse.clickX < 620 &&
           input.mouse.clickY > 560 && input.mouse.clickY < 618)) {
        g.p1.roundsWon = 0;
        g.p2.roundsWon = 0;
        startMatch(g, audio);
      }
      if (input.anyTapped(['KeyQ']) ||
          (input.mouse.clicked && input.mouse.clickX > 660 && input.mouse.clickX < 900 &&
           input.mouse.clickY > 560 && input.mouse.clickY < 618)) {
        g.scene = 'title';
        g.select = [
          { cursor: 'ember', locked: false },
          { cursor: 'frost', locked: false },
        ];
      }
      break;
    }
    default:
      break;
  }
}

export function renderGame(ctx, g, input) {
  switch (g.scene) {
    case 'title':
      drawTitle(ctx, g.time, input);
      break;
    case 'select':
      g._cards = drawSelect(ctx, g.select, input, g.time);
      break;
    case 'fight':
      drawFight(ctx, g, g.time, g.fx);
      break;
    case 'end':
      drawMatchEnd(ctx, g, input);
      break;
    default:
      break;
  }
}

// ---- deterministic shot presets ----
// A shot freezes the game at one exact, reproducible frame so the
// screenshots are real renders of the game's own code, byte-stable
// across runs. Called once at boot when ?shot= is present.

export function applyShot(g, name) {
  g.shot = name;
  const fx = g.fx;
  if (name === 'start') {
    g.scene = 'title';
    g.time = 0.393; // pulse at full brightness for the cover frame
    return;
  }
  if (name === 'select') {
    g.scene = 'select';
    g.time = 1.234;
    g.select = [
      { cursor: 'ember', locked: true },
      { cursor: 'frost', locked: false },
    ];
    return;
  }
  if (name === 'fight') {
    g.p1 = createFighter(FIGHTERS.ember, 560, 1);
    g.p2 = createFighter(FIGHTERS.frost, 760, -1);
    g.p1.hp = 68;
    g.p2.hp = 81;
    g.p1.energy = 62;
    g.p2.energy = 45;
    g.p1.roundsWon = 1;
    g.p2.roundsWon = 0;
    g.round = 2;
    g.timer = 42;
    g.scene = 'fight';
    g.phase = 'fight';
    g.phaseT = 0;
    g.time = 1.234;
    // P1 mid-kick, P2 blocking, one ember bolt in flight, sparks in the air.
    g.p1.state = 'attack';
    g.p1.attack = { id: 'kick', t: MOVES.kick.startup + 0.03, hasHit: true, launched: false };
    g.p2.state = 'block';
    fx.bolts.push({
      x: 700, y: 554, vx: 640, owner: g.p1, dmg: 7,
      color: '#ff7a1a', glow: '#ffd23e', r: 11, t: 0.2,
    });
    for (let i = 0; i < 8; i++) {
      fx.sparks.push({
        x: 700 + (fx.rng() - 0.5) * 70, y: 545 + (fx.rng() - 0.5) * 60,
        vx: 40 + i * 20, vy: -80 - i * 10,
        life: 0.3, t: 0.05, color: i % 2 ? '#ffffff' : '#ff7a1a', size: 3,
      });
    }
    fx.numbers.push({ x: 700, y: 470, value: 9, t: 0.1, life: 0.7 });
    return;
  }
  if (name === 'ko') {
    g.p1 = createFighter(FIGHTERS.ember, 560, 1);
    g.p2 = createFighter(FIGHTERS.frost, 700, -1);
    g.p1.hp = 23;
    g.p2.hp = 0;
    g.p1.roundsWon = 2;
    g.p2.roundsWon = 0;
    g.round = 2;
    g.timer = 17;
    g.scene = 'fight';
    g.phase = 'ko';
    g.phaseT = 0.4;
    g.time = 1.234;
    g.koText = 'EMBER TAKES ROUND 2';
    g.p2.state = 'down';
    g.p2.y = 628;
    for (let i = 0; i < 12; i++) {
      fx.sparks.push({
        x: 700 + (fx.rng() - 0.5) * 90, y: 560 + (fx.rng() - 0.5) * 70,
        vx: 30 + i * 22, vy: -60 - i * 8,
        life: 0.4, t: 0.08, color: i % 2 ? '#ffffff' : '#ff7a1a', size: 3,
      });
    }
    return;
  }
  g.shot = null;
}
