// Striker Bay — everything the eye sees, drawn on one canvas: the
// stadium and its crowd, the marked pitch, the goals and nets, the two
// kits, the ball with its shadow and trail, the scoreboard and clock,
// the banners, the commentary ticker and every menu screen. No images:
// all of it is painted from code.

import {
  BALL_R, CENTRE_R, CLUBS, GOAL_DEPTH, GOAL_MOUTH, PITCH_H, PITCH_W,
  PLAYER_R, clockText, computeView, toScreen,
} from './settings.js';
import { clamp, createRandom } from './rng.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_OVER = 'over';

const GOAL_Y0 = PITCH_H / 2 - GOAL_MOUTH / 2;
const GOAL_Y1 = PITCH_H / 2 + GOAL_MOUTH / 2;
const CROWD_COLORS = ['#f2f2f2', '#ffd23f', '#ff8a5c', '#7ec8f7', '#ff5a7a', '#9be37e', '#e8e8e8', '#c9a2ff'];
const CONFETTI_COLORS = ['#ffd23f', '#2fb7ec', '#ff9f2e', '#ff5a7a', '#9be37e', '#ffffff'];
const BOARD_ADS = ['STRIKER BAY', 'GOLDEN BOOT DERBY', 'BAY GULLS', 'DUNE WOLVES', 'SEA AIR SPORTS', 'CLIFFSIDE COLA'];

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let view = computeView(1280, 800);
  let time = 0;
  let crowd = [];
  let trail = [];
  let confetti = [];

  const crowdRng = createRandom(20261207);

  function buildCrowd() {
    crowd = [];
    for (let band = 0; band < 2; band += 1) {
      for (let i = 0; i < 520; i += 1) {
        crowd.push({
          band,
          u: crowdRng.next(),
          v: crowdRng.next(),
          color: crowdRng.pick(CROWD_COLORS),
          phase: crowdRng.next() * Math.PI * 2,
          speed: 2.2 + crowdRng.next() * 2.4,
        });
      }
    }
  }
  buildCrowd();

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    view = computeView(w, h);
  }
  window.addEventListener('resize', resize);
  resize();

  function goalBurst(x, y) {
    const p = toScreen(view, x, y);
    for (let i = 0; i < 130; i += 1) {
      confetti.push({
        x: p.x,
        y: p.y,
        vx: (Math.random() - 0.5) * 420,
        vy: -Math.random() * 380 - 60,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 12,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        life: 1.4 + Math.random() * 0.9,
        size: 4 + Math.random() * 5,
      });
    }
  }

  function drawSky(theme) {
    const g = ctx.createLinearGradient(0, 0, 0, view.hudH + 40);
    g.addColorStop(0, theme.skyTop);
    g.addColorStop(1, theme.skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, view.w, view.hudH + 44);
    if (theme.flood) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      [[60, 8], [view.w - 60, 8]].forEach(([x, y]) => {
        ctx.fillStyle = '#fff8d0';
        ctx.beginPath();
        ctx.arc(x, y, 10, 0, Math.PI * 2);
        ctx.fill();
        const beam = ctx.createLinearGradient(x, y, x, view.h);
        beam.addColorStop(0, 'rgba(255,248,208,0.20)');
        beam.addColorStop(1, 'rgba(255,248,208,0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(x - 8, y);
        ctx.lineTo(x + 8, y);
        ctx.lineTo(x + 130, view.h);
        ctx.lineTo(x - 130, view.h);
        ctx.closePath();
        ctx.fill();
      });
      ctx.restore();
    }
  }

  function drawStands(theme, crowdLevel, crowdJump) {
    const topY = view.hudH;
    const bottomY = view.oy + view.pitchH + 6;
    ctx.fillStyle = theme.standRoof;
    ctx.fillRect(0, topY, view.w, 6);
    ctx.fillStyle = theme.stand;
    ctx.fillRect(0, topY + 6, view.w, 12);
    ctx.fillStyle = theme.stand;
    ctx.fillRect(0, bottomY, view.w, 20);
    ctx.fillStyle = theme.standRoof;
    ctx.fillRect(0, bottomY + 20, view.w, 6);
    const jump = crowdLevel * 0.55 + crowdJump;
    for (const c of crowd) {
      const bandH = c.band === 0 ? 12 : 20;
      const bandY = c.band === 0 ? topY + 6 : bottomY;
      const x = 8 + c.u * (view.w - 16);
      const bounce = Math.abs(Math.sin(time * c.speed + c.phase)) * 5 * jump;
      const y = bandY + 3 + c.v * (bandH - 6) - bounce;
      ctx.fillStyle = c.color;
      ctx.fillRect(x, y, 3.4, 3.4);
    }
    // Advertising boards along the top touchline.
    ctx.font = `bold ${Math.max(9, Math.round(view.scale * 1.1))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 6; i += 1) {
      const bx = view.ox + (i + 0.5) * (view.pitchW / 6);
      ctx.fillStyle = i % 2 === 0 ? '#0e2a4a' : '#123a5e';
      ctx.fillRect(bx - view.pitchW / 12 + 1, view.oy - 5, view.pitchW / 6 - 2, 4);
      ctx.fillStyle = '#eaf6ff';
      ctx.fillText(BOARD_ADS[i], bx, view.oy - 3);
    }
  }

  function drawPitch(theme) {
    const { ox, oy, pitchW, pitchH, scale } = view;
    ctx.fillStyle = theme.pitchA;
    ctx.fillRect(ox, oy, pitchW, pitchH);
    // Mowing stripes.
    ctx.fillStyle = theme.pitchB;
    const stripes = 10;
    for (let i = 0; i < stripes; i += 2) {
      ctx.fillRect(ox + (i * pitchW) / stripes, oy, pitchW / stripes, pitchH);
    }
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = Math.max(1.5, scale * 0.28);
    ctx.fillStyle = theme.line;
    // Boundary.
    ctx.strokeRect(ox, oy, pitchW, pitchH);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(ox + pitchW / 2, oy);
    ctx.lineTo(ox + pitchW / 2, oy + pitchH);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ox + pitchW / 2, oy + pitchH / 2, CENTRE_R * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ox + pitchW / 2, oy + pitchH / 2, scale * 0.7, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes, spots, arcs and corner arcs, both ends.
    [0, 1].forEach((side) => {
      const gx = side === 0 ? ox : ox + pitchW;
      const dir = side === 0 ? 1 : -1;
      const boxW = 16 * scale;
      const boxH = 30 * scale;
      const sixW = 6 * scale;
      const sixH = 18 * scale;
      const y0 = oy + pitchH / 2 - boxH / 2;
      ctx.strokeRect(side === 0 ? gx : gx - boxW, y0, boxW, boxH);
      const sy0 = oy + pitchH / 2 - sixH / 2;
      ctx.strokeRect(side === 0 ? gx : gx - sixW, sy0, sixW, sixH);
      const spotX = gx + dir * 11 * scale;
      ctx.beginPath();
      ctx.arc(spotX, oy + pitchH / 2, scale * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      const a0 = side === 0 ? -0.93 : Math.PI - 0.93;
      const a1 = side === 0 ? 0.93 : Math.PI + 0.93;
      ctx.arc(spotX, oy + pitchH / 2, 9 * scale, a0, a1);
      ctx.stroke();
    });
    [[ox, oy], [ox, oy + pitchH], [ox + pitchW, oy], [ox + pitchW, oy + pitchH]].forEach(([cx, cy]) => {
      ctx.beginPath();
      ctx.arc(cx, cy, 1.6 * scale, 0, Math.PI * 2);
      ctx.stroke();
    });
  }

  function drawGoals() {
    const { ox, oy, scale } = view;
    const y0 = oy + GOAL_Y0 * scale;
    const y1 = oy + GOAL_Y1 * scale;
    [0, 1].forEach((side) => {
      const gx = side === 0 ? ox : ox + view.pitchW;
      const depth = GOAL_DEPTH * scale * (side === 0 ? -1 : 1);
      // Net: a faint box behind the line.
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(side === 0 ? gx + depth : gx, y0, Math.abs(depth), y1 - y0);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i += 1) {
        const ny = y0 + ((y1 - y0) * i) / 4;
        ctx.beginPath();
        ctx.moveTo(gx, ny);
        ctx.lineTo(gx + depth, ny);
        ctx.stroke();
      }
      for (let i = 1; i < 3; i += 1) {
        const nx = gx + (depth * i) / 3;
        ctx.beginPath();
        ctx.moveTo(nx, y0);
        ctx.lineTo(nx, y1);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, scale * 0.5);
      ctx.beginPath();
      ctx.moveTo(gx, y0);
      ctx.lineTo(gx + depth, y0);
      ctx.moveTo(gx, y1);
      ctx.lineTo(gx + depth, y1);
      ctx.moveTo(gx, y0);
      ctx.lineTo(gx, y1);
      ctx.stroke();
    });
  }

  function drawPlayers(match, ui) {
    const sorted = [...match.players].sort((a, b) => a.y - b.y);
    for (const p of sorted) {
      const s = toScreen(view, p.x, p.y);
      const r = Math.max(6, PLAYER_R * view.scale);
      const club = CLUBS[p.team];
      const isGk = p.role === 'GK';
      const shirt = isGk ? club.keeper : club.shirt;
      const dark = isGk ? '#7a7a00' : club.shirtDark;
      // Shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(s.x + 2, s.y + r * 0.75, r * 0.95, r * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      // Controlled-player ring, arrow and stamina arc.
      if (match.controlled === p && ui.screen === SCREEN_PLAY) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(s.x, s.y, r + 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - r - 16);
        ctx.lineTo(s.x - 6, s.y - r - 7);
        ctx.lineTo(s.x + 6, s.y - r - 7);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(s.x, s.y, r + 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = p.stamina > 30 ? '#7dff6a' : '#ffcf3f';
        ctx.beginPath();
        ctx.arc(s.x, s.y, r + 9, -Math.PI / 2, -Math.PI / 2 + (p.stamina / 100) * Math.PI * 2);
        ctx.stroke();
      }
      // Body.
      ctx.fillStyle = p.flash > 0 ? '#ffffff' : shirt;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = dark;
      ctx.lineWidth = 2;
      ctx.stroke();
      // Facing tick.
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x + Math.cos(p.face) * r, s.y + Math.sin(p.face) * r);
      ctx.stroke();
      // Number.
      ctx.fillStyle = isGk ? '#202020' : '#ffffff';
      ctx.font = `bold ${Math.max(9, Math.round(r * 0.95))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.num), s.x, s.y + 0.5);
    }
  }

  function drawBall(match) {
    const b = match.ball;
    const s = toScreen(view, b.x, b.y);
    const zPx = b.z * view.scale * 0.9;
    const r = Math.max(4, BALL_R * view.scale);
    // Trail when the ball is flying.
    if (!b.owner && Math.hypot(b.vx, b.vy) > 30) {
      trail.push({ x: s.x, y: s.y - zPx });
      if (trail.length > 14) trail.shift();
    } else if (trail.length > 0) {
      trail.shift();
    }
    for (let i = 0; i < trail.length; i += 1) {
      const t = trail[i];
      ctx.fillStyle = `rgba(255,255,255,${0.05 + (i / trail.length) * 0.16})`;
      ctx.beginPath();
      ctx.arc(t.x, t.y, r * (0.4 + (i / trail.length) * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    // Shadow shrinks as the ball rises.
    const shR = r * (1 - Math.min(0.45, b.z * 0.03));
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(s.x + 2, s.y + r * 0.6, shR, shR * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    // The ball itself, lifted by its height.
    const by = s.y - zPx;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(s.x, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.arc(s.x, by, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
    [[-0.62, -0.45], [0.62, -0.45], [-0.62, 0.5], [0.62, 0.5]].forEach(([dx, dy]) => {
      ctx.beginPath();
      ctx.arc(s.x + dx * r, by + dy * r, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawHud(match, ui) {
    const w = view.w;
    ctx.fillStyle = '#0d1c33';
    ctx.fillRect(0, 0, w, view.hudH);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, view.hudH - 2, w, 2);
    const cx = w / 2;
    // Scoreboard pill: score on top, clock underneath.
    const pillW = Math.min(520, w * 0.6);
    const pillH = 44;
    const px = cx - pillW / 2;
    const py = 4;
    ctx.fillStyle = '#12294d';
    roundRect(ctx, px, py, pillW, pillH, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    const clockLabel = match.phase === 'shootout'
      ? 'PENALTIES'
      : match.extraTime
        ? `ET ${clockText(match.clock)}`
        : `${match.halfDone ? '2ND' : '1ST'} ${clockText(match.clock)}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(`${CLUBS[0].short}  ${match.score[0]} — ${match.score[1]}  ${CLUBS[1].short}`, cx, py + 14);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(clockLabel, cx, py + 33);
    // Left: title and difficulty. Right: sound state.
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('STRIKER BAY', 16, 19);
    ctx.fillStyle = '#9fc3e8';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(`${match.difficulty.label} · ${match.stadium.label} · Golden Boot Derby`, 16, 37);
    ctx.textAlign = 'right';
    ctx.fillStyle = ui.muted ? '#ff8a7a' : '#9fc3e8';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(ui.muted ? 'SOUND OFF  (M)' : 'SOUND ON  (M)', w - 16, 19);
    ctx.fillStyle = '#9fc3e8';
    ctx.fillText('P pause · Q switch', w - 16, 37);
    // Shot power meter while charging.
    if (ui.charge != null && ui.charge > 0) {
      const mw = 220;
      const mx = cx - mw / 2;
      const my = view.oy + view.pitchH - 26;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      roundRect(ctx, mx - 8, my - 16, mw + 16, 34, 8);
      ctx.fill();
      ctx.fillStyle = '#222';
      ctx.fillRect(mx, my, mw, 10);
      const grad = ctx.createLinearGradient(mx, 0, mx + mw, 0);
      grad.addColorStop(0, '#7dff6a');
      grad.addColorStop(0.6, '#ffd23f');
      grad.addColorStop(1, '#ff5a3c');
      ctx.fillStyle = grad;
      ctx.fillRect(mx, my, mw * clamp(ui.charge, 0, 1), 10);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ui.charge > 0.85 ? 'POWER SHOT — RELEASE!' : 'HOLD SPACE TO CHARGE THE SHOT', cx, my - 5);
    }
  }

  function drawBanner(match) {
    const b = match.banner;
    if (!b) return;
    const pop = b.t > 2.2 ? (2.6 - b.t) / 0.4 : 1;
    const scale = 1 + Math.max(0, pop - 1) * 0.4;
    const cx = view.w / 2;
    const cy = view.h * 0.32;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.strokeText(b.text, 0, 0);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(b.text, 0, 0);
    if (b.sub) {
      ctx.font = 'bold 19px system-ui, sans-serif';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.strokeText(b.sub, 0, 46);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(b.sub, 0, 46);
    }
    ctx.restore();
  }

  function drawTicker(feed) {
    if (!feed || feed.length === 0) return;
    const line = feed[feed.length - 1];
    const h = 26;
    const y = view.h - h;
    ctx.fillStyle = 'rgba(8,20,40,0.82)';
    ctx.fillRect(0, y, view.w, h);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('LIVE', 12, y + h / 2 + 1);
    ctx.fillStyle = '#ffffff';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillText(line.text, 52, y + h / 2 + 1);
  }

  function drawShootoutOverlay(match) {
    const s = match.shootout;
    if (!s) return;
    const cx = view.w / 2;
    const top = view.oy + 14;
    ctx.fillStyle = 'rgba(8,20,40,0.85)';
    roundRect(ctx, cx - 210, top, 420, 74, 10);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText(`PENALTY SHOOTOUT — ROUND ${s.round}`, cx, top + 16);
    const marks = (team) => s.taken[team].map((r) => (r === 'goal' ? '●' : '✕')).join('  ');
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.fillStyle = CLUBS[0].shirt;
    ctx.fillText(`BAY  ${marks(0) || '—'}`, cx - 105, top + 44);
    ctx.fillStyle = CLUBS[1].shirt;
    ctx.fillText(`DUN  ${marks(1) || '—'}`, cx + 105, top + 44);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(`${s.goals[0]} — ${s.goals[1]}`, cx, top + 44);
    if (s.stage === 'aim') {
      if (s.kickerTeam === 0) {
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.fillText('AIM WITH UP / DOWN — HOLD SPACE, RELEASE TO SHOOT', cx, view.h - 46);
        const gp = toScreen(view, PITCH_W, s.aimY);
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(gp.x - 6, gp.y, 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(gp.x - 22, gp.y);
        ctx.lineTo(gp.x + 10, gp.y);
        ctx.moveTo(gp.x - 6, gp.y - 16);
        ctx.lineTo(gp.x - 6, gp.y + 16);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.fillText('THEY SHOOT — MOVE YOUR KEEPER WITH UP / DOWN', cx, view.h - 46);
      }
    }
    if (s.result) {
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillStyle = s.result === 'goal' ? '#7dff6a' : '#ff8a7a';
      ctx.fillText(s.result === 'goal' ? 'SCORED!' : s.result === 'save' ? 'SAVED!' : 'WIDE!', cx, view.h * 0.42);
    }
  }

  function drawTitle(match, ui) {
    ctx.fillStyle = 'rgba(6,16,34,0.62)';
    ctx.fillRect(0, 0, view.w, view.h);
    const cx = view.w / 2;
    const cy = view.h * 0.30;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('THE GOLDEN BOOT DERBY', cx, cy - 96);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 72px system-ui, sans-serif';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.strokeText('STRIKER BAY', cx, cy - 44);
    ctx.fillText('STRIKER BAY', cx, cy - 44);
    ctx.fillStyle = '#9fd8ff';
    ctx.font = 'italic bold 24px system-ui, sans-serif';
    ctx.fillText('Five-a-side. Two minutes. One Golden Boot.', cx, cy + 6);
    // Difficulty cards.
    const cardW = 210;
    const cardH = 74;
    const gap = 18;
    const totalW = cardW * 3 + gap * 2;
    const x0 = cx - totalW / 2;
    const y0 = cy + 44;
    const labels = ['AMATEUR', 'PRO', 'LEGEND'];
    const blurbs = ['Gentle pressing', 'A proper contest', 'Relentless Wolves'];
    labels.forEach((label, i) => {
      const x = x0 + i * (cardW + gap);
      const sel = ui.diffIdx === i;
      ctx.fillStyle = sel ? '#ffd23f' : 'rgba(18,41,77,0.92)';
      roundRect(ctx, x, y0, cardW, cardH, 10);
      ctx.fill();
      ctx.strokeStyle = sel ? '#ffffff' : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = sel ? 3 : 1;
      ctx.stroke();
      ctx.fillStyle = sel ? '#12294d' : '#ffffff';
      ctx.font = 'bold 19px system-ui, sans-serif';
      ctx.fillText(`${i + 1} · ${label}`, x + cardW / 2, y0 + 24);
      ctx.fillStyle = sel ? '#3a4a63' : '#bcd6ee';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText(blurbs[i], x + cardW / 2, y0 + 50);
    });
    // Stadium picker.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`STADIUM:  ${['DAY', 'DUSK', 'NIGHT'][ui.stadiumIdx]}   (press 7 / 8 / 9)`, cx, y0 + cardH + 30);
    // Controls.
    ctx.fillStyle = '#dfeefc';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Move  WASD / Arrows      Sprint  Shift      Shoot  hold SPACE, release      Pass  X or click      Through ball  C', cx, y0 + cardH + 58);
    ctx.fillText('Tackle  X while defending      Switch player  Q      Pause  P      Sound  M', cx, y0 + cardH + 80);
    const blink = Math.sin(time * 4) > -0.2;
    if (blink) {
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('PRESS ENTER TO KICK OFF', cx, y0 + cardH + 118);
    }
    if (ui.best) {
      ctx.fillStyle = '#9fd8ff';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText(ui.best, cx, y0 + cardH + 146);
    }
  }

  function drawPause(match) {
    ctx.fillStyle = 'rgba(6,16,34,0.72)';
    ctx.fillRect(0, 0, view.w, view.h);
    const cx = view.w / 2;
    const cy = view.h * 0.4;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px system-ui, sans-serif';
    ctx.fillText('PAUSED', cx, cy - 60);
    ctx.fillStyle = '#dfeefc';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('WASD move · Shift sprint · SPACE shoot · X pass · C through ball · Q switch', cx, cy - 8);
    ctx.fillText('Click to pass toward the mouse · M sound · R restart the derby', cx, cy + 18);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText('P or ESC to resume', cx, cy + 62);
  }

  function drawOver(match, ui) {
    ctx.fillStyle = 'rgba(6,16,34,0.78)';
    ctx.fillRect(0, 0, view.w, view.h);
    const cx = view.w / 2;
    const panelW = Math.min(680, view.w - 60);
    const panelH = 440;
    const px = cx - panelW / 2;
    const py = (view.h - panelH) / 2;
    ctx.fillStyle = '#10233f';
    roundRect(ctx, px, py, panelW, panelH, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const title = match.winner === 'draw'
      ? 'FULL TIME — ALL SQUARE'
      : match.winner === 0
        ? 'FULL TIME — GULLS WIN!'
        : 'FULL TIME — WOLVES WIN';
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText(title, cx, py + 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.fillText(`BAY ${match.score[0]} — ${match.score[1]} DUN`, cx, py + 86);
    if (match.shootout) {
      ctx.fillStyle = '#9fd8ff';
      ctx.font = '15px system-ui, sans-serif';
      ctx.fillText(`Penalties ${match.shootout.goals[0]} — ${match.shootout.goals[1]}`, cx, py + 118);
    }
    ctx.fillStyle = '#dfeefc';
    ctx.font = '14px system-ui, sans-serif';
    const scorerText = match.scorers.length > 0
      ? match.scorers.map((s) => `${s.name} ${s.minute}'`).join('   ·   ')
      : 'No goals — a goalless derby';
    ctx.fillText(`Goals: ${scorerText}`, cx, py + 146);
    const rows = [
      ['Shots', match.stats[0].shots, match.stats[1].shots],
      ['On target', match.stats[0].onTarget, match.stats[1].onTarget],
      ['Passes', match.stats[0].passesDone, match.stats[1].passesDone],
      ['Tackles', match.stats[0].tackles, match.stats[1].tackles],
      ['Fouls', match.stats[0].fouls, match.stats[1].fouls],
      ['Possession', `${Math.round((match.stats[0].possession / Math.max(1, match.stats[0].possession + match.stats[1].possession)) * 100)}%`, `${Math.round((match.stats[1].possession / Math.max(1, match.stats[0].possession + match.stats[1].possession)) * 100)}%`],
    ];
    const tableY = py + 172;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = '#9fc3e8';
    ctx.fillText('BAY', cx - 150, tableY);
    ctx.fillText('DUN', cx + 150, tableY);
    ctx.font = '14px system-ui, sans-serif';
    rows.forEach((row, i) => {
      const y = tableY + 24 + i * 22;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0)';
      ctx.fillRect(px + 40, y - 10, panelW - 80, 20);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(row[1]), cx - 150, y);
      ctx.fillText(String(row[2]), cx + 150, y);
      ctx.fillStyle = '#bcd6ee';
      ctx.fillText(row[0], cx, y);
    });
    if (ui.motm) {
      const my = tableY + 24 + rows.length * 22 + 16;
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.fillText(`MAN OF THE MATCH — ${ui.motm.player.name} (${CLUBS[ui.motm.player.team].short}) · ${ui.motm.player.goals} goal${ui.motm.player.goals === 1 ? '' : 's'}, ${ui.motm.player.passesDone} passes, ${ui.motm.player.tackles} tackles`, cx, my);
    }
    const blink = Math.sin(time * 4) > -0.2;
    if (blink) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.fillText('R — PLAY AGAIN      ENTER — BACK TO TITLE', cx, py + panelH - 26);
    }
  }

  function drawConfetti(dt) {
    for (let i = confetti.length - 1; i >= 0; i -= 1) {
      const c = confetti[i];
      c.life -= dt;
      if (c.life <= 0) {
        confetti.splice(i, 1);
        continue;
      }
      c.vy += 520 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vr * dt;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.globalAlpha = Math.min(1, c.life);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Paint one frame. `ui` carries the screen and menu state; `dt` is the
   * frame time in seconds for crowd and confetti animation.
   */
  function draw(match, ui, dt) {
    time += dt;
    const theme = match.stadium;
    ctx.clearRect(0, 0, view.w, view.h);
    drawSky(theme);
    drawStands(theme, match.crowdLevel, match.crowdJump);
    drawPitch(theme);
    drawGoals();
    drawPlayers(match, ui);
    drawBall(match);
    drawHud(match, ui);
    drawBanner(match);
    drawConfetti(dt);
    if (match.phase === 'shootout') drawShootoutOverlay(match);
    drawTicker(ui.feed);
    if (ui.screen === SCREEN_TITLE) drawTitle(match, ui);
    else if (ui.screen === SCREEN_PAUSE) drawPause(match);
    else if (ui.screen === SCREEN_OVER) drawOver(match, ui);
  }

  return { draw, goalBurst, resize, getView: () => view };
}
