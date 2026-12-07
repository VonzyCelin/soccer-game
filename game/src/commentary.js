// Striker Bay — the commentary ticker and the crowd's mood. The engine
// reports events; this module turns them into the one-line calls that
// scroll along the bottom of the screen and nudges how loud the stands
// feel. All lines are original, written for this derby.

import { EV } from './settings.js';

const GOAL_LINES = [
  (s) => `${s} buries it! The Gull End erupts!`,
  (s) => `${s} finds the corner — what a finish at Striker Bay!`,
  (s) => `GOAL! ${s} wheels away as the crowd bounces!`,
  (s) => `${s} smashes it home. The net is still shaking!`,
];

const SAVE_LINES = [
  (s) => `${s} gets a strong hand to it — what a stop!`,
  (s) => `Saved! ${s} reads it all the way.`,
  (s) => `${s} throws himself across the goal and keeps it out!`,
];

const KICKOFF_LINES = [
  'Welcome to Striker Bay — the Golden Boot Derby is under way!',
  'Two minutes of five-a-side fury. Who takes the Golden Boot?',
  'The Gulls and the Wolves are out. Kick-off at Striker Bay!',
];

const HALF_LINES = [
  'Half time at Striker Bay. Catch your breath — it restarts soon.',
  'That is the half. Both sides have a minute to regroup.',
];

const FULL_LINES = [
  'Full time! The Golden Boot Derby is decided.',
  'The whistle goes — what a derby at Striker Bay!',
];

const FOUL_LINES = [
  (s) => `The referee blows — a foul by ${s}. Free kick.`,
  (s) => `${s} goes in too hard and the referee is not having it.`,
];

const SHOOTOUT_LINES = [
  'Penalties at Striker Bay. Nerves of steel needed now.',
  'It comes down to spot kicks. The crowd holds its breath.',
];

/** A feed line with a lifetime in seconds. */
export function makeFeed() {
  return [];
}

export function pushLine(feed, text, ttl = 5) {
  feed.push({ text, t: ttl });
  while (feed.length > 3) feed.shift();
}

export function tickFeed(feed, dt) {
  for (let i = feed.length - 1; i >= 0; i -= 1) {
    feed[i].t -= dt;
    if (feed[i].t <= 0) feed.splice(i, 1);
  }
}

/**
 * Turn an engine event into a ticker line (and a crowd nudge). Returns
 * the crowd excitement bump, 0 when the event is quiet.
 */
export function eventLine(feed, rng, ev) {
  switch (ev.type) {
    case EV.goal: {
      const line = rng.pick(GOAL_LINES)(ev.scorer || 'The striker');
      pushLine(feed, line, 6);
      return 0.8;
    }
    case EV.save: {
      pushLine(feed, rng.pick(SAVE_LINES)(ev.by || 'The keeper'), 4.5);
      return 0.45;
    }
    case EV.half: {
      pushLine(feed, rng.pick(HALF_LINES), 5);
      return 0.1;
    }
    case EV.full: {
      pushLine(feed, rng.pick(FULL_LINES), 6);
      return 0.3;
    }
    case EV.foul: {
      pushLine(feed, rng.pick(FOUL_LINES)(ev.by || 'The defender'), 4);
      return 0.05;
    }
    case EV.shootoutGoal: {
      pushLine(feed, 'Scores from the spot! Cool as you like.', 4);
      return 0.6;
    }
    case EV.shootoutSave: {
      pushLine(feed, 'Saved! The keeper is the hero of the shootout!', 4);
      return 0.6;
    }
    case EV.shootoutMiss: {
      pushLine(feed, 'Off target from twelve yards — the crowd gasps!', 4);
      return 0.35;
    }
    default:
      return 0;
  }
}

export function kickoffLine(feed, rng) {
  pushLine(feed, rng.pick(KICKOFF_LINES), 6);
}

export function shootoutLine(feed, rng) {
  pushLine(feed, rng.pick(SHOOTOUT_LINES), 6);
}

/** A gentle idle line while the ball is being knocked about. */
export function idleLine(feed, rng) {
  const lines = [
    'The Gulls are stroking it around the back.',
    'The Wolves press high — no time on the ball here.',
    'End to end at Striker Bay. No one is sitting back.',
    'The crowd is on its feet every time the ball nears a goal.',
  ];
  pushLine(feed, rng.pick(lines), 5);
}
