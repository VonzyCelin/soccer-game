// Striker Bay — Golden Boot Derby: shared constants, clubs, difficulty
// presets and stadium looks. Everything here is a plain value: no logic
// lives in this file, so the match engine and the renderer can share one
// source of truth for sizes, speeds and colours.

export const STEP = 1 / 60;

// The pitch is measured in metres, 120 long and 68 wide, with the goals
// centred on the two short ends.
export const PITCH_W = 120;
export const PITCH_H = 68;
export const GOAL_MOUTH = 14;
export const GOAL_DEPTH = 4;
export const CROSSBAR_H = 3;
export const PLAYER_R = 1.6;
export const BALL_R = 0.9;
export const CENTRE_R = 8;
export const PENALTY_SPOT = 12;

// A regulation derby here is two minutes; extra time is a thirty-second
// golden-goal period, then a shootout.
export const MATCH_SECONDS = 120;
export const HALF_SECONDS = 60;
export const EXTRA_SECONDS = 30;
export const BEST_KEY = 'striker-bay-best';
export const GAME_NAME = 'STRIKER BAY';
export const GAME_TAGLINE = 'Golden Boot Derby';

// Movement and ball numbers, tuned so a sprint beats a jog but a tired
// player cannot chase forever.
export const DRIBBLE_SPEED = 19;
export const SPRINT_SPEED = 26;
export const OFF_BALL_SPEED = 21;
export const GK_SPEED = 20;
export const SPRINT_DRAIN = 26;
export const SPRINT_REGEN = 15;
export const TIRED_BELOW = 22;
export const BALL_FRICTION = 8;
export const BALL_DRAG = 0.32;
export const BALL_GRAVITY = 30;
export const SHOT_MIN = 46;
export const SHOT_MAX = 84;
export const PASS_SPEED = 40;
export const THROUGH_SPEED = 48;
export const SHOT_CHARGE_TIME = 0.75;
export const CONTROL_RADIUS = 2.4;
export const TACKLE_RANGE = 2.6;
export const TACKLE_COOLDOWN = 0.9;

// Event tags the engine returns from each step so the loop can answer
// with the right sound, banner or commentary line.
export const EV = {
  none: 0,
  kick: 1,
  pass: 2,
  through: 4,
  goal: 8,
  save: 16,
  whistle: 32,
  half: 64,
  full: 128,
  out: 256,
  tackle: 512,
  foul: 1024,
  shootoutGoal: 2048,
  shootoutMiss: 4096,
  shootoutSave: 8192,
  cheer: 16384,
};

// Difficulty changes how quick and how brave the computer side is.
export const DIFFICULTIES = [
  {
    id: 'amateur',
    label: 'AMATEUR',
    blurb: 'A gentle derby. The Foxes press late and the keeper naps.',
    aiSpeed: 0.82,
    aiReact: 0.85,
    gkSave: 0.55,
    press: 0.45,
    foul: 0.05,
  },
  {
    id: 'pro',
    label: 'PRO',
    blurb: 'A proper contest. Quick pressing, a keeper who reads shots.',
    aiSpeed: 1.0,
    aiReact: 0.45,
    gkSave: 0.75,
    press: 0.7,
    foul: 0.12,
  },
  {
    id: 'legend',
    label: 'LEGEND',
    blurb: 'Relentless. The Wolves hunt in pairs and the keeper is a wall.',
    aiSpeed: 1.14,
    aiReact: 0.22,
    gkSave: 0.9,
    press: 0.95,
    foul: 0.2,
  },
];

// Day, dusk and night change the sky, the stands and the floodlights.
export const STADIUMS = [
  {
    id: 'day',
    label: 'DAY',
    skyTop: '#79c4f2',
    skyBottom: '#cfeefb',
    stand: '#3f6d9e',
    standRoof: '#2c4f76',
    pitchA: '#43a844',
    pitchB: '#3b9a3d',
    line: '#f4fbf4',
    flood: false,
  },
  {
    id: 'dusk',
    label: 'DUSK',
    skyTop: '#ff9e57',
    skyBottom: '#7d4a86',
    stand: '#4a3a63',
    standRoof: '#332747',
    pitchA: '#37973c',
    pitchB: '#2f8a35',
    line: '#f8f3e8',
    flood: true,
  },
  {
    id: 'night',
    label: 'NIGHT',
    skyTop: '#0b1838',
    skyBottom: '#1d3a6b',
    stand: '#22304f',
    standRoof: '#141f38',
    pitchA: '#2f8f3a',
    pitchB: '#287f33',
    line: '#eef7ee',
    flood: true,
  },
];

// Two invented clubs. Bay Gulls attack the right-hand goal first;
// Dune Wolves attack the left.
export const CLUBS = [
  {
    id: 0,
    name: 'BAY GULLS',
    short: 'BAY',
    shirt: '#2fb7ec',
    shirtDark: '#0d7fae',
    shorts: '#f5f8fa',
    socks: '#2fb7ec',
    keeper: '#d8f23a',
    players: [
      { role: 'GK', num: 1, name: 'Harbor', home: { x: 6, y: 34 } },
      { role: 'DF', num: 4, name: 'Kelp', home: { x: 30, y: 16 } },
      { role: 'DF', num: 5, name: 'Brine', home: { x: 30, y: 52 } },
      { role: 'MF', num: 7, name: 'Gale', home: { x: 56, y: 34 } },
      { role: 'FW', num: 9, name: 'Tern', home: { x: 76, y: 34 } },
    ],
  },
  {
    id: 1,
    name: 'DUNE WOLVES',
    short: 'DUN',
    shirt: '#ff9f2e',
    shirtDark: '#c96a08',
    shorts: '#26232e',
    socks: '#ff9f2e',
    keeper: '#e05fd0',
    players: [
      { role: 'GK', num: 1, name: 'Sirocco', home: { x: 114, y: 34 } },
      { role: 'DF', num: 3, name: 'Mirage', home: { x: 90, y: 16 } },
      { role: 'DF', num: 6, name: 'Jackal', home: { x: 90, y: 52 } },
      { role: 'MF', num: 8, name: 'Fang', home: { x: 64, y: 34 } },
      { role: 'FW', num: 10, name: 'Dune', home: { x: 44, y: 34 } },
    ],
  },
];

/**
 * Where the pitch sits on a canvas of `w` x `h`: the scoreboard bar on
 * top, stands around the pitch, the pitch fitted whole and centred.
 * Returns the pixel scale (metres -> px) and the pixel origin of (0, 0).
 */
export function computeView(w, h) {
  const hudH = 52;
  const standTop = 18;
  const standBottom = 26;
  const side = 20;
  const areaX = side;
  const areaY = hudH + standTop;
  const areaW = Math.max(60, w - side * 2);
  const areaH = Math.max(60, h - hudH - standTop - standBottom);
  const scale = Math.min(areaW / PITCH_W, areaH / PITCH_H);
  const pitchW = PITCH_W * scale;
  const pitchH = PITCH_H * scale;
  const ox = areaX + (areaW - pitchW) / 2;
  const oy = areaY + (areaH - pitchH) / 2;
  return { w, h, hudH, scale, ox, oy, pitchW, pitchH };
}

/** Pixel position of a world point under a view. */
export function toScreen(view, x, y) {
  return { x: view.ox + x * view.scale, y: view.oy + y * view.scale };
}

/** World point under a pixel position (for the mouse). */
export function toWorld(view, px, py) {
  return { x: (px - view.ox) / view.scale, y: (py - view.oy) / view.scale };
}

/** Seconds as a match clock, e.g. 01:37. */
export function clockText(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}
