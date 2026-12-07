// Striker Bay — boot and the one loop: input is read every frame, the
// match advances in fixed 1/60 s steps, and the renderer paints what is
// there. The game moves between four screens: title (over a live attract
// match), play, paused and full time.
//
// ?seed=N fixes the match's random events. ?shot=start|play|goal|end (with
// &seed=N, &theme=day|dusk|night) stages that scene instead of running the
// loop, paints it twice and sets window.__shotReady (and window.__shotGoal
// when the goal scene scored) for a screenshot. window.__striker exposes
// the match state and a fast-forward for headless play-tests.

import {
  BEST_KEY, DIFFICULTIES, SHOT_CHARGE_TIME, STADIUMS, STEP, toWorld,
} from './settings.js';
import { computeMotm, createMatch, stepMatch } from './engine.js';
import { autopilotControl, stageScene } from './scenes.js';
import { Input } from './input.js';
import { SoundEngine } from './audio.js';
import { eventLine, idleLine, kickoffLine, makeFeed, shootoutLine, tickFeed } from './commentary.js';
import {
  SCREEN_OVER, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE, createRenderer,
} from './render.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const themeParam = (params.get('theme') || 'day').toLowerCase();
const themeIdx = Math.max(0, STADIUMS.findIndex((s) => s.id === themeParam));

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const sound = new SoundEngine();

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off: the best result then lasts this visit only.
  }
}

function runShot(name) {
  const match = createMatch({ difficulty: DIFFICULTIES[1], stadium: STADIUMS[themeIdx], seed });
  const scene = stageScene(name, match);
  const feed = makeFeed();
  if (name === 'play' || name === 'goal') kickoffLine(feed, match.rng);
  if (scene.goal) {
    const gx = match.lastGoal && match.lastGoal.team === 0 ? 120 : 0;
    renderer.goalBurst(gx, 34);
  }
  const ui = {
    screen: scene.screen,
    diffIdx: 1,
    stadiumIdx: themeIdx,
    charge: null,
    muted: true,
    feed,
    best: '',
    motm: scene.screen === SCREEN_OVER ? computeMotm(match) : null,
  };
  window.__shotGoal = scene.goal;
  window.__shotInfo = { phase: match.phase, score: match.score.slice(), clock: match.clock };
  let painted = 0;
  function paint() {
    renderer.draw(match, ui, 1 / 60);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = new Input(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let diffIdx = 1;
  let stadiumIdx = 0;
  let match = createMatch({ difficulty: DIFFICULTIES[diffIdx], stadium: STADIUMS[stadiumIdx], demo: true, seed });
  match.demoControl = autopilotControl;
  let feed = makeFeed();
  let motm = null;
  let accumulator = 0;
  let last = performance.now();
  let chargeT = 0;
  let spaceWasDown = false;
  let idleTimer = 10;

  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    match = createMatch({ difficulty: DIFFICULTIES[diffIdx], stadium: STADIUMS[stadiumIdx], seed: (Math.random() * 4294967296) | 0 });
    feed = makeFeed();
    motm = null;
    chargeT = 0;
    idleTimer = 12;
    kickoffLine(feed, match.rng);
    screen = SCREEN_PLAY;
    sound.unlock();
    announce(`Kick-off at Striker Bay. Bay Gulls against Dune Wolves, ${match.difficulty.label} difficulty.`);
  }

  function backToTitle() {
    match = createMatch({ difficulty: DIFFICULTIES[diffIdx], stadium: STADIUMS[stadiumIdx], demo: true });
    match.demoControl = autopilotControl;
    feed = makeFeed();
    motm = null;
    screen = SCREEN_TITLE;
    announce('Striker Bay title screen.');
  }

  function finishMatch() {
    screen = SCREEN_OVER;
    motm = computeMotm(match);
    const result = `Last derby: BAY ${match.score[0]} — ${match.score[1]} DUN · ${match.difficulty.label} · ${match.stadium.label}`;
    best = result;
    saveBest(result);
    announce(`Full time. Bay Gulls ${match.score[0]}, Dune Wolves ${match.score[1]}. Man of the match ${motm.player.name}.`);
  }

  /** Translate the raw input into one control object for the engine. */
  function buildControl(dt) {
    const mv = input.moveVector();
    const space = input.down(' ');
    let shootRelease = null;
    if (space && match.ball.owner === match.controlled) chargeT += dt;
    if (spaceWasDown && !space) {
      shootRelease = Math.max(0.15, Math.min(1, chargeT / SHOT_CHARGE_TIME));
      chargeT = 0;
    }
    if (!space) chargeT = 0;
    spaceWasDown = space;
    const click = input.mouseClicked ? toWorld(renderer.getView(), input.mouseX, input.mouseY) : null;
    return {
      move: mv,
      sprint: input.down('Shift'),
      shootHold: space,
      shootRelease,
      pass: input.hit('x'),
      through: input.hit('c'),
      tackle: input.down('x'),
      clickPass: click,
      switch: input.hit('q'),
    };
  }

  function handleEvents(events) {
    for (const ev of events) {
      const bump = eventLine(feed, match.rng, ev);
      if (bump > 0) match.crowdLevel = Math.min(1, match.crowdLevel + bump);
      switch (ev.type) {
        case 1: // EV.kick
          sound.kick(ev.power || 0.5);
          break;
        case 2: // EV.pass
        case 4: // EV.through
          sound.pass();
          break;
        case 8: // EV.goal
          sound.cheer(true);
          renderer.goalBurst(ev.team === 0 ? 120 : 0, 34);
          announce(`Goal! ${ev.scorer} scores. Bay Gulls ${match.score[0]}, Dune Wolves ${match.score[1]}.`);
          break;
        case 16: // EV.save
          sound.thud();
          break;
        case 32: // EV.whistle
          sound.whistle(match.phase === 'over' ? 'full' : match.phase === 'half' ? 'half' : 'short');
          break;
        case 64: // EV.half
          sound.whistle('half');
          break;
        case 128: // EV.full
          sound.whistle('full');
          break;
        case 512: // EV.tackle
          sound.thud();
          break;
        case 1024: // EV.foul
          sound.whistle('short');
          break;
        case 2048: // EV.shootoutGoal
          sound.cheer(true);
          renderer.goalBurst(ev.team === 0 ? 120 : 0, 34);
          break;
        case 4096: // EV.shootoutMiss
          sound.thud();
          break;
        case 8192: // EV.shootoutSave
          sound.thud();
          break;
        default:
          break;
      }
    }
    sound.setExcitement(match.crowdLevel);
  }

  function frame(now) {
    const dt = Math.min(MAX_FRAME, (now - last) / 1000 || 0);
    last = now;

    // Global keys.
    if (input.hit('m')) {
      sound.setMuted(!sound.muted);
      sound.unlock();
    }
    if (screen === SCREEN_TITLE) {
      if (input.hit('1')) { diffIdx = 0; sound.unlock(); sound.blip(520); }
      if (input.hit('2')) { diffIdx = 1; sound.unlock(); sound.blip(660); }
      if (input.hit('3')) { diffIdx = 2; sound.unlock(); sound.blip(780); }
      if (input.hit('7')) { stadiumIdx = 0; sound.blip(520); }
      if (input.hit('8')) { stadiumIdx = 1; sound.blip(660); }
      if (input.hit('9')) { stadiumIdx = 2; sound.blip(780); }
      if (input.hit('ArrowLeft')) diffIdx = (diffIdx + 2) % 3;
      if (input.hit('ArrowRight')) diffIdx = (diffIdx + 1) % 3;
      if (input.hit('Enter', ' ')) startMatch();
      accumulator += dt;
      while (accumulator >= STEP) {
        stepMatch(match, STEP, null);
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_PLAY) {
      if (input.hit('p', 'Escape')) {
        screen = SCREEN_PAUSE;
        announce('Paused.');
      } else if (input.hit('r')) {
        startMatch();
      } else {
        const ctrl = buildControl(dt);
        accumulator += dt;
        let guard = 0;
        while (accumulator >= STEP && guard < 40) {
          const events = stepMatch(match, STEP, ctrl);
          handleEvents(events);
          accumulator -= STEP;
          guard += 1;
          if (match.phase === 'shootout' && match.shootout && match.shootout.stage === 'aim' && match.shootout.kickerTeam === 1) {
            // The keeper prompt for the shootout lives in the overlay.
          }
        }
        if (match.phase === 'shootout' && !feed.some((l) => l.text.includes('Penalties'))) {
          shootoutLine(feed, match.rng);
        }
        if (match.phase === 'over') finishMatch();
        tickFeed(feed, dt);
        idleTimer -= dt;
        if (idleTimer <= 0 && feed.length === 0 && match.phase === 'play') {
          idleLine(feed, match.rng);
          idleTimer = 12;
        }
      }
    } else if (screen === SCREEN_PAUSE) {
      if (input.hit('p', 'Escape')) {
        screen = SCREEN_PLAY;
        announce('Back to the derby.');
      } else if (input.hit('r')) {
        startMatch();
      } else if (input.hit('Enter')) {
        backToTitle();
      }
    } else if (screen === SCREEN_OVER) {
      if (input.hit('r')) startMatch();
      else if (input.hit('Enter')) backToTitle();
    }

    const ui = {
      screen,
      diffIdx,
      stadiumIdx,
      charge: screen === SCREEN_PLAY && input.down(' ') && match.ball.owner === match.controlled
        ? Math.min(1, chargeT / SHOT_CHARGE_TIME)
        : null,
      muted: sound.muted,
      feed,
      best,
      motm,
    };
    renderer.draw(match, ui, dt);
    input.endFrame();
    requestAnimationFrame(frame);
  }

  // A small handle for headless play-tests and debugging.
  window.__striker = {
    state: () => ({
      screen,
      phase: match.phase,
      score: [...match.score],
      clock: Math.round(match.clock * 10) / 10,
      controlled: match.controlled ? match.controlled.name : null,
      ballOwner: match.ball.owner ? match.ball.owner.name : null,
      ballX: Math.round(match.ball.x),
      ballY: Math.round(match.ball.y),
      shootout: !!match.shootout,
      winner: match.winner,
      scorers: match.scorers.length,
      stats: match.stats,
    }),
    start: () => startMatch(),
    fastForward: (seconds) => {
      const steps = Math.round(seconds / STEP);
      for (let i = 0; i < steps; i += 1) {
        stepMatch(match, STEP, autopilotControl(match));
        if (match.phase === 'over') break;
      }
      return window.__striker.state();
    },
    setClock: (s) => {
      match.clock = s;
    },
    // Test hook: level the scores and leave three seconds on the clock,
    // so the next fast-forward must go through extra time / penalties.
    forceDraw: () => {
      match.score = [0, 0];
      match.clock = 3;
      match.halfDone = true;
    },
  };

  announce('Striker Bay loaded. Press Enter to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
