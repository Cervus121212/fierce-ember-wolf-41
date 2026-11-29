// Ember & Frost — tuning, roster and move data.
// One file, one job: every number the fight balances on lives here.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const FLOOR_Y = 628;
export const GRAVITY = 2600;
export const ARENA_LEFT = 70;
export const ARENA_RIGHT = 1210;
export const ROUND_TIME = 60;
export const ROUNDS_TO_WIN = 2;
export const MAX_ENERGY = 100;
export const BOLT_COST = 25;
export const UPPERCUT_COST = 40;

// Fighters: three originals, distinct silhouette, colour and stat line.
// Ember — balanced flame duelist. Frost — fast, fragile ice striker.
// Boulder — slow, heavy stone brawler with the biggest fists in the arena.
export const FIGHTERS = {
  ember: {
    id: 'ember',
    name: 'EMBER',
    title: 'Flame Duelist',
    hp: 100,
    speed: 345,
    jump: 1010,
    jabDamage: 5,
    kickDamage: 9,
    boltDamage: 7,
    upperDamage: 14,
    boltSpeed: 640,
    boltColor: '#ff7a1a',
    boltGlow: '#ffd23e',
    color: '#ff6a00',
    dark: '#b83c00',
    light: '#ffb347',
    skin: '#f2c184',
    accent: '#ffe08a',
    height: 118,
    width: 46,
    desc: 'Balanced. Steady fire, steady fists.',
  },
  frost: {
    id: 'frost',
    name: 'FROST',
    title: 'Ice Striker',
    hp: 90,
    speed: 405,
    jump: 1080,
    jabDamage: 4,
    kickDamage: 7,
    boltDamage: 6,
    upperDamage: 12,
    boltSpeed: 790,
    boltColor: '#37c8ff',
    boltGlow: '#bdf3ff',
    color: '#19a7e8',
    dark: '#0a5e8f',
    light: '#7fe3ff',
    skin: '#cfe9f5',
    accent: '#e8fbff',
    height: 128,
    width: 38,
    desc: 'Fastest feet, sharpest bolts, thinnest ice.',
  },
  boulder: {
    id: 'boulder',
    name: 'BOULDER',
    title: 'Stone Brawler',
    hp: 120,
    speed: 265,
    jump: 900,
    jabDamage: 7,
    kickDamage: 12,
    boltDamage: 9,
    upperDamage: 18,
    boltSpeed: 470,
    boltColor: '#9fe870',
    boltGlow: '#e4ffb0',
    color: '#6f9e3e',
    dark: '#3c5c1e',
    light: '#a8d97a',
    skin: '#8a7a5c',
    accent: '#d8c690',
    height: 108,
    width: 62,
    desc: 'Slow, heavy — every hit a landslide.',
  },
};

export const FIGHTER_ORDER = ['ember', 'frost', 'boulder'];

// Move frame data in seconds. Distinct reach and recovery per move:
// jab is fast and short, kick reaches further but recovers slower,
// bolt fights from across the stage, uppercut is close, slow and huge.
export const MOVES = {
  jab: {
    startup: 0.08, active: 0.08, recovery: 0.13,
    range: 78, height: 46, knockback: 130, hitstop: 0.06, launch: 0,
  },
  kick: {
    startup: 0.15, active: 0.10, recovery: 0.22,
    range: 118, height: 40, knockback: 280, hitstop: 0.09, launch: 0,
  },
  bolt: {
    startup: 0.17, active: 0.05, recovery: 0.26,
    range: 0, height: 0, knockback: 0, hitstop: 0, launch: 0,
  },
  uppercut: {
    startup: 0.13, active: 0.13, recovery: 0.32,
    range: 86, height: 96, knockback: 340, hitstop: 0.11, launch: 620,
  },
};

export const HITSTUN = { jab: 0.22, kick: 0.34, bolt: 0.30, uppercut: 0.55 };
export const BLOCKSTUN = { jab: 0.14, kick: 0.22, bolt: 0.20, uppercut: 0.34 };
export const CHIP_DAMAGE = 1;
export const ENERGY_ON_HIT_DEALT = 7;
export const ENERGY_ON_HIT_TAKEN = 5;
export const ENERGY_ON_BLOCK = 3;
