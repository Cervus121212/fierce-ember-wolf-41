// Boot and fixed-timestep loop for Ember & Frost.
// Shot mode (?shot=start|select|fight|ko&seed=N) renders one frozen,
// deterministic frame and stops, so screenshots are reproducible.

import { createGame, updateGame, renderGame, applyShot } from './game.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '1') || 1;
const shot = params.get('shot');

const input = createInput();
input.attach(canvas);
const audio = createAudio();
const game = createGame(seed);

if (shot) applyShot(game, shot);

const STEP = 1 / 60;
let last = performance.now();
let acc = 0;

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!shot) {
    acc += dt;
    while (acc >= STEP) {
      updateGame(game, input, STEP, audio);
      acc -= STEP;
    }
    renderGame(ctx, game, input);
    input.endFrame();
    const p1 = game.p1;
    const p2 = game.p2;
    if (p1 && p2) {
      status.textContent = `Round ${game.round}. ${p1.def.name} health ${p1.hp}, ${p2.def.name} health ${p2.hp}.`;
    }
    requestAnimationFrame(frame);
  }
}

if (shot) {
  // One frozen frame at a fixed time: deterministic by construction.
  renderGame(ctx, game, input);
  window.__shotReady = true;
} else {
  requestAnimationFrame(frame);
}

// Expose a tiny handle for automated playtests (no network, no eval).
window.__game = game;
window.__input = input;
