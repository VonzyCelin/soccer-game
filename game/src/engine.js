// Striker Bay — the match engine: players, the ball, the rules and the
// computer side. It knows nothing about the canvas or the keyboard; every
// frame the loop hands it a small control object for the human player and
// gets back a list of events (goal, save, foul...) to answer with sound
// and commentary. The same step function drives the live game, the
// attract-mode title screen and the staged screenshot scenes.

import {
  BALL_DRAG, BALL_FRICTION, BALL_GRAVITY, BALL_R, CENTRE_R, CLUBS,
  CONTROL_RADIUS, CROSSBAR_H, DIFFICULTIES, DRIBBLE_SPEED, EV, EXTRA_SECONDS,
  GOAL_DEPTH, GOAL_MOUTH, HALF_SECONDS, MATCH_SECONDS, OFF_BALL_SPEED,
  PASS_SPEED, PENALTY_SPOT, PITCH_H, PITCH_W, PLAYER_R, SHOT_MAX, SHOT_MIN,
  SPRINT_DRAIN, SPRINT_REGEN, SPRINT_SPEED, STADIUMS, TACKLE_COOLDOWN,
  TACKLE_RANGE, THROUGH_SPEED, TIRED_BELOW, GK_SPEED,
} from './settings.js';
import { angleDiff, angleTo, clamp, createRandom, dist, lerp } from './rng.js';

const GOAL_Y0 = PITCH_H / 2 - GOAL_MOUTH / 2;
const GOAL_Y1 = PITCH_H / 2 + GOAL_MOUTH / 2;

/** The x of a team's own goal line: team 0 defends the left goal. */
export function ownGoalX(team) {
  return team === 0 ? 0 : PITCH_W;
}

/** The x of the goal a team attacks right now, given the half. */
export function attackGoalX(team, attackDir) {
  return attackDir[team] > 0 ? PITCH_W : 0;
}

function makePlayer(club, spec, team) {
  return {
    team,
    role: spec.role,
    num: spec.num,
    name: spec.name,
    x: spec.home.x,
    y: spec.home.y,
    vx: 0,
    vy: 0,
    face: team === 0 ? 0 : Math.PI,
    homeX: spec.home.x,
    homeY: spec.home.y,
    stamina: 100,
    sprinting: false,
    tackleCd: 0,
    kickCd: 0,
    aiTimer: 0,
    aiTx: spec.home.x,
    aiTy: spec.home.y,
    aiMode: 'hold',
    diveT: 0,
    diveX: 0,
    diveY: 0,
    flash: 0,
    goals: 0,
    shots: 0,
    shotsOn: 0,
    passes: 0,
    passesDone: 0,
    tackles: 0,
  };
}

/**
 * Build a fresh match. `opts` carries the difficulty preset, the stadium
 * theme, a seed and whether this is the attract-mode demo.
 */
export function createMatch(opts = {}) {
  const difficulty = opts.difficulty || DIFFICULTIES[1];
  const stadium = opts.stadium || STADIUMS[0];
  const rng = createRandom(opts.seed ?? ((Math.random() * 4294967296) | 0));
  const players = [];
  CLUBS.forEach((club, team) => {
    club.players.forEach((spec) => players.push(makePlayer(club, spec, team)));
  });
  const match = {
    rng,
    difficulty,
    stadium,
    demo: !!opts.demo,
    clock: MATCH_SECONDS,
    phase: 'kickoff',
    phaseT: 1.0,
    score: [0, 0],
    attackDir: [1, -1],
    halfDone: false,
    extraTime: false,
    goldenGoal: false,
    players,
    ball: { x: PITCH_W / 2, y: PITCH_H / 2, z: 0, vx: 0, vy: 0, vz: 0, owner: null, lastTouch: null, noPick: null, noPickT: 0 },
    controlled: null,
    stats: [
      { shots: 0, onTarget: 0, passes: 0, passesDone: 0, tackles: 0, fouls: 0, possession: 0 },
      { shots: 0, onTarget: 0, passes: 0, passesDone: 0, tackles: 0, fouls: 0, possession: 0 },
    ],
    scorers: [],
    banner: null,
    lastGoal: null,
    crowdLevel: 0.25,
    crowdJump: 0,
    shootout: null,
    winner: null,
    kickoffTeam: 0,
    restart: null,
    freeKick: null,
    events: [],
  };
  placeForKickoff(match, 0);
  match.controlled = players.find((p) => p.team === 0 && p.role === 'FW');
  return match;
}

/** Put everyone on their home spots and the ball on the centre spot. */
export function placeForKickoff(match, kickoffTeam) {
  match.players.forEach((p) => {
    const hx = p.team === 0 ? p.homeX : PITCH_W - p.homeX;
    const hy = p.homeY;
    p.x = hx;
    p.y = hy;
    p.vx = 0;
    p.vy = 0;
    p.face = p.team === 0 ? 0 : Math.PI;
    p.diveT = 0;
    p.tackleCd = 0;
  });
  const b = match.ball;
  b.x = PITCH_W / 2;
  b.y = PITCH_H / 2;
  b.z = 0;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
  b.owner = match.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  b.lastTouch = b.owner;
  b.noPick = null;
  match.kickoffTeam = kickoffTeam;
  match.freeKick = null;
  match.restart = null;
}

function teamPlayers(match, team) {
  return match.players.filter((p) => p.team === team);
}

function nearestTo(list, x, y, excludeGk = false) {
  let best = null;
  let bd = Infinity;
  for (const p of list) {
    if (excludeGk && p.role === 'GK') continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

function goalMouthY() {
  return PITCH_H / 2;
}

function emit(match, type, data = {}) {
  match.events.push({ type, ...data });
}

function setBanner(match, text, sub, seconds = 2.4) {
  match.banner = { text, sub, t: seconds };
}

/** Swap who the human controls to the nearest outfield Gull to the ball. */
export function switchControlled(match) {
  const gulls = teamPlayers(match, 0).filter((p) => p.role !== 'GK');
  const next = nearestTo(gulls, match.ball.x, match.ball.y);
  if (next) match.controlled = next;
}

/** The best passer target: open, ahead of the ball, roughly where aimed. */
function pickPassTarget(match, passer, aimX, aimY, through) {
  const mates = teamPlayers(match, passer.team).filter((p) => p !== passer);
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const dx = m.x - passer.x;
    const dy = m.y - passer.y;
    const d = Math.hypot(dx, dy) || 1;
    const ax = aimX - passer.x;
    const ay = aimY - passer.y;
    const ad = Math.hypot(ax, ay) || 1;
    const align = (dx * ax + dy * ay) / (d * ad);
    const ahead = through ? (m.x - passer.x) * (attackGoalX(passer.team, match.attackDir) - passer.x) : 0;
    const score = align * 2 - d * 0.03 + ahead * 0.02 + (m.role === 'FW' ? 0.3 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

function launchBall(match, from, tx, ty, speed, height, owner) {
  const b = match.ball;
  const dx = tx - from.x;
  const dy = ty - from.y;
  const d = Math.hypot(dx, dy) || 1;
  b.owner = null;
  b.x = from.x + (dx / d) * (PLAYER_R + 0.6);
  b.y = from.y + (dy / d) * (PLAYER_R + 0.6);
  b.z = 0.2;
  b.vx = (dx / d) * speed;
  b.vy = (dy / d) * speed;
  b.vz = height;
  b.lastTouch = from;
  b.noPick = from;
  b.noPickT = 0.35;
  from.kickCd = 0.25;
}

/** A shot: power 0..1, aimed where the shooter faces, rising with power. */
function shoot(match, shooter, power) {
  const gx = attackGoalX(shooter.team, match.attackDir);
  const gy = goalMouthY();
  const corner = match.rng.pick([-1, 1]) * match.rng.range(2.5, 5.5);
  // Aim error grows with distance: a long shot can miss the mouth.
  const distGoal = dist(shooter.x, shooter.y, gx, gy);
  const err = match.rng.range(-1, 1) * (1.5 + distGoal * 0.08);
  const aimY = clamp(gy + corner + err, GOAL_Y0 - 3, GOAL_Y1 + 3);
  const speed = lerp(SHOT_MIN, SHOT_MAX, power);
  const height = 5 + power * 13;
  launchBall(match, shooter, gx, aimY, speed, height, shooter);
  shooter.shots += 1;
  match.stats[shooter.team].shots += 1;
  const toGoal = Math.abs(angleDiff(shooter.face, angleTo(shooter.x, shooter.y, gx, aimY)));
  if (toGoal < 0.5) {
    shooter.shotsOn += 1;
    match.stats[shooter.team].onTarget += 1;
  }
  emit(match, EV.kick, { power });
}

function passBall(match, passer, through) {
  const gx = attackGoalX(passer.team, match.attackDir);
  const aimX = passer.x + Math.cos(passer.face) * 20;
  const aimY = passer.y + Math.sin(passer.face) * 20;
  const target = pickPassTarget(match, passer, aimX, aimY, through);
  if (!target) return false;
  const lead = through ? 7 : 2.5;
  const tx = target.x + target.vx * 0.15 + Math.cos(passer.face) * lead * 0.4 + (through ? (gx - target.x) * 0.12 : 0);
  const ty = clamp(target.y + target.vy * 0.15 + Math.sin(passer.face) * lead * 0.4, 2, PITCH_H - 2);
  launchBall(match, passer, tx, ty, through ? THROUGH_SPEED : PASS_SPEED, through ? 3 : 1.5, passer);
  passer.passes += 1;
  match.stats[passer.team].passes += 1;
  match.stats[passer.team].passesDone += 1;
  emit(match, through ? EV.through : EV.pass, { target: target.name });
  return true;
}

/** A defender's lunge at the carrier; from behind it risks a free kick. */
function attemptTackle(match, tackler) {
  if (match.phase !== 'play') return;
  const carrier = match.ball.owner;
  if (!carrier || carrier.team === tackler.team || tackler.tackleCd > 0) return;
  const d = dist(tackler.x, tackler.y, carrier.x, carrier.y);
  if (d > TACKLE_RANGE + 1.2) return;
  tackler.tackleCd = TACKLE_COOLDOWN;
  const behind = Math.abs(angleDiff(angleTo(carrier.x, carrier.y, tackler.x, tackler.y), carrier.face)) > 2.2;
  const foulChance = behind ? 0.55 : match.difficulty.foul;
  if (match.rng.chance(foulChance)) {
    match.stats[tackler.team].fouls += 1;
    startFreeKick(match, carrier.team, carrier.x, carrier.y, carrier);
    emit(match, EV.foul, { by: tackler.name });
    return;
  }
  // The ball squirts loose in a random-ish direction.
  const b = match.ball;
  const a = angleTo(carrier.x, carrier.y, tackler.x, tackler.y) + match.rng.range(-0.7, 0.7);
  b.owner = null;
  b.vx = Math.cos(a) * 16;
  b.vy = Math.sin(a) * 16;
  b.vz = 2;
  b.noPick = tackler;
  b.noPickT = 0.3;
  tackler.tackles += 1;
  match.stats[tackler.team].tackles += 1;
  emit(match, EV.tackle, { by: tackler.name });
}

function startFreeKick(match, team, x, y, fouled) {
  const b = match.ball;
  b.x = clamp(x, 6, PITCH_W - 6);
  b.y = clamp(y, 6, PITCH_H - 6);
  b.z = 0;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
  b.owner = null;
  const taker = nearestTo(teamPlayers(match, team), b.x, b.y);
  match.freeKick = { team, taker, fouled, wait: 0 };
  // The other side retreats six metres; a wall forms goal-side.
  const gx = attackGoalX(team, match.attackDir);
  teamPlayers(match, 1 - team).forEach((p) => {
    const d = dist(p.x, p.y, b.x, b.y);
    if (d < 7 && p.role !== 'GK') {
      const a = angleTo(b.x, b.y, p.x, p.y);
      p.x = clamp(b.x + Math.cos(a) * 7.5, 2, PITCH_W - 2);
      p.y = clamp(b.y + Math.sin(a) * 7.5, 2, PITCH_H - 2);
    }
  });
  if (taker) {
    taker.x = clamp(b.x - Math.cos(angleTo(b.x, b.y, gx, goalMouthY())) * 2, 2, PITCH_W - 2);
    taker.y = clamp(b.y - Math.sin(angleTo(b.x, b.y, gx, goalMouthY())) * 2, 2, PITCH_H - 2);
  }
  match.phase = 'freekick';
  match.phaseT = 0;
  setBanner(match, 'FREE KICK', `${CLUBS[team].name} — ${taker ? taker.name : ''} to take it`, 1.6);
  emit(match, EV.whistle, {});
}

function startRestart(match, kind, team, x, y) {
  match.restart = { kind, team, x: clamp(x, 2, PITCH_W - 2), y: clamp(y, 2, PITCH_H - 2) };
  match.phase = 'restart';
  match.phaseT = 0.9;
  const b = match.ball;
  b.x = match.restart.x;
  b.y = match.restart.y;
  b.z = 0;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
  b.owner = null;
  emit(match, EV.out, { kind });
}

function awardGoal(match, scoringTeam, scorer) {
  match.score[scoringTeam] += 1;
  const minute = Math.max(1, Math.ceil((MATCH_SECONDS - match.clock) / 60) + (match.extraTime ? 2 : 0));
  const entry = { name: scorer ? scorer.name : 'Unknown', team: scoringTeam, minute };
  match.scorers.push(entry);
  if (scorer) scorer.goals += 1;
  match.lastGoal = entry;
  match.crowdLevel = 1;
  match.crowdJump = 1;
  setBanner(match, 'GOAL!', `BAY ${match.score[0]} — ${match.score[1]} DUN · ${entry.name} ${minute}'`, 2.6);
  emit(match, EV.goal, { team: scoringTeam, scorer: entry.name });
  if (match.goldenGoal) {
    match.phase = 'goal';
    match.phaseT = 2.6;
    match.goldenGoalScored = true;
    return;
  }
  match.phase = 'goal';
  match.phaseT = 2.6;
}

function checkBallOut(match) {
  const b = match.ball;
  if (b.owner) return;
  const last = b.lastTouch;
  const lastTeam = last ? last.team : 0;
  // Through a goal mouth, low enough: a goal.
  if (b.x < 0 || b.x > PITCH_W) {
    if (b.y > GOAL_Y0 && b.y < GOAL_Y1 && b.z < CROSSBAR_H) {
      const scoringTeam = b.x < 0 ? 1 : 0;
      // A defender's last touch into their own net is still a goal.
      const scorer = lastTeam === scoringTeam ? last : nearestTo(teamPlayers(match, scoringTeam), b.x, b.y);
      awardGoal(match, scoringTeam, scorer);
      return;
    }
    // Over the goal line but wide: goal kick or corner.
    if (b.x < 0 || b.x > PITCH_W) {
      const attacking = b.x < 0 ? 1 : 0;
      if (lastTeam === attacking) {
        const gk = teamPlayers(match, 1 - attacking).find((p) => p.role === 'GK');
        startRestart(match, 'goalkick', 1 - attacking, ownGoalX(1 - attacking) + (attacking === 1 ? 8 : -8) * (attacking === 1 ? -1 : 1), goalMouthY());
        void gk;
      } else {
        const cx = b.x < 0 ? 2 : PITCH_W - 2;
        const cy = b.y < PITCH_H / 2 ? 2 : PITCH_H - 2;
        startRestart(match, 'corner', attacking, cx, cy);
      }
      return;
    }
  }
  if (b.y < 0 || b.y > PITCH_H) {
    const team = 1 - lastTeam;
    startRestart(match, 'throw', team, b.x, b.y < 0 ? 2 : PITCH_H - 2);
  }
}

/** The keeper reads a shot and dives; returns true when he gets a hand to it. */
function keeperSaveCheck(match, gk) {
  const b = match.ball;
  if (b.owner || b.z > CROSSBAR_H + 1) return false;
  const gx = ownGoalX(gk.team);
  const headingHome = gk.team === 0 ? b.vx < -20 : b.vx > 20;
  if (!headingHome) return false;
  const dGoal = Math.abs(b.x - gx);
  if (dGoal > 30) return false;
  const reach = 3.4 * (0.6 + 0.5 * (gk.team === 1 ? match.difficulty.gkSave : 0.75));
  if (dist(gk.x, gk.y, b.x, b.y) < reach + BALL_R) {
    const away = gk.team === 0 ? 1 : -1;
    b.vx = away * Math.abs(b.vx) * 0.45 + match.rng.range(-8, 8);
    b.vy = (b.y < goalMouthY() ? -1 : 1) * match.rng.range(10, 22);
    b.vz = 4;
    b.lastTouch = gk;
    b.noPick = gk;
    b.noPickT = 0.4;
    gk.flash = 0.4;
    match.crowdLevel = Math.max(match.crowdLevel, 0.7);
    emit(match, EV.save, { by: gk.name });
    return true;
  }
  return false;
}

function movePlayer(match, p, tx, ty, speed, dt, sprint) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  let wantX = 0;
  let wantY = 0;
  if (d > 0.4) {
    wantX = (dx / d) * speed;
    wantY = (dy / d) * speed;
  }
  const accel = 55;
  p.vx += clamp(wantX - p.vx, -accel * dt, accel * dt);
  p.vy += clamp(wantY - p.vy, -accel * dt, accel * dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  const minX = p.role === 'GK' ? -GOAL_DEPTH + 1 : 1;
  const maxX = p.role === 'GK' ? PITCH_W + GOAL_DEPTH - 1 : PITCH_W - 1;
  p.x = clamp(p.x, minX, maxX);
  p.y = clamp(p.y, 1, PITCH_H - 1);
  if (Math.hypot(p.vx, p.vy) > 2) p.face = Math.atan2(p.vy, p.vx);
  p.sprinting = !!sprint && d > 0.4;
  if (p.sprinting) p.stamina = Math.max(0, p.stamina - SPRINT_DRAIN * dt);
  else p.stamina = Math.min(100, p.stamina + SPRINT_REGEN * dt);
}

/** Drive one computer-controlled outfield player for a tick. */
function aiThink(match, p, dt) {
  const diff = match.difficulty;
  const b = match.ball;
  const hasBall = b.owner && b.owner.team === p.team;
  const oppGoalX = attackGoalX(p.team, match.attackDir);
  const ownX = ownGoalX(p.team);
  p.aiTimer -= dt;
  if (p.aiTimer > 0) {
    movePlayer(match, p, p.aiTx, p.aiTy, p.aiSpeed || OFF_BALL_SPEED, dt, false);
    return;
  }
  p.aiTimer = diff.aiReact * (0.7 + match.rng.next() * 0.6);
  const speedMul = diff.aiSpeed * (p.stamina < TIRED_BELOW ? 0.88 : 1);
  p.aiSpeed = OFF_BALL_SPEED * speedMul;

  if (b.owner === p) {
    // On the ball: dribble at goal, shoot in range, pass when pressed.
    const dGoal = dist(p.x, p.y, oppGoalX, goalMouthY());
    const pressed = match.players.some((o) => o.team !== p.team && dist(o.x, o.y, p.x, p.y) < 5);
    if (dGoal < 20 && match.rng.chance(0.16)) {
      shoot(match, p, 0.5 + match.rng.next() * 0.45);
      return;
    }
    if (pressed && match.rng.chance(0.6)) {
      passBall(match, p, match.rng.chance(0.3));
      return;
    }
    const weave = Math.sin(p.x * 0.12 + p.num) * 5;
    p.aiTx = oppGoalX;
    p.aiTy = clamp(goalMouthY() + weave, 6, PITCH_H - 6);
    p.aiSpeed = DRIBBLE_SPEED * speedMul;
    movePlayer(match, p, p.aiTx, p.aiTy, p.aiSpeed, dt, dGoal > 40);
    return;
  }
  if (hasBall) {
    // Support the carrier: spread out and run ahead of the ball.
    const lane = p.role === 'FW' ? 0.75 : p.role === 'MF' ? 0.4 : 0.1;
    p.aiTx = clamp(b.x + (oppGoalX - b.x) * lane, 4, PITCH_W - 4);
    p.aiTy = clamp(p.homeY + (b.y - PITCH_H / 2) * 0.35, 4, PITCH_H - 4);
    movePlayer(match, p, p.aiTx, p.aiTy, p.aiSpeed, dt, false);
    return;
  }
  if (!b.owner) {
    // Loose ball: the two nearest chase, the rest hold shape.
    const mates = teamPlayers(match, p.team);
    const sorted = [...mates].sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y));
    if (sorted[0] === p || sorted[1] === p) {
      p.aiTx = b.x + b.vx * 0.2;
      p.aiTy = b.y + b.vy * 0.2;
      p.aiSpeed = SPRINT_SPEED * speedMul * 0.9;
      movePlayer(match, p, p.aiTx, p.aiTy, p.aiSpeed, dt, true);
    } else {
      p.aiTx = clamp(p.homeX + (b.x - PITCH_H / 2) * 0.1, 4, PITCH_W - 4);
      p.aiTy = p.homeY;
      movePlayer(match, p, p.aiTx, p.aiTy, p.aiSpeed, dt, false);
    }
    return;
  }
  // Defending: press with the nearest, cover goal-side with the rest.
  const carrier = b.owner;
  const mates = teamPlayers(match, p.team);
  const sorted = [...mates].sort((a, c) => dist(a.x, a.y, carrier.x, carrier.y) - dist(c.x, c.y, carrier.x, carrier.y));
  const pressers = Math.max(1, Math.round(diff.press * 2));
  if (sorted.indexOf(p) < pressers) {
    p.aiTx = carrier.x + carrier.vx * 0.25;
    p.aiTy = carrier.y + carrier.vy * 0.25;
    p.aiSpeed = SPRINT_SPEED * speedMul * 0.92;
    movePlayer(match, p, p.aiTx, p.aiTy, p.aiSpeed, dt, true);
    if (dist(p.x, p.y, carrier.x, carrier.y) < TACKLE_RANGE) attemptTackle(match, p);
  } else {
    const gx = ownX;
    p.aiTx = clamp(gx + (carrier.x - gx) * 0.35, 4, PITCH_W - 4);
    p.aiTy = clamp(PITCH_H / 2 + (carrier.y - PITCH_H / 2) * 0.6, 4, PITCH_H - 4);
    movePlayer(match, p, p.aiTx, p.aiTy, p.aiSpeed, dt, false);
  }
}

/** The keeper: track the ball, hold the line, dive at shots. */
function aiKeeper(match, gk, dt) {
  const b = match.ball;
  // With the ball at his feet the keeper does not stand on it: after a
  // short hold he plays it out to a teammate, or the game stalls.
  if (b.owner === gk) {
    gk.holdT = (gk.holdT || 0) + dt;
    if (gk.holdT > 0.8) {
      gk.holdT = 0;
      const gx = attackGoalX(gk.team, match.attackDir);
      gk.face = angleTo(gk.x, gk.y, gx, goalMouthY());
      passBall(match, gk, false);
    }
    return;
  }
  gk.holdT = 0;
  const gx = ownGoalX(gk.team);
  const lineX = gk.team === 0 ? gx + 2.5 : gx - 2.5;
  let tx = lineX;
  let ty = clamp(b.y, GOAL_Y0 - 2, GOAL_Y1 + 2);
  let speed = GK_SPEED;
  if (b.owner && b.owner.team !== gk.team) {
    // The carrier is lining up a shot: edge out a step.
    const dGoal = dist(b.x, b.y, gx, goalMouthY());
    if (dGoal < 30) tx = gk.team === 0 ? gx + 4.5 : gx - 4.5;
  }
  if (!b.owner && Math.abs(b.vx) > 30) {
    // A shot is flying: dive across its line.
    const tHit = Math.abs((gx - b.x) / (b.vx || 1));
    const yAtGoal = b.y + b.vy * tHit;
    if (tHit < 1.0 && yAtGoal > GOAL_Y0 - 2 && yAtGoal < GOAL_Y1 + 2) {
      tx = lineX;
      ty = clamp(yAtGoal, GOAL_Y0, GOAL_Y1);
      speed = GK_SPEED * 2.2;
    }
  }
  movePlayer(match, gk, tx, ty, speed, dt, false);
  keeperSaveCheck(match, gk);
}

function stepBall(match, dt) {
  const b = match.ball;
  if (b.owner) {
    const o = b.owner;
    b.x = o.x + Math.cos(o.face) * (PLAYER_R + 0.7);
    b.y = o.y + Math.sin(o.face) * (PLAYER_R + 0.7);
    b.z = 0;
    b.vx = o.vx;
    b.vy = o.vy;
    b.vz = 0;
    return;
  }
  b.vx *= 1 - BALL_DRAG * dt;
  b.vy *= 1 - BALL_DRAG * dt;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > 0.5) {
    const dec = BALL_FRICTION * dt;
    const ns = Math.max(0, speed - dec);
    b.vx = (b.vx / speed) * ns;
    b.vy = (b.vy / speed) * ns;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.z += b.vz * dt;
  b.vz -= BALL_GRAVITY * dt;
  // The net and the boards behind each goal catch the ball so it stays
  // visible instead of flying into the stands.
  if (b.x < -GOAL_DEPTH) {
    b.x = -GOAL_DEPTH;
    b.vx = Math.abs(b.vx) * 0.25;
  } else if (b.x > PITCH_W + GOAL_DEPTH) {
    b.x = PITCH_W + GOAL_DEPTH;
    b.vx = -Math.abs(b.vx) * 0.25;
  }
  if (b.y < -3) {
    b.y = -3;
    b.vy = Math.abs(b.vy) * 0.25;
  } else if (b.y > PITCH_H + 3) {
    b.y = PITCH_H + 3;
    b.vy = -Math.abs(b.vy) * 0.25;
  }
  if (b.z < 0) {
    b.z = 0;
    b.vz = Math.abs(b.vz) > 6 ? -b.vz * 0.35 : 0;
  }
  // A slow ball near a player is trapped.
  if (b.noPickT > 0) b.noPickT -= dt;
  if (speed < 32) {
    for (const p of match.players) {
      if (p === b.noPick && b.noPickT > 0) continue;
      if (p.kickCd > 0) continue;
      if (dist(p.x, p.y, b.x, b.y) < CONTROL_RADIUS && b.z < 2.5) {
        b.owner = p;
        b.lastTouch = p;
        if (p.team === 0 && match.controlled !== p) {
          // Winning the ball switches control to the player who has it,
          // keeper included — someone has to play it out.
          match.controlled = p;
        }
        emit(match, EV.none, {});
        break;
      }
    }
  }
  // A fast ball smacking into a player is blocked, not trapped.
  if (speed >= 32) {
    for (const p of match.players) {
      if (p === b.noPick && b.noPickT > 0) continue;
      if (dist(p.x, p.y, b.x, b.y) < PLAYER_R + BALL_R) {
        b.vx *= 0.35;
        b.vy *= 0.35;
        b.vz = 3;
        b.lastTouch = p;
        emit(match, EV.none, {});
        break;
      }
    }
  }
}

function stepPlayers(match, dt, ctrl) {
  const human = match.controlled;
  for (const p of match.players) {
    if (p.tackleCd > 0) p.tackleCd -= dt;
    if (p.kickCd > 0) p.kickCd -= dt;
    if (p.flash > 0) p.flash -= dt;
  }
  for (const p of match.players) {
    const isHuman = p === human && !match.demo;
    if (p.role === 'GK' && !isHuman) {
      aiKeeper(match, p, dt);
      continue;
    }
    if (isHuman) continue;
    aiThink(match, p, dt);
  }
  if (!match.demo && human) driveHuman(match, human, ctrl, dt);
  if (match.demo) {
    // Attract mode: the home forward is driven by the same autopilot
    // shape the screenshot scenes use, wired in from main.js.
    const auto = match.demoControl ? match.demoControl(match) : null;
    if (auto && human) driveHuman(match, human, auto, dt);
  }
}

/** Apply the human control object to the controlled player. */
function driveHuman(match, p, ctrl, dt) {
  if (!ctrl) return;
  const b = match.ball;
  const hasBall = b.owner === p;
  const defending = b.owner && b.owner.team !== p.team;
  const move = ctrl.move || { x: 0, y: 0 };
  const wantSprint = !!ctrl.sprint && p.stamina > 0;
  const speed = hasBall
    ? (wantSprint ? SPRINT_SPEED * 0.96 : DRIBBLE_SPEED)
    : wantSprint
      ? SPRINT_SPEED
      : OFF_BALL_SPEED;
  const tx = p.x + move.x * 10;
  const ty = p.y + move.y * 10;
  movePlayer(match, p, tx, ty, p.stamina < TIRED_BELOW ? speed * 0.86 : speed, dt, wantSprint && (move.x !== 0 || move.y !== 0));
  if (move.x !== 0 || move.y !== 0) p.face = Math.atan2(move.y, move.x);

  if (ctrl.switch) switchControlled(match);
  if (hasBall) {
    if (ctrl.shootRelease != null) {
      shoot(match, p, clamp(ctrl.shootRelease, 0.15, 1));
    } else if (ctrl.pass) {
      passBall(match, p, false);
    } else if (ctrl.through) {
      passBall(match, p, true);
    } else if (ctrl.clickPass) {
      const target = pickPassTarget(match, p, ctrl.clickPass.x, ctrl.clickPass.y, false);
      if (target) {
        launchBall(match, p, target.x + target.vx * 0.2, target.y + target.vy * 0.2, PASS_SPEED, 1.5, p);
        p.passes += 1;
        match.stats[p.team].passes += 1;
        match.stats[p.team].passesDone += 1;
        emit(match, EV.pass, { target: target.name });
      }
    }
  } else if (defending) {
    if (ctrl.tackle) attemptTackle(match, p);
    else if (ctrl.pass) attemptTackle(match, p);
  }
}

/** Pick the man of the match from every player on the pitch. */
export function computeMotm(match) {
  let best = null;
  let bestScore = -Infinity;
  for (const p of match.players) {
    const score = p.goals * 6 + p.shotsOn * 0.6 + p.passesDone * 0.25 + p.tackles * 0.7 + p.shots * 0.15;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return { player: best, score: bestScore };
}

/** Start the penalty shootout after a drawn extra time. */
export function startShootout(match) {
  match.phase = 'shootout';
  match.phaseT = 0;
  match.shootout = {
    round: 1,
    kickerTeam: 0,
    stage: 'aim',
    aimX: PITCH_W / 2,
    aimY: goalMouthY(),
    power: 0.6,
    taken: { 0: [], 1: [] },
    goals: { 0: 0, 1: 0 },
    timer: 0,
    result: null,
    shooter: null,
    gk: null,
  };
  setupShootoutKick(match);
  setBanner(match, 'PENALTIES', 'Five kicks each — the Golden Boot is on the line', 2.2);
  emit(match, EV.whistle, {});
}

function setupShootoutKick(match) {
  const s = match.shootout;
  const attackX = s.kickerTeam === 0 ? PITCH_W : 0;
  const spotX = s.kickerTeam === 0 ? PITCH_W - PENALTY_SPOT : PENALTY_SPOT;
  const shooterTeam = s.kickerTeam;
  const gkTeam = 1 - shooterTeam;
  const fw = teamPlayers(match, shooterTeam).find((p) => p.role === 'FW');
  const mf = teamPlayers(match, shooterTeam).find((p) => p.role === 'MF');
  const shooter = s.taken[shooterTeam].length % 2 === 0 ? fw : mf;
  const gk = teamPlayers(match, gkTeam).find((p) => p.role === 'GK');
  s.shooter = shooter;
  s.gk = gk;
  shooter.x = spotX;
  shooter.y = goalMouthY();
  shooter.vx = 0;
  shooter.vy = 0;
  shooter.face = shooterTeam === 0 ? Math.PI : 0;
  gk.x = attackX + (shooterTeam === 0 ? -1.5 : 1.5);
  gk.y = goalMouthY();
  gk.vx = 0;
  gk.vy = 0;
  const b = match.ball;
  b.x = spotX + (shooterTeam === 0 ? -2 : 2);
  b.y = goalMouthY();
  b.z = 0;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
  b.owner = shooter;
  b.lastTouch = shooter;
  s.stage = 'aim';
  s.timer = 0;
  s.aimX = attackX;
  s.aimY = goalMouthY();
  s.result = null;
  if (shooterTeam === 1) {
    // The computer picks a corner; Legend reads the keeper better.
    const corner = match.rng.pick([-1, 1]) * match.rng.range(3, 6);
    s.aimY = clamp(goalMouthY() + corner, GOAL_Y0 + 0.8, GOAL_Y1 - 0.8);
    s.power = 0.55 + match.rng.next() * 0.35;
    s.timer = 0.9;
  }
}

function resolveShootoutKick(match, ctrl) {
  const s = match.shootout;
  const shooterTeam = s.kickerTeam;
  const gkTeam = 1 - shooterTeam;
  const gk = s.gk;
  let outcome;
  if (shooterTeam === 0) {
    // Human shooting: aim with the move keys, power from the charge.
    const power = s.power;
    const inMouth = s.aimY > GOAL_Y0 + 0.4 && s.aimY < GOAL_Y1 - 0.4;
    const miss = power > 0.85 && match.rng.chance(0.3);
    const gkReads = match.rng.chance(match.difficulty.gkSave * 0.45);
    const gkY = gkReads ? s.aimY + match.rng.range(-2.5, 2.5) : goalMouthY() + match.rng.pick([-1, 1]) * match.rng.range(3, 6);
    const saved = inMouth && !miss && Math.abs(gkY - s.aimY) < 1.8;
    outcome = miss || !inMouth ? 'miss' : saved ? 'save' : 'goal';
    gk.y = clamp(gkY, GOAL_Y0 - 1, GOAL_Y1 + 1);
    gk.diveT = 0.5;
    const b = match.ball;
    b.owner = null;
    const gx = shooterTeam === 0 ? PITCH_W : 0;
    const tx = miss || !inMouth ? gx : gx;
    const ty = miss ? s.aimY + (s.aimY > goalMouthY() ? 3 : -3) : s.aimY;
    launchBall(match, s.shooter, tx, ty, 55 + power * 25, 3, s.shooter);
    b.noPick = null;
  } else {
    // Computer shooting at the human keeper: the keeper's spot decides.
    const inMouth = s.aimY > GOAL_Y0 + 0.4 && s.aimY < GOAL_Y1 - 0.4;
    const saved = inMouth && Math.abs(gk.y - s.aimY) < 2.6;
    const miss = match.rng.chance(0.12);
    outcome = miss || !inMouth ? 'miss' : saved ? 'save' : 'goal';
    const b = match.ball;
    b.owner = null;
    const gx = 0;
    const ty = miss ? s.aimY + (s.aimY > goalMouthY() ? 3 : -3) : s.aimY;
    launchBall(match, s.shooter, gx, ty, 55 + s.power * 25, 3, s.shooter);
    b.noPick = null;
    if (ctrl && ctrl.move) {
      // The keeper dives the way the human is holding.
      gk.vy = (ctrl.move.y || 0) * GK_SPEED * 1.6;
      gk.diveT = 0.5;
    }
  }
  s.result = outcome;
  s.stage = 'flight';
  s.timer = 0.7;
  if (outcome === 'goal') {
    s.goals[shooterTeam] += 1;
    s.taken[shooterTeam].push('goal');
    match.crowdLevel = 1;
    match.crowdJump = 1;
    emit(match, EV.shootoutGoal, { team: shooterTeam });
  } else if (outcome === 'save') {
    s.taken[shooterTeam].push('save');
    emit(match, EV.shootoutSave, { team: gkTeam });
  } else {
    s.taken[shooterTeam].push('miss');
    emit(match, EV.shootoutMiss, { team: shooterTeam });
  }
}

function finishShootoutKick(match) {
  const s = match.shootout;
  const homeTaken = s.taken[0].length;
  const awayTaken = s.taken[1].length;
  const homeGoals = s.goals[0];
  const awayGoals = s.goals[1];
  const decided =
    (homeTaken === 5 && awayTaken === 5) ||
    (homeTaken === 5 && awayTaken >= 3 && homeGoals > awayGoals + (5 - awayTaken)) ||
    (awayTaken === 5 && homeTaken >= 3 && awayGoals > homeGoals + (5 - homeTaken)) ||
    (homeTaken > 5 && awayTaken > 5 && homeTaken === awayTaken && homeGoals !== awayGoals) ||
    (homeTaken === 5 && awayTaken === 4 && homeGoals < awayGoals && homeGoals + 1 < awayGoals) ||
    (awayTaken === 5 && homeTaken === 5 && homeGoals !== awayGoals);
  if (decided || (homeTaken >= 5 && awayTaken >= 5 && homeGoals !== awayGoals)) {
    match.winner = homeGoals > awayGoals ? 0 : 1;
    match.phase = 'over';
    match.phaseT = 0;
    setBanner(match, 'FULL TIME', `${CLUBS[0].short} ${match.score[0]} — ${match.score[1]} ${CLUBS[1].short} · pens ${homeGoals}-${awayGoals}`, 3);
    emit(match, EV.full, {});
    return;
  }
  // Next kicker: alternate, home first each round.
  if (s.kickerTeam === 0) s.kickerTeam = 1;
  else {
    s.kickerTeam = 0;
    s.round += 1;
  }
  setupShootoutKick(match);
}

function stepShootout(match, dt, ctrl) {
  const s = match.shootout;
  if (!s) return;
  s.timer -= dt;
  if (s.stage === 'aim') {
    if (s.kickerTeam === 0) {
      // Human aims: up/down moves the target, Space charges and shoots.
      if (ctrl && ctrl.move) {
        s.aimY = clamp(s.aimY + ctrl.move.y * 26 * dt, GOAL_Y0 + 0.5, GOAL_Y1 - 0.5);
      }
      if (ctrl && ctrl.shootHold) s.power = clamp((s.power || 0.5) + dt / 0.75, 0.15, 1);
      if (ctrl && ctrl.shootRelease != null) {
        s.power = clamp(ctrl.shootRelease, 0.15, 1);
        resolveShootoutKick(match, ctrl);
      }
      // The keeper shuffles on his line.
      const gk = s.gk;
      gk.y = clamp(goalMouthY() + Math.sin(match.phaseT * 1.4) * 3, GOAL_Y0, GOAL_Y1);
    } else {
      // Computer kicker waits a beat, then shoots.
      if (ctrl && ctrl.move) {
        s.gk.y = clamp(s.gk.y + ctrl.move.y * GK_SPEED * dt, GOAL_Y0 - 1, GOAL_Y1 + 1);
      }
      if (s.timer <= 0) resolveShootoutKick(match, ctrl);
    }
  } else if (s.stage === 'flight') {
    stepBall(match, dt);
    if (s.timer <= 0) finishShootoutKick(match);
  }
  match.phaseT += dt;
}

/**
 * Advance the match by `dt` seconds. `ctrl` is the human control object
 * (or null in attract mode). Returns the events of this step.
 */
export function stepMatch(match, dt, ctrl) {
  match.events = [];
  if (match.banner) {
    match.banner.t -= dt;
    if (match.banner.t <= 0) match.banner = null;
  }
  match.crowdLevel += (0.25 - match.crowdLevel) * dt * 0.2;
  match.crowdJump = Math.max(0, match.crowdJump - dt * 0.7);

  if (match.phase === 'shootout') {
    stepShootout(match, dt, ctrl);
    return match.events;
  }
  if (match.phase === 'over') {
    match.phaseT += dt;
    if (match.demo && match.phaseT > 3) {
      const fresh = createMatch({ difficulty: match.difficulty, stadium: match.stadium, demo: true });
      Object.assign(match, fresh);
    }
    return match.events;
  }
  if (match.phase === 'kickoff') {
    match.phaseT -= dt;
    // Everyone holds their kickoff shape for the countdown; the ball
    // stays glued to the taker and nobody can steal it yet.
    stepBall(match, dt);
    if (match.phaseT <= 0) {
      match.phase = 'play';
      emit(match, EV.whistle, {});
    }
    return match.events;
  }
  if (match.phase === 'goal') {
    match.phaseT -= dt;
    stepPlayers(match, dt, null);
    stepBall(match, dt);
    if (match.phaseT <= 0) {
      if (match.goldenGoalScored) {
        match.winner = match.score[0] > match.score[1] ? 0 : 1;
        match.phase = 'over';
        match.phaseT = 0;
        emit(match, EV.full, {});
      } else {
        placeForKickoff(match, 1 - (match.lastGoal ? match.lastGoal.team : 0));
        match.phase = 'kickoff';
        match.phaseT = 1.0;
      }
    }
    return match.events;
  }
  if (match.phase === 'restart') {
    match.phaseT -= dt;
    if (match.phaseT <= 0) {
      const r = match.restart;
      const taker = nearestTo(teamPlayers(match, r.team), r.x, r.y);
      if (taker) {
        match.ball.owner = taker;
        match.ball.lastTouch = taker;
        if (r.team === 0) match.controlled = taker;
      }
      match.restart = null;
      match.phase = 'play';
    }
    return match.events;
  }
  if (match.phase === 'freekick') {
    const fk = match.freeKick;
    fk.wait += dt;
    if (fk.team === 0 && !match.demo) {
      const taker = fk.taker;
      match.controlled = taker;
      if (ctrl) {
        if (ctrl.shootRelease != null) {
          const gx = attackGoalX(0, match.attackDir);
          const dGoal = dist(taker.x, taker.y, gx, goalMouthY());
          if (dGoal < 34) shoot(match, taker, clamp(ctrl.shootRelease, 0.2, 1));
          else passBall(match, taker, false);
          match.freeKick = null;
          match.phase = 'play';
        } else if (ctrl.pass || ctrl.through) {
          passBall(match, taker, !!ctrl.through);
          match.freeKick = null;
          match.phase = 'play';
        }
      }
    } else if (fk.wait > 0.8) {
      const taker = fk.taker;
      const gx = attackGoalX(fk.team, match.attackDir);
      const dGoal = dist(taker.x, taker.y, gx, goalMouthY());
      if (dGoal < 34) shoot(match, taker, 0.55 + match.rng.next() * 0.4);
      else passBall(match, taker, match.rng.chance(0.25));
      match.freeKick = null;
      match.phase = 'play';
    }
    return match.events;
  }
  if (match.phase === 'half') {
    match.phaseT -= dt;
    if (match.phaseT <= 0) {
      match.attackDir = [-match.attackDir[0], -match.attackDir[1]];
      placeForKickoff(match, 1);
      match.phase = 'kickoff';
      match.phaseT = 1.0;
    }
    return match.events;
  }

  // Live play.
  match.clock -= dt;
  if (match.ball.owner) match.stats[match.ball.owner.team].possession += dt;
  stepPlayers(match, dt, ctrl);
  stepBall(match, dt);
  checkBallOut(match);
  if (match.phase !== 'play') return match.events;

  if (!match.halfDone && match.clock <= HALF_SECONDS) {
    match.halfDone = true;
    match.phase = 'half';
    match.phaseT = 2.5;
    setBanner(match, 'HALF TIME', `${CLUBS[0].short} ${match.score[0]} — ${match.score[1]} ${CLUBS[1].short}`, 2.5);
    emit(match, EV.half, {});
    return match.events;
  }
  if (match.clock <= 0) {
    match.clock = 0;
    if (!match.extraTime && match.score[0] === match.score[1]) {
      match.extraTime = true;
      match.goldenGoal = true;
      match.clock = EXTRA_SECONDS;
      setBanner(match, 'EXTRA TIME', 'Golden goal — next goal wins the derby', 2.6);
      emit(match, EV.whistle, {});
      placeForKickoff(match, 0);
      match.phase = 'kickoff';
      match.phaseT = 1.0;
      return match.events;
    }
    if (match.extraTime && match.score[0] === match.score[1]) {
      startShootout(match);
      return match.events;
    }
    match.winner = match.score[0] > match.score[1] ? 0 : match.score[1] > match.score[0] ? 1 : 'draw';
    match.phase = 'over';
    match.phaseT = 0;
    setBanner(match, 'FULL TIME', `${CLUBS[0].short} ${match.score[0]} — ${match.score[1]} ${CLUBS[1].short}`, 3);
    emit(match, EV.full, {});
  }
  return match.events;
}
