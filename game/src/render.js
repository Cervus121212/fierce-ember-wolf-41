// All canvas drawing: the Stormbridge stage, the three fighters with
// distinct silhouettes, hit sparks, and every screen (title, select,
// fight HUD, pause, K.O. and match end). No images are loaded; every
// pixel is drawn from code.

import { VIEW_W, VIEW_H, FLOOR_Y, FIGHTER_ORDER, FIGHTERS, MAX_ENERGY } from './config.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, s, x, y, size, color, align = 'center', weight = 'bold', font = 'Arial, sans-serif') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function outlineText(ctx, s, x, y, size, color, align = 'center', weight = 'bold') {
  ctx.font = `${weight} ${size}px Arial, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(2, size / 9);
  ctx.strokeStyle = 'rgba(8,6,18,0.9)';
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

// ---- stage ----

function drawStage(ctx, t, fx) {
  // Dusk sky.
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, '#1b1440');
  sky.addColorStop(0.45, '#4b2a5e');
  sky.addColorStop(0.72, '#a34a3c');
  sky.addColorStop(1, '#2a1a2e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Low sun and clouds.
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(1060, 300, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,179,71,0.25)';
  ctx.beginPath();
  ctx.arc(1060, 300, 84, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  for (const [cx, cy, cw] of [[220, 130, 260], [520, 90, 320], [820, 160, 240]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw / 2, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Distant mountains.
  ctx.fillStyle = '#241a38';
  ctx.beginPath();
  ctx.moveTo(0, 470);
  ctx.lineTo(180, 300);
  ctx.lineTo(360, 470);
  ctx.lineTo(560, 320);
  ctx.lineTo(760, 470);
  ctx.lineTo(980, 290);
  ctx.lineTo(1180, 470);
  ctx.lineTo(1280, 400);
  ctx.lineTo(1280, 720);
  ctx.lineTo(0, 720);
  ctx.closePath();
  ctx.fill();

  // Snow caps.
  ctx.fillStyle = 'rgba(230,240,255,0.75)';
  for (const [px, py, s] of [[180, 300, 26], [560, 320, 22], [980, 290, 28]]) {
    ctx.beginPath();
    ctx.moveTo(px - s, py + 18);
    ctx.lineTo(px, py);
    ctx.lineTo(px + s, py + 18);
    ctx.closePath();
    ctx.fill();
  }

  // Bridge deck and posts.
  ctx.fillStyle = '#3a2a1c';
  ctx.fillRect(0, FLOOR_Y, VIEW_W, VIEW_H - FLOOR_Y);
  ctx.fillStyle = '#54401f';
  for (let x = 0; x < VIEW_W; x += 64) {
    ctx.fillRect(x + 2, FLOOR_Y, 60, 10);
    ctx.fillRect(x + 2, FLOOR_Y + 10, 60, 3);
  }
  ctx.fillStyle = '#2c1e12';
  ctx.fillRect(0, FLOOR_Y + 56, VIEW_W, 6);
  for (const px of [40, 1240]) {
    ctx.fillStyle = '#4a3421';
    ctx.fillRect(px, FLOOR_Y - 130, 16, 130);
    ctx.fillStyle = '#6b4c2c';
    ctx.beginPath();
    ctx.arc(px + 8, FLOOR_Y - 132, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // Torches with flickering flames.
  for (const tx of [150, 1130]) {
    ctx.fillStyle = '#3a2a1c';
    ctx.fillRect(tx - 4, FLOOR_Y - 84, 8, 84);
    const fl = 1 + Math.sin(t * 9 + tx) * 0.12;
    const flame = ctx.createRadialGradient(tx, FLOOR_Y - 96, 2, tx, FLOOR_Y - 96, 26 * fl);
    flame.addColorStop(0, '#ffe08a');
    flame.addColorStop(0.5, '#ff7a1a');
    flame.addColorStop(1, 'rgba(255,80,10,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.arc(tx, FLOOR_Y - 96, 26 * fl, 0, Math.PI * 2);
    ctx.fill();
  }

  // Floating embers.
  for (const e of fx.embers) {
    const alpha = Math.max(0, 1 - e.t / e.life);
    ctx.globalAlpha = alpha * 0.85;
    ctx.fillStyle = e.color;
    ctx.beginPath();
    ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---- fighters ----

function limb(ctx, x1, y1, x2, y2, w, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawFighter(ctx, f, t) {
  const d = f.def;
  const dir = f.facing;
  const x = f.x;
  const y = f.y;
  const h = d.height;
  const bob = f.state === 'idle' ? Math.sin(t * 3 + x) * 2 : 0;
  const flash = f.flash > 0;
  const body = flash ? '#ffffff' : d.color;
  const dark = flash ? '#ffffff' : d.dark;
  const light = flash ? '#ffe9a8' : d.light;

  ctx.save();
  if (f.state === 'down' || f.state === 'ko') {
    // Lying flat on the deck, knocked out.
    ctx.translate(x, y - 14);
    ctx.rotate(dir * 0.06);
    ctx.fillStyle = dark;
    rr(ctx, -d.width / 2 - 8, -26, d.width + 34, 26, 10);
    ctx.fill();
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(-d.width / 2 - 14, -12, 15, 0, Math.PI * 2);
    ctx.fill();
    // Dizzy stars.
    ctx.fillStyle = '#ffe08a';
    for (let i = 0; i < 3; i++) {
      const a = t * 2 + i * 2.1;
      ctx.beginPath();
      ctx.arc(-d.width / 2 - 14 + Math.cos(a) * 26, -34 + Math.sin(a) * 8, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  const crouch = f.state === 'block' ? 10 : 0;
  const hipY = y - h * 0.52 - crouch + bob;
  const headY = y - h + 8 - crouch + bob;
  const shoulderY = hipY - h * 0.26;

  // Legs.
  let frontFootX = x + dir * 16;
  let backFootX = x - dir * 14;
  let frontKneeY = y - h * 0.24;
  let backKneeY = y - h * 0.24;
  if (f.state === 'walk') {
    const s = Math.sin(f.walkPhase);
    frontFootX = x + dir * (10 + s * 14);
    backFootX = x - dir * (10 - s * 14);
    frontKneeY = y - h * 0.24 - Math.max(0, s) * 8;
    backKneeY = y - h * 0.24 - Math.max(0, -s) * 8;
  }
  if (f.state === 'jump' || !f.onGround) {
    frontFootX = x + dir * 12;
    backFootX = x - dir * 12;
    frontKneeY = y - h * 0.34;
    backKneeY = y - h * 0.30;
  }
  if (f.state === 'attack' && f.attack && f.attack.id === 'kick') {
    const ext = Math.min(1, Math.max(0, (f.attack.t - 0.15) / 0.05));
    frontFootX = x + dir * (16 + ext * 78);
    frontKneeY = y - h * 0.42;
  }
  limb(ctx, x - dir * 4, hipY, (backFootX + x) / 2, backKneeY, 11, dark);
  limb(ctx, (backFootX + x) / 2, backKneeY, backFootX, y - 2, 10, dark);
  limb(ctx, x + dir * 4, hipY, (frontFootX + x) / 2, frontKneeY, 11, body);
  limb(ctx, (frontFootX + x) / 2, frontKneeY, frontFootX, y - 2, 10, body);

  // Torso — silhouette differs per fighter.
  ctx.fillStyle = body;
  if (d.id === 'boulder') {
    rr(ctx, x - 30, shoulderY, 60, hipY - shoulderY + 6, 12);
    ctx.fill();
    ctx.fillStyle = light;
    rr(ctx, x - 30, shoulderY, 60, 12, 6);
    ctx.fill();
  } else if (d.id === 'frost') {
    ctx.beginPath();
    ctx.moveTo(x - 15, hipY);
    ctx.lineTo(x - 19, shoulderY);
    ctx.lineTo(x + 19, shoulderY);
    ctx.lineTo(x + 15, hipY);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.moveTo(x - 19, shoulderY);
    ctx.lineTo(x + 19, shoulderY);
    ctx.lineTo(x + 12, shoulderY + 14);
    ctx.lineTo(x - 12, shoulderY + 14);
    ctx.closePath();
    ctx.fill();
  } else {
    rr(ctx, x - 21, shoulderY, 42, hipY - shoulderY + 6, 10);
    ctx.fill();
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.moveTo(x - 21, shoulderY + 6);
    ctx.lineTo(x + 21, shoulderY + 6);
    ctx.lineTo(x + 14, shoulderY + 20);
    ctx.lineTo(x - 14, shoulderY + 20);
    ctx.closePath();
    ctx.fill();
  }
  // Belt.
  ctx.fillStyle = d.accent;
  ctx.fillRect(x - d.width / 2 + 2, hipY - 4, d.width - 4, 7);

  // Arms — pose depends on the move.
  const armY = shoulderY + 8;
  let frontHand = { x: x + dir * 20, y: armY + 22 };
  let backHand = { x: x - dir * 18, y: armY + 26 };
  if (f.state === 'block') {
    frontHand = { x: x + dir * 26, y: armY - 6 };
    backHand = { x: x + dir * 22, y: armY + 18 };
  } else if (f.state === 'attack' && f.attack) {
    const a = f.attack;
    if (a.id === 'jab') {
      const ext = Math.min(1, Math.max(0, (a.t - 0.08) / 0.04));
      frontHand = { x: x + dir * (20 + ext * 52), y: armY + 4 };
    } else if (a.id === 'bolt') {
      frontHand = { x: x + dir * 34, y: armY - 2 };
      backHand = { x: x + dir * 30, y: armY + 12 };
    } else if (a.id === 'uppercut') {
      const ext = Math.min(1, Math.max(0, (a.t - 0.13) / 0.05));
      frontHand = { x: x + dir * 18, y: armY - ext * 62 };
    } else if (a.id === 'kick') {
      frontHand = { x: x - dir * 14, y: armY + 18 };
    }
  }
  limb(ctx, x - dir * 6, armY, (backHand.x + x) / 2, (backHand.y + armY) / 2, 9, dark);
  limb(ctx, (backHand.x + x) / 2, (backHand.y + armY) / 2, backHand.x, backHand.y, 8, dark);
  limb(ctx, x + dir * 6, armY, (frontHand.x + x) / 2, (frontHand.y + armY) / 2, 9, body);
  limb(ctx, (frontHand.x + x) / 2, (frontHand.y + armY) / 2, frontHand.x, frontHand.y, 8, body);
  // Fists.
  ctx.fillStyle = d.id === 'boulder' ? light : d.skin;
  ctx.beginPath();
  ctx.arc(frontHand.x, frontHand.y, d.id === 'boulder' ? 11 : 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(backHand.x, backHand.y, d.id === 'boulder' ? 10 : 7, 0, Math.PI * 2);
  ctx.fill();

  // Bolt charge glow in the hands.
  if (f.state === 'attack' && f.attack && f.attack.id === 'bolt' && f.attack.t < 0.22) {
    const g = ctx.createRadialGradient(frontHand.x, frontHand.y, 2, frontHand.x, frontHand.y, 30);
    g.addColorStop(0, d.boltGlow);
    g.addColorStop(0.5, d.boltColor);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(frontHand.x, frontHand.y, 30, 0, Math.PI * 2);
    ctx.fill();
  }

  // Head with a distinct crest per fighter.
  ctx.fillStyle = d.skin;
  ctx.beginPath();
  ctx.arc(x + dir * 2, headY, 15, 0, Math.PI * 2);
  ctx.fill();
  if (d.id === 'ember') {
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.moveTo(x - 12, headY - 8);
    ctx.quadraticCurveTo(x + dir * 2, headY - 34 - Math.sin(t * 6) * 3, x + 14, headY - 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.moveTo(x - 6, headY - 10);
    ctx.quadraticCurveTo(x, headY - 24, x + 8, headY - 10);
    ctx.closePath();
    ctx.fill();
  } else if (d.id === 'frost') {
    ctx.fillStyle = '#bdf3ff';
    ctx.beginPath();
    ctx.moveTo(x - 12, headY - 10);
    ctx.lineTo(x - 6, headY - 30);
    ctx.lineTo(x, headY - 12);
    ctx.lineTo(x + 6, headY - 32);
    ctx.lineTo(x + 12, headY - 10);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = '#5c4a2e';
    ctx.beginPath();
    ctx.moveTo(x - 14, headY - 6);
    ctx.lineTo(x - 14, headY - 16);
    ctx.lineTo(x + 14, headY - 16);
    ctx.lineTo(x + 14, headY - 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = light;
    ctx.fillRect(x - 14, headY - 18, 28, 4);
  }
  // Eye.
  ctx.fillStyle = '#1a1026';
  ctx.beginPath();
  ctx.arc(x + dir * 8, headY - 1, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Block shield shimmer.
  if (f.state === 'block' || f.state === 'blockstun') {
    ctx.strokeStyle = 'rgba(159,216,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x + dir * 30, y - h / 2, 44, -Math.PI / 2.4, Math.PI / 2.4);
    ctx.stroke();
  }
  ctx.restore();
}

// ---- effects ----

function drawEffects(ctx, fx) {
  for (const b of fx.bolts) {
    const g = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, b.r * 2.4);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, b.glow);
    g.addColorStop(0.7, b.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of fx.sparks) {
    ctx.globalAlpha = Math.max(0, 1 - s.t / s.life);
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const n of fx.numbers) {
    ctx.globalAlpha = Math.max(0, 1 - n.t / n.life);
    outlineText(ctx, `-${n.value}`, n.x, n.y, 26, '#ffe08a');
  }
  ctx.globalAlpha = 1;
}

// ---- HUD ----

function healthBar(ctx, x, y, w, frac, color, flip) {
  ctx.fillStyle = 'rgba(8,6,18,0.85)';
  rr(ctx, x - 3, y - 3, w + 6, 26, 8);
  ctx.fill();
  const fw = Math.max(0, w * frac);
  ctx.fillStyle = frac < 0.25 ? '#ff3b30' : color;
  if (flip) {
    rr(ctx, x + w - fw, y, fw, 20, 6);
  } else {
    rr(ctx, x, y, fw, 20, 6);
  }
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(x + (flip ? w - fw : 0), y, fw, 5);
}

function energyBar(ctx, x, y, w, frac, color, flip) {
  ctx.fillStyle = 'rgba(8,6,18,0.85)';
  rr(ctx, x - 2, y - 2, w + 4, 12, 6);
  ctx.fill();
  const fw = Math.max(0, w * frac);
  ctx.fillStyle = color;
  if (flip) rr(ctx, x + w - fw, y, fw, 8, 4);
  else rr(ctx, x, y, fw, 8, 4);
  ctx.fill();
}

export function drawHud(ctx, g) {
  const { p1, p2, timer, round } = g;
  // Health.
  healthBar(ctx, 40, 26, 480, p1.hp / p1.maxHp, p1.def.color, false);
  healthBar(ctx, 760, 26, 480, p2.hp / p2.maxHp, p2.def.color, true);
  text(ctx, 'P1 · ' + p1.def.name, 44, 66, 20, '#ffffff', 'left');
  text(ctx, p2.def.name + ' · P2', 1236, 66, 20, '#ffffff', 'right');
  // Timer.
  ctx.fillStyle = 'rgba(8,6,18,0.85)';
  ctx.beginPath();
  ctx.arc(640, 40, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffe08a';
  ctx.lineWidth = 3;
  ctx.stroke();
  outlineText(ctx, String(Math.max(0, Math.ceil(timer))), 640, 42, 28, '#ffffff');
  text(ctx, 'ROUND ' + round, 640, 84, 15, '#ffe08a');
  // Round pips.
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = i < p1.roundsWon ? '#ffd23e' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(56 + i * 22, 92, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = i < p2.roundsWon ? '#ffd23e' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(1224 - i * 22, 92, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  // Energy meters.
  energyBar(ctx, 40, 104, 300, p1.energy / MAX_ENERGY, '#ffd23e', false);
  energyBar(ctx, 940, 104, 300, p2.energy / MAX_ENERGY, '#ffd23e', true);
  text(ctx, 'ENERGY', 44, 128, 12, '#ffe08a', 'left');
  text(ctx, 'ENERGY', 1236, 128, 12, '#ffe08a', 'right');
  if (p1.denyFlash > 0 || p2.denyFlash > 0) {
    const who = p1.denyFlash > 0 ? 'P1' : 'P2';
    outlineText(ctx, who + ' NEEDS ENERGY', 640, 150, 18, '#ff8a7a');
  }
}

// The fight world under the camera: zoomed on the midpoint between the
// fighters so the duel fills the frame instead of rattling around in
// an empty arena.
function drawWorld(ctx, g, t, fx) {
  ctx.save();
  if (fx.shake > 0) {
    ctx.translate((Math.random() - 0.5) * fx.shake, (Math.random() - 0.5) * fx.shake);
  }
  const midX = Math.max(474, Math.min(806, (g.p1.x + g.p2.x) / 2));
  ctx.translate(640, 470);
  ctx.scale(1.35, 1.35);
  ctx.translate(-midX, -520);
  drawStage(ctx, t, fx);
  drawFighter(ctx, g.p2, t);
  drawFighter(ctx, g.p1, t);
  drawEffects(ctx, fx);
  ctx.restore();
}

export function drawFight(ctx, g, t, fx) {
  drawWorld(ctx, g, t, fx);
  drawHud(ctx, g);
  if (g.phase === 'intro') {
    outlineText(ctx, 'ROUND ' + g.round, 640, 300, 64, '#ffffff');
    outlineText(ctx, g.introText, 640, 372, 40, '#ffd23e');
  }
  if (g.phase === 'ko') {
    outlineText(ctx, 'K.O.!', 640, 300, 96, '#ff3b30');
    outlineText(ctx, g.koText, 640, 384, 30, '#ffffff');
  }
  if (g.phase === 'paused') {
    ctx.fillStyle = 'rgba(8,6,18,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    outlineText(ctx, 'PAUSED', 640, 280, 64, '#ffe08a');
    text(ctx, 'P — resume · R — restart match · Q — back to title', 640, 350, 20, '#ffffff');
  }
}

function button(ctx, x, y, w, h, label, hover) {
  ctx.fillStyle = hover ? '#ffd23e' : 'rgba(8,6,18,0.8)';
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 2;
  ctx.stroke();
  outlineText(ctx, label, x + w / 2, y + h / 2 + 1, 22, hover ? '#1a1026' : '#ffe08a');
  return { x, y, w, h };
}

export function drawTitle(ctx, t, input) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#1b1440');
  g.addColorStop(0.6, '#4b2a5e');
  g.addColorStop(1, '#2a1a2e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Twin banners.
  ctx.fillStyle = '#ff6a00';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(300, 0);
  ctx.lineTo(180, 130);
  ctx.lineTo(0, 130);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#19a7e8';
  ctx.beginPath();
  ctx.moveTo(1280, 0);
  ctx.lineTo(980, 0);
  ctx.lineTo(1100, 130);
  ctx.lineTo(1280, 130);
  ctx.closePath();
  ctx.fill();

  outlineText(ctx, 'EMBER & FROST', 640, 190, 84, '#ffe08a');
  text(ctx, 'CLASH OF THE TWIN STORMS', 640, 252, 26, '#ffffff');
  text(ctx, 'A two-player fighting game — same keyboard, same screen, no mercy.', 640, 296, 19, '#d8c8f0');
  const pulse = 0.65 + Math.sin(t * 4) * 0.35;
  ctx.globalAlpha = pulse;
  text(ctx, 'PRESS ENTER  or  CLICK FIGHT', 640, 380, 26, '#ffd23e');
  ctx.globalAlpha = 1;

  const hover = input.mouse.x > 490 && input.mouse.x < 790 && input.mouse.y > 420 && input.mouse.y < 478;
  button(ctx, 490, 420, 300, 58, '⚔  FIGHT  ⚔', hover);

  text(ctx, 'P1 — A/D move · W jump · S block · F jab · G kick · H bolt · T uppercut', 640, 540, 17, '#ffffff');
  text(ctx, 'P2 — ←/→ move · ↑ jump · ↓ block · , jab · . kick · / bolt · M uppercut', 640, 568, 17, '#ffffff');
  text(ctx, 'Best of 3 rounds · 60 seconds a round · First to 2 round wins takes the match', 640, 606, 16, '#c9b8e8');
  text(ctx, 'P pause · M mute · R rematch after K.O.', 640, 634, 15, '#9d8cc0');
}

function statBar(ctx, x, y, w, label, frac, color) {
  text(ctx, label, x, y, 12, '#c9b8e8', 'left');
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  ctx.fillRect(x + 62, y - 5, w, 10);
  ctx.fillStyle = color;
  ctx.fillRect(x + 62, y - 5, Math.max(0, w * frac), 10);
}

function fighterCard(ctx, def, x, y, w, h, selected, cursor, t) {
  ctx.fillStyle = selected ? 'rgba(255,210,62,0.18)' : 'rgba(8,6,18,0.7)';
  rr(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = selected ? '#ffd23e' : cursor ? '#ffffff' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = selected ? 4 : 2;
  ctx.stroke();
  // Mini portrait: same silhouette language as the fight.
  const cx = x + w / 2;
  const cy = y + 96;
  ctx.fillStyle = def.color;
  ctx.beginPath();
  ctx.arc(cx, cy - 26, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = def.light;
  if (def.id === 'ember') {
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy - 40);
    ctx.quadraticCurveTo(cx, cy - 66, cx + 18, cy - 40);
    ctx.closePath();
    ctx.fill();
  } else if (def.id === 'frost') {
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy - 40);
    ctx.lineTo(cx - 6, cy - 62);
    ctx.lineTo(cx, cy - 44);
    ctx.lineTo(cx + 6, cy - 64);
    ctx.lineTo(cx + 16, cy - 40);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillRect(cx - 20, cy - 48, 40, 10);
  }
  rr(ctx, cx - 26, cy, 52, 52, 10);
  ctx.fill();
  outlineText(ctx, def.name, cx, y + 176, 26, '#ffffff');
  text(ctx, def.title, cx, y + 204, 15, def.light);
  statBar(ctx, x + 24, y + 232, w - 110, 'POWER', (def.jabDamage + def.kickDamage) / 24, '#ff6a00');
  statBar(ctx, x + 24, y + 254, w - 110, 'SPEED', def.speed / 420, '#19a7e8');
  statBar(ctx, x + 24, y + 276, w - 110, 'HEALTH', def.hp / 120, '#9fe870');
  text(ctx, def.desc, cx, y + 306, 13, '#d8c8f0');
  return { x, y, w, h };
}

export function drawSelect(ctx, sel, input, t) {
  ctx.fillStyle = '#1b1440';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  outlineText(ctx, 'CHOOSE YOUR FIGHTER', 640, 70, 44, '#ffe08a');
  text(ctx, 'P1 picks with A / D and confirms with F · P2 picks with ← / → and confirms with ,', 640, 112, 17, '#ffffff');

  const cards = [];
  FIGHTER_ORDER.forEach((id, i) => {
    const x = 190 + i * 300;
    cards.push({ id, rect: fighterCard(ctx, FIGHTERS[id], x, 150, 260, 330, false, false, t) });
  });
  // Cursor frames.
  for (const side of [0, 1]) {
    const pick = sel[side];
    const idx = FIGHTER_ORDER.indexOf(pick.cursor);
    const x = 190 + idx * 300;
    ctx.strokeStyle = side === 0 ? '#ff6a00' : '#19a7e8';
    ctx.lineWidth = 5;
    rr(ctx, x - 8, 142, 276, 346, 16);
    ctx.stroke();
    text(ctx, side === 0 ? 'P1' : 'P2', x + 130, 512, 22, side === 0 ? '#ff9a3c' : '#7fe3ff');
    if (pick.locked) text(ctx, '✓ ' + FIGHTERS[pick.cursor].name + ' LOCKED', x + 130, 540, 16, '#ffd23e');
  }
  const both = sel[0].locked && sel[1].locked;
  const hover = input.mouse.x > 490 && input.mouse.x < 790 && input.mouse.y > 580 && input.mouse.y < 638;
  if (both) {
    button(ctx, 490, 580, 300, 58, 'START FIGHT', hover);
  } else {
    text(ctx, 'Both players must lock a fighter to begin.', 640, 606, 17, '#c9b8e8');
  }
  return cards;
}

export function drawMatchEnd(ctx, g, input) {
  drawWorld(ctx, g, 1.2, g.fx);
  ctx.fillStyle = 'rgba(8,6,18,0.45)';
  ctx.fillRect(0, 0, VIEW_W, 250);
  const winner = g.p1.roundsWon > g.p2.roundsWon ? g.p1 : g.p2;
  const loser = winner === g.p1 ? g.p2 : g.p1;
  outlineText(ctx, winner.def.name + ' WINS THE MATCH', 640, 130, 56, '#ffd23e');
  text(ctx, `${winner.roundsWon} — ${loser.roundsWon}  ·  ${winner.def.name} takes the Stormbridge crown`, 640, 190, 20, '#ffffff');
  const h1 = input.mouse.x > 380 && input.mouse.x < 620 && input.mouse.y > 560 && input.mouse.y < 618;
  const h2 = input.mouse.x > 660 && input.mouse.x < 900 && input.mouse.y > 560 && input.mouse.y < 618;
  button(ctx, 380, 560, 240, 58, 'REMATCH (R)', h1);
  button(ctx, 660, 560, 240, 58, 'TITLE (Q)', h2);
  text(ctx, 'Press R to run it back with the same fighters.', 640, 660, 16, '#c9b8e8');
}
