// Striker Bay — the screenshot scenes behind ?shot=start|play|goal|end.
// Each scene plays the real rules forward from a fresh match, steered by a
// simple autopilot that chases the ball, dribbles at goal and shoots in
// range, so every frame is what a real match looks like and the same seed
// always gives the same frame.

import { PITCH_H, STEP } from './settings.js';
import { attackGoalX, stepMatch } from './engine.js';
import { createRandom, dist } from './rng.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

// A fixed-seed generator for the autopilot's choices, re-seeded at the
// start of every staged scene, so a scene is the same on every load.
let rng = createRandom(42424242);

function idleControl() {
  return {
    move: { x: 0, y: 0 },
    sprint: false,
    shootHold: false,
    shootRelease: null,
    pass: false,
    through: false,
    tackle: false,
    clickPass: null,
    switch: false,
  };
}

/**
 * The autopilot's control for the home side: chase the ball, dribble at
 * the goal, shoot inside 24 metres, pass when pressed.
 */
export function autopilotControl(match) {
  const none = idleControl();
  const p = match.controlled;
  const b = match.ball;
  if (!p) return none;

  if (match.phase === 'freekick' && match.freeKick && match.freeKick.team === 0) {
    const gx = attackGoalX(0, match.attackDir);
    if (dist(p.x, p.y, gx, PITCH_H / 2) < 34) return { ...none, shootRelease: 0.7 };
    return { ...none, pass: true };
  }
  if (match.phase === 'shootout' && match.shootout) {
    const s = match.shootout;
    if (s.stage === 'aim' && s.kickerTeam === 0) {
      // Pick a corner for this kick, then shoot. A centred shot is too
      // easy for the keeper to read.
      const key = `${s.round}-${s.kickerTeam}`;
      if (s.autoAimKey !== key) {
        s.autoAimKey = key;
        s.aimY = PITCH_H / 2 + rng.pick([-1, 1]) * (3 + rng.next() * 2.5);
        s.diveSide = rng.pick([-1, 1]);
      }
      return { ...none, shootRelease: 0.6 + rng.next() * 0.25 };
    }
    if (s.stage === 'aim' && s.kickerTeam === 1) {
      // The keeper guesses a side for this kick and commits to it.
      const key = `${s.round}-${s.kickerTeam}`;
      if (s.autoAimKey !== key) {
        s.autoAimKey = key;
        s.diveSide = rng.pick([-1, 1]);
      }
      const targetY = PITCH_H / 2 + s.diveSide * 4;
      return { ...none, move: { x: 0, y: targetY > s.gk.y ? 1 : -1 } };
    }
    return none;
  }

  const gx = attackGoalX(0, match.attackDir);
  const gy = PITCH_H / 2;
  if (b.owner === p) {
    const dGoal = dist(p.x, p.y, gx, gy);
    const pressed = match.players.some((o) => o.team !== 0 && dist(o.x, o.y, p.x, p.y) < 5);
    if (dGoal < 20) {
      const ax = gx - p.x;
      const ay = gy - p.y;
      const am = Math.hypot(ax, ay) || 1;
      return { ...none, move: { x: ax / am, y: ay / am }, shootRelease: 0.6 + rng.next() * 0.3 };
    }
    if (pressed) {
      return { ...none, move: { x: (gx - p.x) / (dGoal || 1), y: (gy - p.y) / (dGoal || 1) }, through: true };
    }
    const weave = Math.sin(p.x * 0.11 + 1.3) * 5;
    const tx = gx - p.x;
    const ty = gy + weave - p.y;
    const m = Math.hypot(tx, ty) || 1;
    return { ...none, move: { x: tx / m, y: ty / m }, sprint: dGoal > 42 };
  }
  // Chase the ball, leading a moving ball slightly.
  const tx = (b.owner ? b.owner.x : b.x + b.vx * 0.25) - p.x;
  const ty = (b.owner ? b.owner.y : b.y + b.vy * 0.25) - p.y;
  const m = Math.hypot(tx, ty);
  if (m < 0.5) return none;
  const chasingCarrier = !!b.owner && b.owner.team !== 0;
  return { ...none, move: { x: tx / m, y: ty / m }, sprint: m > 16, tackle: chasingCarrier && m < 3 };
}

/** Step the match forward up to `seconds`, stopping early when `stopWhen` says so. */
function runFor(match, seconds, stopWhen) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepMatch(match, STEP, autopilotControl(match));
    if (stopWhen && stopWhen()) break;
    if (match.phase === 'over') break;
  }
}

/** Let a goal celebration run a little so its banner clears. */
function clearGoalBanner(match) {
  for (let i = 0; i < 180 && match.phase === 'goal'; i += 1) {
    stepMatch(match, STEP, autopilotControl(match));
  }
}

/**
 * Set `match` to the named scene (start, play, goal or end; any other name
 * is start) and return the screen to draw over it and whether a goal was
 * scored (for the goal scene).
 */
export function stageScene(name, match) {
  rng = createRandom(42424242);
  if (name === 'play') {
    runFor(match, 22);
    clearGoalBanner(match);
    return { screen: SCREEN_PLAY, goal: false };
  }
  if (name === 'goal') {
    let scored = false;
    runFor(match, 150, () => {
      if (match.banner && match.banner.text === 'GOAL!') {
        scored = true;
        return true;
      }
      return false;
    });
    if (scored) {
      // Let the celebration run a beat so confetti and the banner are mid-flight.
      for (let i = 0; i < 33; i += 1) stepMatch(match, STEP, autopilotControl(match));
    }
    return { screen: SCREEN_PLAY, goal: scored };
  }
  if (name === 'end') {
    // Play most of a real match first, so the full-time screen shows a
    // real scoreline and real stats, then run the last seconds down.
    runFor(match, 100);
    if (match.phase !== 'over') match.clock = 4;
    runFor(match, 150, () => match.phase === 'over');
    return { screen: SCREEN_OVER, goal: false };
  }
  // start: the title over a live attract-mode match.
  runFor(match, 6);
  clearGoalBanner(match);
  if (match.banner) match.banner = null;
  return { screen: SCREEN_TITLE, goal: false };
}
