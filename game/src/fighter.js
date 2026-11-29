// One fighter: physics, move state machine and hit resolution.
// A fighter is idle, walking, jumping, blocking, attacking, stunned or down.
// Attacks read their frame data from config.js; a swing only lands once.

import {
  ARENA_LEFT, ARENA_RIGHT, FLOOR_Y, GRAVITY, MOVES,
  HITSTUN, BLOCKSTUN, CHIP_DAMAGE, MAX_ENERGY, BOLT_COST, UPPERCUT_COST,
  ENERGY_ON_HIT_DEALT, ENERGY_ON_HIT_TAKEN, ENERGY_ON_BLOCK,
} from './config.js';

export function createFighter(def, x, facing) {
  return {
    def,
    x, y: FLOOR_Y,
    vx: 0, vy: 0,
    facing,
    hp: def.hp,
    maxHp: def.hp,
    energy: 30,
    state: 'idle', // idle | walk | jump | block | attack | hitstun | blockstun | ko | down
    stateT: 0,
    attack: null, // { id, t, hasHit, launched }
    buffer: null, // { id, age } — an attack pressed mid-move, fired on recovery
    roundsWon: 0,
    onGround: true,
    walkPhase: 0,
    flash: 0,
    denyFlash: 0,
  };
}

export function fighterWidth(f) { return f.def.width; }
export function fighterHeight(f) { return f.def.height; }

export function hurtbox(f) {
  const w = f.def.width;
  const h = f.state === 'down' || f.state === 'ko' ? 46 : f.def.height;
  return { x: f.x - w / 2, y: f.y - h, w, h };
}

function attackBox(f) {
  const move = MOVES[f.attack.id];
  const dir = f.facing;
  const reach = move.range;
  const h = move.height;
  return {
    x: dir > 0 ? f.x + f.def.width / 2 - 6 : f.x - f.def.width / 2 + 6 - reach,
    y: f.y - (f.attack.id === 'uppercut' ? move.height : 78),
    w: reach,
    h,
  };
}

function boxesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function startAttack(f, id, audio) {
  const move = MOVES[id];
  if (id === 'bolt') {
    if (f.energy < BOLT_COST) { f.denyFlash = 0.4; return false; }
    f.energy -= BOLT_COST;
  }
  if (id === 'uppercut') {
    if (f.energy < UPPERCUT_COST) { f.denyFlash = 0.4; return false; }
    f.energy -= UPPERCUT_COST;
  }
  f.state = 'attack';
  f.stateT = 0;
  f.attack = { id, t: 0, hasHit: false, launched: false };
  f.vx = 0;
  if (id === 'bolt' && audio) audio.bolt();
  if (id === 'uppercut' && audio) audio.uppercut();
  return true;
}

function damageFor(f, id) {
  if (id === 'jab') return f.def.jabDamage;
  if (id === 'kick') return f.def.kickDamage;
  if (id === 'bolt') return f.def.boltDamage;
  return f.def.upperDamage;
}

// Apply one landed hit. Returns 'hit' | 'block' | 'none'.
export function applyHit(attacker, defender, id, effects) {
  const move = MOVES[id];
  const dmg = damageFor(attacker, id);
  const blocking = defender.state === 'block' && defender.onGround &&
    Math.sign(defender.facing) === -Math.sign(attacker.facing);
  if (blocking) {
    defender.hp = Math.max(1, defender.hp - CHIP_DAMAGE);
    defender.state = 'blockstun';
    defender.stateT = 0;
    defender.attack = null;
    defender.vx = move.knockback * 0.35 * Math.sign(attacker.facing);
    defender.energy = Math.min(MAX_ENERGY, defender.energy + ENERGY_ON_BLOCK);
    effects.blockSpark(defender.x - defender.facing * defender.def.width / 2, defender.y - 70);
    return 'block';
  }
  defender.hp = Math.max(0, defender.hp - dmg);
  defender.state = 'hitstun';
  defender.stateT = 0;
  defender.attack = null;
  defender.vx = move.knockback * Math.sign(attacker.facing);
  if (move.launch) {
    defender.vy = -move.launch;
    defender.onGround = false;
  }
  defender.energy = Math.min(MAX_ENERGY, defender.energy + ENERGY_ON_HIT_TAKEN);
  attacker.energy = Math.min(MAX_ENERGY, attacker.energy + ENERGY_ON_HIT_DEALT);
  defender.flash = 0.12;
  effects.hitSpark(defender.x, defender.y - 70, attacker.def.boltColor);
  effects.damageNumber(defender.x, defender.y - defender.def.height - 14, dmg);
  if (defender.hp <= 0) {
    defender.state = 'ko';
    defender.stateT = 0;
    defender.vy = -420;
    defender.onGround = false;
  }
  return 'hit';
}

export function updateFighter(f, foe, input, dt, effects, audio) {
  f.stateT += dt;
  if (f.flash > 0) f.flash -= dt;
  if (f.denyFlash > 0) f.denyFlash -= dt;
  // An attack pressed while busy is buffered, not dropped: it comes out
  // the moment the fighter recovers (within a 0.3s window).
  if (f.buffer) {
    f.buffer.age += dt;
    if (f.buffer.age > 0.3) f.buffer = null;
  }
  const pressedAttack = input.jab ? 'jab' : input.kick ? 'kick'
    : input.bolt ? 'bolt' : input.uppercut ? 'uppercut' : null;
  if (pressedAttack && (f.state === 'attack' || f.state === 'hitstun' || f.state === 'blockstun')) {
    f.buffer = { id: pressedAttack, age: 0 };
  }
  if (f.state === 'ko' || f.state === 'down') {
    // A knocked-out fighter slides, falls and stays down.
    f.x += f.vx * dt;
    f.vx *= 0.86;
    if (!f.onGround) {
      f.vy += GRAVITY * dt;
      f.y += f.vy * dt;
      if (f.y >= FLOOR_Y) { f.y = FLOOR_Y; f.vy = 0; f.onGround = true; f.state = 'down'; }
    }
    f.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, f.x));
    return;
  }

  // Face the opponent while standing on the ground and free to act.
  if (f.onGround && (f.state === 'idle' || f.state === 'walk' || f.state === 'block')) {
    f.facing = foe.x >= f.x ? 1 : -1;
  }

  switch (f.state) {
    case 'hitstun': {
      const dur = HITSTUN[f.attack ? f.attack.id : 'jab'] ?? 0.25;
      // Hitstun length belongs to the move that landed it; stored on the
      // fighter when the hit was applied (see applyHitTo below).
      const stun = f.stunDur ?? dur;
      if (f.stateT >= stun) { f.state = 'idle'; f.stateT = 0; }
      break;
    }
    case 'blockstun': {
      const stun = f.stunDur ?? 0.2;
      if (f.stateT >= stun) { f.state = 'idle'; f.stateT = 0; }
      break;
    }
    case 'attack': {
      const move = MOVES[f.attack.id];
      f.attack.t += dt;
      const total = move.startup + move.active + move.recovery;
      if (f.attack.id === 'bolt' && !f.attack.launched && f.attack.t >= move.startup) {
        f.attack.launched = true;
        effects.spawnBolt(f);
      }
      if (!f.attack.hasHit && f.attack.id !== 'bolt' &&
          f.attack.t >= move.startup && f.attack.t <= move.startup + move.active) {
        const box = attackBox(f);
        if (boxesOverlap(box, hurtbox(foe))) {
          f.attack.hasHit = true;
          const result = applyHit(f, foe, f.attack.id, effects);
          foe.stunDur = result === 'block'
            ? BLOCKSTUN[f.attack.id]
            : HITSTUN[f.attack.id];
          effects.hitstop(move.hitstop);
          if (result === 'hit' && audio) {
            if (f.attack.id === 'jab') audio.jab();
            else if (f.attack.id === 'kick') audio.kick();
          }
          if (result === 'block' && audio) audio.block();
        }
      }
      if (f.attack.t >= total) {
        const buffered = f.buffer;
        f.state = 'idle';
        f.stateT = 0;
        f.attack = null;
        f.buffer = null;
        if (buffered && f.onGround) startAttack(f, buffered.id, audio);
      }
      break;
    }
    default: {
      // Free to act: walk, jump, block, or start an attack.
      const speed = f.def.speed;
      let moveDir = 0;
      if (input.left) moveDir -= 1;
      if (input.right) moveDir += 1;
      if (input.block && f.onGround) {
        f.state = 'block';
        f.vx = 0;
      } else if (!f.onGround) {
        f.state = 'jump';
      } else if (moveDir !== 0) {
        f.state = 'walk';
        f.walkPhase += dt * 10;
        f.vx = moveDir * speed;
      } else {
        f.state = 'idle';
        f.vx = 0;
      }
      if (f.onGround && input.jump) {
        f.vy = -f.def.jump;
        f.onGround = false;
        f.state = 'jump';
        if (audio) audio.jump();
      }
      if (f.onGround && f.state !== 'block') {
        const queued = f.buffer ? f.buffer.id : null;
        f.buffer = null;
        if (queued) startAttack(f, queued, audio);
        else if (input.jab) startAttack(f, 'jab', audio);
        else if (input.kick) startAttack(f, 'kick', audio);
        else if (input.bolt) startAttack(f, 'bolt', audio);
        else if (input.uppercut) startAttack(f, 'uppercut', audio);
      }
      break;
    }
  }

  // Gravity and floor.
  if (!f.onGround) {
    f.vy += GRAVITY * dt;
    f.y += f.vy * dt;
    if (f.y >= FLOOR_Y) {
      f.y = FLOOR_Y;
      f.vy = 0;
      f.onGround = true;
      if (f.state === 'jump') { f.state = 'idle'; f.stateT = 0; }
    }
  }
  f.x += f.vx * dt;
  f.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, f.x));
}

// Keep the two fighters from walking through each other.
export function separateFighters(a, b) {
  const minGap = (a.def.width + b.def.width) / 2 - 4;
  const dx = b.x - a.x;
  if (Math.abs(dx) < minGap && a.y > FLOOR_Y - 140 && b.y > FLOOR_Y - 140) {
    const push = (minGap - Math.abs(dx)) / 2;
    const dir = dx >= 0 ? 1 : -1;
    a.x = Math.max(ARENA_LEFT, a.x - push * dir);
    b.x = Math.min(ARENA_RIGHT, b.x + push * dir);
  }
}
