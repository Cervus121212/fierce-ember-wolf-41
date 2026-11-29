// Projectiles, hit sparks, floating embers and damage numbers.
// Everything here is visual or a bolt in flight; the fight logic lives
// in fighter.js and the match flow in game.js.

import { ARENA_LEFT, ARENA_RIGHT, FLOOR_Y, MOVES, BLOCKSTUN, HITSTUN, CHIP_DAMAGE } from './config.js';
import { applyHit } from './fighter.js';
import { makeRng } from './random.js';

export function createEffects(seed) {
  return {
    bolts: [],
    sparks: [],
    embers: [],
    numbers: [],
    shake: 0,
    hitstop: 0,
    rng: makeRng(seed),
  };
}

export function spawnBoltEffects(fx, f) {
  const dir = f.facing;
  fx.bolts.push({
    x: f.x + dir * (f.def.width / 2 + 14),
    y: f.y - 74,
    vx: dir * f.def.boltSpeed,
    owner: f,
    dmg: f.def.boltDamage,
    color: f.def.boltColor,
    glow: f.def.boltGlow,
    r: f.def.id === 'boulder' ? 15 : 11,
    t: 0,
  });
}

export function hitSpark(fx, x, y, color) {
  for (let i = 0; i < 10; i++) {
    const a = fx.rng() * Math.PI * 2;
    const s = 120 + fx.rng() * 320;
    fx.sparks.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 60,
      life: 0.22 + fx.rng() * 0.14,
      t: 0,
      color: i % 3 === 0 ? '#ffffff' : color,
      size: 2 + fx.rng() * 3,
    });
  }
  fx.shake = Math.max(fx.shake, 6);
}

export function blockSpark(fx, x, y) {
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (fx.rng() - 0.5) * 1.6;
    const s = 140 + fx.rng() * 160;
    fx.sparks.push({
      x, y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 0.16 + fx.rng() * 0.1,
      t: 0,
      color: '#9fd8ff',
      size: 2 + fx.rng() * 2,
    });
  }
  fx.shake = Math.max(fx.shake, 2);
}

export function damageNumber(fx, x, y, value) {
  fx.numbers.push({ x, y, value, t: 0, life: 0.7 });
}

export function applyHitstop(fx, seconds) {
  fx.hitstop = Math.max(fx.hitstop, seconds);
}

export function updateEffects(fx, p1, p2, dt, audio) {
  if (fx.hitstop > 0) {
    fx.hitstop -= dt;
    return; // hitstop freezes the whole scene for a beat
  }
  if (fx.shake > 0) fx.shake = Math.max(0, fx.shake - dt * 26);

  // Bolts fly, collide with each other, and land on the other fighter.
  for (const b of fx.bolts) {
    b.t += dt;
    b.x += b.vx * dt;
  }
  for (let i = fx.bolts.length - 1; i >= 0; i--) {
    const b = fx.bolts[i];
    const foe = b.owner === p1 ? p2 : p1;
    const foeBox = {
      x: foe.x - foe.def.width / 2, y: foe.y - foe.def.height,
      w: foe.def.width, h: foe.def.height,
    };
    const hit = b.x > foeBox.x - b.r && b.x < foeBox.x + foeBox.w + b.r &&
      b.y > foeBox.y - b.r && b.y < foeBox.y + foeBox.h + b.r;
    const dead = b.x < ARENA_LEFT - 30 || b.x > ARENA_RIGHT + 30 || b.t > 3;
    if (hit && foe.state !== 'ko' && foe.state !== 'down') {
      const result = applyHit(b.owner, foe, 'bolt', effectApi(fx));
      foe.stunDur = result === 'block' ? BLOCKSTUN.bolt : HITSTUN.bolt;
      applyHitstop(fx, MOVES.bolt.hitstop + 0.05);
      if (audio) { if (result === 'block') audio.block(); else audio.kick(); }
      fx.bolts.splice(i, 1);
    } else if (dead) {
      fx.bolts.splice(i, 1);
    }
  }
  // Two bolts meeting in mid-air cancel each other out.
  for (let i = 0; i < fx.bolts.length; i++) {
    for (let j = i + 1; j < fx.bolts.length; j++) {
      const a = fx.bolts[i];
      const b = fx.bolts[j];
      if (a.owner !== b.owner && Math.abs(a.x - b.x) < 24 && Math.abs(a.y - b.y) < 24) {
        hitSpark(fx, (a.x + b.x) / 2, (a.y + b.y) / 2, '#ffffff');
        fx.bolts.splice(j, 1);
        fx.bolts.splice(i, 1);
        i = -1;
        break;
      }
    }
  }

  for (let i = fx.sparks.length - 1; i >= 0; i--) {
    const s = fx.sparks[i];
    s.t += dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 900 * dt;
    if (s.t >= s.life) fx.sparks.splice(i, 1);
  }
  for (let i = fx.numbers.length - 1; i >= 0; i--) {
    const n = fx.numbers[i];
    n.t += dt;
    n.y -= 46 * dt;
    if (n.t >= n.life) fx.numbers.splice(i, 1);
  }

  // Ambient embers drifting up over the stage, seeded for determinism.
  if (fx.embers.length < 46 && fx.rng() < 0.5) {
    fx.embers.push({
      x: ARENA_LEFT + fx.rng() * (ARENA_RIGHT - ARENA_LEFT),
      y: FLOOR_Y + 4,
      vy: -(24 + fx.rng() * 46),
      vx: (fx.rng() - 0.5) * 18,
      size: 1.5 + fx.rng() * 2.5,
      t: 0,
      life: 4 + fx.rng() * 4,
      color: fx.rng() < 0.5 ? '#ff9a3c' : '#ffd23e',
    });
  }
  for (let i = fx.embers.length - 1; i >= 0; i--) {
    const e = fx.embers[i];
    e.t += dt;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    if (e.t >= e.life || e.y < 60) fx.embers.splice(i, 1);
  }
}

// The small API fighter.js calls back into for sparks, bolts and hitstop.
export function effectApi(fx) {
  return {
    spawnBolt: (f) => spawnBoltEffects(fx, f),
    hitSpark: (x, y, color) => hitSpark(fx, x, y, color),
    blockSpark: (x, y) => blockSpark(fx, x, y),
    damageNumber: (x, y, v) => damageNumber(fx, x, y, v),
    hitstop: (s) => applyHitstop(fx, s),
  };
}
