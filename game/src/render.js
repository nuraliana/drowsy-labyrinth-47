// Canvas rendering: board, filling map, HUD and screens. Pure drawing, no rules here.
import { BOARD, HELP_LINES, LEVELS, PANEL, THEME, VIEW } from './config.js';
import { cellHash } from './random.js';
import { cellIndex } from './maze.js';
import { gradeRun, totalTime } from './world.js';

const P = THEME.palette;
const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';

export function boardGeometry(world) {
  const cell = Math.min(BOARD.w / world.maze.cols, BOARD.h / world.maze.rows);
  const w = cell * world.maze.cols;
  const h = cell * world.maze.rows;
  return { cell, x: BOARD.x + (BOARD.w - w) / 2, y: BOARD.y + (BOARD.h - h) / 2, w, h };
}

export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, value, x, y, size, colour, align = 'left', weight = 600) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

export function drawScene(ctx, world, ui, now) {
  drawBackdrop(ctx, now);
  drawHeader(ctx, world, ui);
  drawBoard(ctx, world, ui, now);
  drawPanel(ctx, world, ui, now);
  if (ui.screen === 'start') drawStartScreen(ctx, world, ui, now);
  if (ui.screen === 'won') drawWinScreen(ctx, world, ui, now);
  if (ui.screen === 'lost') drawLostScreen(ctx, world, ui);
  if (ui.paused && ui.screen === 'play') drawPauseScreen(ctx);
}

function drawBackdrop(ctx, now) {
  const grad = ctx.createRadialGradient(420, 320, 80, 640, 360, 900);
  grad.addColorStop(0, P.bgGlow);
  grad.addColorStop(1, P.bgDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Deterministic sky sparkle behind everything.
  for (let i = 0; i < 90; i++) {
    const x = cellHash(i, 7, 3) * VIEW.width;
    const y = cellHash(i, 11, 5) * VIEW.height;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(now * 0.8 + i));
    ctx.globalAlpha = 0.16 * tw;
    ctx.fillStyle = P.ink;
    ctx.beginPath();
    ctx.arc(x, y, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHeader(ctx, world, ui) {
  text(ctx, THEME.title, 24, 34, 30, P.accent, 'left', 800);
  text(ctx, `Level ${world.levelIndex + 1} · ${world.spec.name}`, 24, 64, 17, P.dim);
  const mute = ui.muted ? 'M sound: OFF' : 'M sound: ON';
  text(ctx, mute, 820, 34, 14, P.dim, 'right');
  text(ctx, ui.paused ? 'PAUSED' : 'P pause · R restart', 820, 64, 14, P.dim, 'right');
}

function drawBoard(ctx, world, ui, now) {
  const g = boardGeometry(world);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  roundRect(ctx, g.x - 10, g.y - 10, g.w + 20, g.h + 20, 14);
  ctx.fillStyle = P.panel;
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = P.panelEdge;
  ctx.lineWidth = 2;
  roundRect(ctx, g.x - 10, g.y - 10, g.w + 20, g.h + 20, 14);
  ctx.stroke();

  drawFloors(ctx, world, g, now);
  drawTrailAndHint(ctx, world, g, now);
  drawPickups(ctx, world, g, now);
  drawWalls(ctx, world, g);
  drawStartLabel(ctx, world, g);
  drawDecor(ctx, world, g, now);
  drawExit(ctx, world, g, now);
  for (const sentry of world.sentries) drawSentry(ctx, world, g, sentry, now);
  drawHero(ctx, world, g, now);
  drawParticles(ctx, world, g);
  if (world.message && now < world.messageUntil && ui.screen === 'play') {
    // Slim strip in the slack below the board: it never covers a corridor.
    const w = Math.min(g.w - 40, 640);
    const stripY = Math.min(g.y + g.h + 16, VIEW.height - 38);
    roundRect(ctx, g.x + (g.w - w) / 2, stripY, w, 30, 9);
    ctx.fillStyle = 'rgba(10,6,26,0.92)';
    ctx.fill();
    ctx.strokeStyle = P.accent;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, world.message, g.x + g.w / 2, stripY + 15, 15, P.ink, 'center', 700);
  }
}

function cellCentre(g, x, y) {
  return { x: g.x + (x + 0.5) * g.cell, y: g.y + (y + 0.5) * g.cell };
}

function drawFloors(ctx, world, g, now) {
  for (const cell of world.maze.cells) {
    const x = g.x + cell.x * g.cell;
    const y = g.y + cell.y * g.cell;
    ctx.fillStyle = (cell.x + cell.y) % 2 === 0 ? P.floorA : P.floorB;
    ctx.fillRect(x, y, g.cell + 0.5, g.cell + 0.5);
    const sparkle = cellHash(cell.x, cell.y, 9);
    if (sparkle > 0.82) {
      ctx.globalAlpha = 0.25 + 0.2 * Math.sin(now * 2 + sparkle * 20);
      ctx.fillStyle = P.accent;
      ctx.beginPath();
      ctx.arc(x + g.cell * (0.25 + sparkle * 0.5), y + g.cell * 0.35, Math.max(1.2, g.cell * 0.045), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  // Start pad.
  const s = cellCentre(g, world.start.x, world.start.y);
  ctx.strokeStyle = P.dim;
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(s.x, s.y, g.cell * 0.34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

// Drawn after the walls so no wall line ever strikes through the tag.
function drawStartLabel(ctx, world, g) {
  const s = cellCentre(g, world.start.x, world.start.y);
  const labelY = world.start.y >= world.maze.rows - 1 ? s.y - g.cell * 0.4 : s.y + g.cell * 0.4;
  const labelX = Math.min(Math.max(s.x, g.x + 25), g.x + g.w - 25);
  roundRect(ctx, labelX - 23, labelY - 8, 46, 16, 8);
  ctx.fillStyle = 'rgba(10,6,26,0.88)';
  ctx.fill();
  text(ctx, 'START', labelX, labelY, 10, P.dim, 'center', 800);
}

function drawTrailAndHint(ctx, world, g, now) {
  // Faint footprints on every visited cell: your route so far, at a glance.
  ctx.fillStyle = P.accent;
  for (const idx of world.visited) {
    const x = idx % world.maze.cols;
    const y = Math.floor(idx / world.maze.cols);
    const c = cellCentre(g, x, y);
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.arc(c.x, c.y, g.cell * 0.13, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Star crumbs: small sand-gold stars dropped in a corner of the cell,
  // clear of the hero, the YOU tag and the junction itself.
  for (const idx of world.chalkMarks) {
    const x = idx % world.maze.cols;
    const y = Math.floor(idx / world.maze.cols);
    const c = cellCentre(g, x, y);
    const cx = c.x + g.cell * 0.27;
    const cy = c.y + g.cell * 0.27;
    const r = Math.max(5, g.cell * 0.17);
    ctx.beginPath();
    for (let point = 0; point < 8; point++) {
      const angle = point * Math.PI / 4 - Math.PI / 2;
      const radius = point % 2 === 0 ? r : r * 0.42;
      const px = cx + Math.cos(angle) * radius;
      const py = cy + Math.sin(angle) * radius;
      if (point === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.save();
    ctx.shadowColor = P.chalk;
    ctx.shadowBlur = 7;
    ctx.fillStyle = P.chalk;
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(58,38,8,0.85)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  // Compass pulse: a dotted lavender trail, deliberately unlike the solid
  // mint glow of the Dawn Gate so the exit stays the brightest landmark.
  if (world.hintPath.length && now < world.hintUntil) {
    ctx.save();
    ctx.strokeStyle = '#d8c8ff';
    ctx.lineWidth = Math.max(4, g.cell * 0.17);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([0.1, Math.max(9, g.cell * 0.34)]);
    ctx.shadowColor = '#b79cff';
    ctx.shadowBlur = 8;
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(now * 6);
    ctx.beginPath();
    const hero = cellCentre(g, world.hero.x, world.hero.y);
    ctx.moveTo(hero.x, hero.y);
    for (const step of world.hintPath) {
      const c = cellCentre(g, step.x, step.y);
      ctx.lineTo(c.x, c.y);
    }
    ctx.stroke();
    ctx.restore();
  }
}

function drawPickups(ctx, world, g, now) {
  for (const trap of world.traps) {
    const c = cellCentre(g, trap.x, trap.y);
    // Quicksand pit: cracked sand rim sinking to a dark throat, with the
    // clock cost on a red tag so it can never read as a reward.
    ctx.globalAlpha = trap.sprung ? 0.5 : 1;
    ctx.fillStyle = P.trap;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y - g.cell * 0.06, g.cell * 0.4, g.cell * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a5a24';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y - g.cell * 0.06, g.cell * 0.29, g.cell * 0.21, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#241105';
    ctx.beginPath();
    ctx.ellipse(c.x, c.y - g.cell * 0.06, g.cell * 0.17, g.cell * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(36,17,5,0.75)';
    ctx.lineWidth = 1.4;
    for (let crack = 0; crack < 6; crack++) {
      const angle = crack * Math.PI / 3 + 0.4;
      ctx.beginPath();
      ctx.moveTo(c.x + Math.cos(angle) * g.cell * 0.3, c.y - g.cell * 0.06 + Math.sin(angle) * g.cell * 0.22);
      ctx.lineTo(c.x + Math.cos(angle) * g.cell * 0.42, c.y - g.cell * 0.06 + Math.sin(angle) * g.cell * 0.32);
      ctx.stroke();
    }
    const tagW = Math.max(34, g.cell * 0.72);
    const tagH = Math.max(16, g.cell * 0.34);
    roundRect(ctx, c.x - tagW / 2, c.y + g.cell * 0.14, tagW, tagH, tagH / 2);
    ctx.fillStyle = '#8c2b1b';
    ctx.fill();
    ctx.strokeStyle = '#ffb59d';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    text(ctx, '⏱+5s', c.x, c.y + g.cell * 0.14 + tagH / 2, Math.max(11, g.cell * 0.24), '#fff3e6', 'center', 800);
    ctx.globalAlpha = 1;
  }
  for (const gem of world.gems) {
    if (gem.taken) continue;
    const c = cellCentre(g, gem.x, gem.y);
    const bob = Math.sin(now * 3 + gem.x * 1.7 + gem.y) * g.cell * 0.05;
    const r = g.cell * 0.24;
    ctx.save();
    ctx.shadowColor = P.gem;
    ctx.shadowBlur = 12;
    ctx.fillStyle = P.gem;
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - r + bob);
    ctx.lineTo(c.x + r * 0.72, c.y + bob);
    ctx.lineTo(c.x, c.y + r + bob);
    ctx.lineTo(c.x - r * 0.72, c.y + bob);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(c.x - r * 0.2, c.y - r * 0.25 + bob, r * 0.18, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const key of world.keys) {
    if (key.taken) continue;
    const c = cellCentre(g, key.x, key.y);
    const bob = Math.sin(now * 2.4 + key.x) * g.cell * 0.05;
    ctx.save();
    ctx.shadowColor = P.key;
    ctx.shadowBlur = 14;
    ctx.strokeStyle = P.key;
    ctx.lineWidth = Math.max(2.5, g.cell * 0.09);
    ctx.beginPath();
    ctx.arc(c.x - g.cell * 0.12, c.y + bob, g.cell * 0.17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(c.x + g.cell * 0.02, c.y + bob);
    ctx.lineTo(c.x + g.cell * 0.3, c.y + bob);
    ctx.moveTo(c.x + g.cell * 0.2, c.y + bob);
    ctx.lineTo(c.x + g.cell * 0.2, c.y + g.cell * 0.16 + bob);
    ctx.moveTo(c.x + g.cell * 0.3, c.y + bob);
    ctx.lineTo(c.x + g.cell * 0.3, c.y + g.cell * 0.2 + bob);
    ctx.stroke();
    ctx.restore();
  }
}

function drawExit(ctx, world, g, now) {
  const c = cellCentre(g, world.exit.x, world.exit.y);
  const unlocked = world.keysGot >= world.keysNeeded;
  const pulse = 0.75 + 0.25 * Math.sin(now * 4);
  ctx.save();
  ctx.shadowColor = unlocked ? P.exit : P.key;
  ctx.shadowBlur = 26 * pulse;
  const grad = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, g.cell * 0.52);
  grad.addColorStop(0, P.exitCore);
  grad.addColorStop(0.55, unlocked ? P.exit : P.key);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(c.x, c.y, g.cell * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Portal arch.
  ctx.strokeStyle = unlocked ? P.exit : P.key;
  ctx.lineWidth = Math.max(3, g.cell * 0.1);
  ctx.beginPath();
  ctx.arc(c.x, c.y + g.cell * 0.18, g.cell * 0.3, Math.PI, 0);
  ctx.lineTo(c.x + g.cell * 0.3, c.y + g.cell * 0.38);
  ctx.moveTo(c.x - g.cell * 0.3, c.y + g.cell * 0.18);
  ctx.lineTo(c.x - g.cell * 0.3, c.y + g.cell * 0.38);
  ctx.stroke();
  if (!unlocked) {
    text(ctx, '🔒', c.x, c.y + g.cell * 0.05, Math.max(13, g.cell * 0.42), P.ink, 'center');
  }
  // Label pill so the way out reads even shrunk to a thumbnail.
  const label = unlocked ? `EXIT · ${THEME.exitName}` : `${THEME.exitName} · ${world.keysGot}/${world.keysNeeded} KEYS`;
  ctx.font = `800 13px ${FONT}`;
  const w = ctx.measureText(label).width + 18;
  const lx = Math.min(Math.max(c.x - w / 2, g.x + 2), g.x + g.w - w - 2);
  const ly = c.y - g.cell * 0.62 - 24 < g.y ? c.y + g.cell * 0.55 : c.y - g.cell * 0.62 - 24;
  roundRect(ctx, lx, ly, w, 24, 12);
  ctx.fillStyle = unlocked ? P.exit : P.key;
  ctx.fill();
  text(ctx, label, lx + w / 2, ly + 12, 13, '#10231c', 'center', 800);
}

function drawWalls(ctx, world, g) {
  ctx.lineCap = 'round';
  // Dark under-stroke first for depth, bright cap second.
  for (const pass of [0, 1]) {
    ctx.strokeStyle = pass === 0 ? P.wallDark : P.wall;
    ctx.lineWidth = pass === 0 ? Math.max(5, g.cell * 0.2) : Math.max(3.5, g.cell * 0.14);
    ctx.beginPath();
    for (const cell of world.maze.cells) {
      const x = g.x + cell.x * g.cell;
      const y = g.y + cell.y * g.cell;
      if (cell.walls[0]) { ctx.moveTo(x, y); ctx.lineTo(x + g.cell, y); }
      if (cell.walls[3]) { ctx.moveTo(x, y); ctx.lineTo(x, y + g.cell); }
      if (cell.y === world.maze.rows - 1 && cell.walls[2]) { ctx.moveTo(x, y + g.cell); ctx.lineTo(x + g.cell, y + g.cell); }
      if (cell.x === world.maze.cols - 1 && cell.walls[1]) { ctx.moveTo(x + g.cell, y); ctx.lineTo(x + g.cell, y + g.cell); }
    }
    ctx.stroke();
  }
  // Rubble where a wall was blasted / phased open.
  for (const broken of world.brokenWalls) {
    const c = cellCentre(g, broken.x, broken.y);
    const dx = [0, 0.5, 0, -0.5][broken.dir] * g.cell;
    const dy = [-0.5, 0, 0.5, 0][broken.dir] * g.cell;
    ctx.fillStyle = P.wallDark;
    for (let i = 0; i < 5; i++) {
      const ox = (cellHash(broken.x + i, broken.y, 21) - 0.5) * g.cell * 0.5;
      const oy = (cellHash(broken.x, broken.y + i, 22) - 0.5) * g.cell * 0.5;
      ctx.beginPath();
      ctx.arc(c.x + dx + ox, c.y + dy + oy, 2.5 + cellHash(i, broken.x, 23) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Theme set-dressing tucked into wall corners so corridors stay readable.
function drawDecor(ctx, world, g, now) {
  const kind = THEME.decor;
  for (const cell of world.maze.cells) {
    const h = cellHash(cell.x, cell.y, 31);
    if (h < 0.86) continue;
    const x = g.x + cell.x * g.cell;
    const y = g.y + cell.y * g.cell;
    const r = g.cell * 0.16;
    ctx.save();
    ctx.globalAlpha = 0.9;
    if (kind === 'dunes') {
      ctx.fillStyle = P.wallTop;
      ctx.beginPath();
      ctx.moveTo(x + 3, y + g.cell - 3);
      ctx.quadraticCurveTo(x + g.cell * 0.3, y + g.cell * 0.55, x + g.cell * 0.55, y + g.cell - 3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = P.ink;
      ctx.beginPath();
      ctx.arc(x + g.cell * 0.8, y + g.cell * 0.2, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'mushrooms') {
      ctx.fillStyle = '#e8f7d9';
      ctx.fillRect(x + g.cell * 0.14, y + g.cell * 0.72, g.cell * 0.09, g.cell * 0.2);
      ctx.fillStyle = P.accent;
      ctx.shadowColor = P.accent;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(x + g.cell * 0.185, y + g.cell * 0.72, r, Math.PI, 0);
      ctx.fill();
    } else if (kind === 'books') {
      const cols = [P.accent, P.exit, P.sentry, P.gem];
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = cols[Math.floor(cellHash(cell.x, cell.y, 40 + i) * cols.length)];
        ctx.fillRect(x + 3 + i * g.cell * 0.11, y + g.cell * 0.68, g.cell * 0.09, g.cell * 0.26);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.moveTo(x + g.cell * 0.78, y + g.cell * 0.12);
      ctx.lineTo(x + g.cell * 0.88, y + g.cell * 0.3);
      ctx.lineTo(x + g.cell * 0.68, y + g.cell * 0.3);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'forge') {
      ctx.strokeStyle = P.accent;
      ctx.lineWidth = 2;
      ctx.shadowColor = P.accent;
      ctx.shadowBlur = 7;
      ctx.beginPath();
      ctx.moveTo(x + 3, y + g.cell - 4);
      ctx.lineTo(x + g.cell * 0.28, y + g.cell * 0.78);
      ctx.lineTo(x + g.cell * 0.45, y + g.cell * 0.9);
      ctx.stroke();
      ctx.fillStyle = P.key;
      ctx.beginPath();
      ctx.arc(x + g.cell * 0.82, y + g.cell * 0.82, 2.4 + Math.sin(now * 5 + h * 30), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawSentry(ctx, world, g, sentry, now) {
  const c = cellCentre(g, sentry.px, sentry.py);
  const frozen = now < world.frozenUntil;
  const r = g.cell * 0.34;
  // Dune warden: hooded robe, brass headband and a spear, not a ghost.
  ctx.save();
  ctx.strokeStyle = '#d9a45b';
  ctx.lineWidth = Math.max(2.5, r * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(c.x + r * 1.02, c.y - r * 0.72);
  ctx.lineTo(c.x + r * 1.02, c.y + r * 1.02);
  ctx.stroke();
  ctx.fillStyle = P.accent;
  ctx.beginPath();
  ctx.moveTo(c.x + r * 1.02, c.y - r * 1.18);
  ctx.lineTo(c.x + r * 1.2, c.y - r * 0.68);
  ctx.lineTo(c.x + r * 0.84, c.y - r * 0.68);
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = frozen ? P.gem : P.sentry;
  ctx.shadowBlur = 14;
  ctx.fillStyle = frozen ? '#9fd8e8' : P.sentry;
  ctx.beginPath();
  ctx.moveTo(c.x, c.y - r * 1.12);
  ctx.quadraticCurveTo(c.x + r * 0.92, c.y - r * 0.55, c.x + r * 0.78, c.y + r * 0.18);
  ctx.lineTo(c.x + r * 0.92, c.y + r * 1.02);
  ctx.lineTo(c.x + r * 0.3, c.y + r * 1.02);
  ctx.lineTo(c.x, c.y + r * 0.82);
  ctx.lineTo(c.x - r * 0.3, c.y + r * 1.02);
  ctx.lineTo(c.x - r * 0.92, c.y + r * 1.02);
  ctx.lineTo(c.x - r * 0.78, c.y + r * 0.18);
  ctx.quadraticCurveTo(c.x - r * 0.92, c.y - r * 0.55, c.x, c.y - r * 1.12);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(90,16,36,0.8)';
  ctx.lineWidth = Math.max(2, r * 0.13);
  ctx.beginPath();
  ctx.moveTo(c.x - r * 0.72, c.y + r * 0.42);
  ctx.lineTo(c.x + r * 0.72, c.y + r * 0.42);
  ctx.stroke();
  ctx.strokeStyle = P.accent;
  ctx.lineWidth = Math.max(3, r * 0.2);
  ctx.beginPath();
  ctx.arc(c.x, c.y - r * 0.34, r * 0.58, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  ctx.fillStyle = P.gem;
  ctx.beginPath();
  ctx.arc(c.x, c.y - r * 0.88, r * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Eyes track the hero: a warden you can feel coming.
  const lookX = Math.sign(world.hero.x - sentry.x) * r * 0.12;
  const lookY = Math.sign(world.hero.y - sentry.y) * r * 0.1;
  ctx.fillStyle = '#fff';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(c.x + side * r * 0.34 + lookX, c.y - r * 0.18 + lookY, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#20102a';
    ctx.beginPath();
    ctx.arc(c.x + side * r * 0.34 + lookX * 1.7, c.y - r * 0.18 + lookY * 1.7, r * 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#5a1024';
    ctx.lineWidth = Math.max(1.6, r * 0.09);
    ctx.beginPath();
    ctx.moveTo(c.x + side * r * 0.56, c.y - r * 0.46);
    ctx.lineTo(c.x + side * r * 0.14, c.y - r * 0.34);
    ctx.stroke();
  }
  if (frozen) {
    ctx.strokeStyle = P.gem;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(c.x, c.y, r * 1.25, 0, Math.PI * 2);
    ctx.stroke();
    text(ctx, 'FROZEN', c.x, c.y - r * 1.55, 11, P.gem, 'center', 800);
  }
}

function drawHero(ctx, world, g, now) {
  const c = cellCentre(g, world.hero.px, world.hero.py);
  const r = g.cell * 0.36;
  const blink = now < world.invulnerableUntil && Math.floor(now * 10) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  ctx.shadowColor = P.hero;
  ctx.shadowBlur = 16;
  // Cloak.
  ctx.fillStyle = P.heroCloak;
  ctx.beginPath();
  ctx.moveTo(c.x, c.y - r * 1.05);
  ctx.quadraticCurveTo(c.x + r * 1.05, c.y + r * 0.4, c.x + r * 0.75, c.y + r);
  ctx.lineTo(c.x - r * 0.75, c.y + r);
  ctx.quadraticCurveTo(c.x - r * 1.05, c.y + r * 0.4, c.x, c.y - r * 1.05);
  ctx.fill();
  ctx.shadowBlur = 0;
  // Face and hood point.
  ctx.fillStyle = P.hero;
  ctx.beginPath();
  ctx.arc(c.x, c.y - r * 0.28, r * 0.52, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = P.heroCloak;
  ctx.beginPath();
  ctx.arc(c.x, c.y - r * 0.42, r * 0.58, Math.PI * 1.05, Math.PI * 1.95);
  ctx.lineTo(c.x, c.y - r * 1.15);
  ctx.closePath();
  ctx.fill();
  // Eyes look toward facing.
  const fx = [0, 1, 0, -1][world.hero.facing] * r * 0.14;
  const fy = [-1, 0, 1, 0][world.hero.facing] * r * 0.1;
  ctx.fillStyle = '#241432';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(c.x + side * r * 0.2 + fx, c.y - r * 0.26 + fy, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  // Lantern glow in hand.
  const lx = c.x + r * 0.85;
  const ly = c.y + r * 0.35 + Math.sin(now * 4) * 1.5;
  ctx.shadowColor = P.accent;
  ctx.shadowBlur = 14;
  ctx.fillStyle = P.accent;
  ctx.beginPath();
  ctx.arc(lx, ly, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (world.phaseReady) {
    ctx.strokeStyle = P.accent;
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(c.x, c.y, r * 1.45, now * 2, now * 2 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // YOU tag on its own dark pill, kept inside the board, never struck
  // through by a wall line or hidden under a crumb.
  const tagX = Math.min(Math.max(c.x, g.x + 20), g.x + g.w - 20);
  const tagY = c.y - r * 1.75 < g.y + 12 ? c.y + r * 1.85 : c.y - r * 1.75;
  roundRect(ctx, tagX - 19, tagY - 9, 38, 18, 9);
  ctx.fillStyle = 'rgba(10,6,26,0.92)';
  ctx.fill();
  ctx.strokeStyle = P.hero;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  text(ctx, 'YOU', tagX, tagY, 11, P.ink, 'center', 800);
}

function drawParticles(ctx, world, g) {
  for (const p of world.particles) {
    const x = g.x + p.x * g.cell;
    const y = g.y + p.y * g.cell;
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(x, y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function statBox(ctx, x, y, w, label, value, colour) {
  roundRect(ctx, x, y, w, 62, 10);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.strokeStyle = P.panelEdge;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + 16, 12, P.dim, 'center', 800);
  text(ctx, value, x + w / 2, y + 41, 25, colour, 'center', 800);
}

function drawPanel(ctx, world, ui, now) {
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 16);
  ctx.fillStyle = P.panel;
  ctx.fill();
  ctx.strokeStyle = P.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  const x = PANEL.x + 20;
  const w = PANEL.w - 40;
  text(ctx, 'RUN', x, PANEL.y + 30, 15, P.accent, 'left', 800);
  text(ctx, `Level ${world.levelIndex + 1}/${LEVELS.length}`, PANEL.x + PANEL.w - 20, PANEL.y + 30, 15, P.dim, 'right', 700);

  const bw = (w - 16) / 3;
  statBox(ctx, x, PANEL.y + 48, bw, '⏱ TIME', formatTime(totalTime(world)), P.ink);
  statBox(ctx, x + bw + 8, PANEL.y + 48, bw, '👣 STEPS', String(world.steps), P.ink);
  statBox(ctx, x + (bw + 8) * 2, PANEL.y + 48, bw, '♥ HEARTS', '♥'.repeat(Math.max(0, world.hearts)) || '—', P.danger);
  statBox(ctx, x, PANEL.y + 120, bw, `◆ ${THEME.gemName.split(' ').pop().toUpperCase()}`, `${world.gemsGot}/${world.gems.length}`, P.gem);
  statBox(ctx, x + bw + 8, PANEL.y + 120, bw, '🔑 KEYS', `${world.keysGot}/${world.keysNeeded}`, P.key);
  statBox(ctx, x + (bw + 8) * 2, PANEL.y + 120, bw, 'PAR', String(world.parSteps), P.dim);

  drawMinimap(ctx, world, x, PANEL.y + 198, w, 252, now);

  let ty = PANEL.y + 478;
  text(ctx, 'TOOLS — change your route', x, ty, 15, P.accent, 'left', 800);
  ty += 26;
  const tools = [
    ['Q', THEME.chalkName, world.chalkLeft],
    ['E', THEME.compassName, world.compassLeft],
    ['F', THEME.signatureName, world.signatureLeft],
  ];
  for (const [keyName, name, left] of tools) {
    roundRect(ctx, x, ty - 15, 34, 30, 7);
    ctx.fillStyle = left > 0 ? P.accent : 'rgba(255,255,255,0.14)';
    ctx.fill();
    text(ctx, keyName, x + 17, ty, 16, left > 0 ? '#241432' : P.dim, 'center', 800);
    text(ctx, name, x + 46, ty, 16, left > 0 ? P.ink : P.dim, 'left', 700);
    text(ctx, `× ${left}`, x + w, ty, 16, left > 0 ? P.accent : P.dim, 'right', 800);
    ty += 38;
  }
  ty += 2;
  text(ctx, 'Arrows/WASD move · click a corridor to walk', x, ty, 13.5, P.dim);
  ty += 21;
  text(ctx, `${THEME.sentryName} −1♥ · ${THEME.trapName} +5s`, x, ty, 13.5, P.dim);
  ty += 21;
  text(ctx, ui.muted ? 'P pause · R restart · M unmute' : 'P pause · R restart · M mute', x, ty, 13.5, P.dim);
}

// The map fills as you explore: explored cells lit, the rest dark, marks kept.
function drawMinimap(ctx, world, x, y, w, h, now) {
  text(ctx, 'MAP — fills as you explore', x, y - 4, 15, P.accent, 'left', 800);
  const exploredRatio = world.explored.size / (world.maze.cols * world.maze.rows);
  text(ctx, `${Math.round(exploredRatio * 100)}% charted`, x + w, y - 4, 14, P.dim, 'right', 700);
  const top = y + 12;
  const cell = Math.min(w / world.maze.cols, (h - 12) / world.maze.rows);
  const mw = cell * world.maze.cols;
  const mh = cell * world.maze.rows;
  const ox = x + (w - mw) / 2;
  const oy = top + (h - 12 - mh) / 2;
  roundRect(ctx, ox - 6, oy - 6, mw + 12, mh + 12, 10);
  ctx.fillStyle = P.mapWall;
  ctx.fill();
  ctx.strokeStyle = P.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const revealAll = now < world.revealUntil;
  for (const cellObj of world.maze.cells) {
    const idx = cellIndex(world.maze.cols, cellObj.x, cellObj.y);
    const seen = world.explored.has(idx) || revealAll;
    const cx = ox + cellObj.x * cell;
    const cy = oy + cellObj.y * cell;
    ctx.fillStyle = seen ? (world.visited.has(idx) ? P.mapSeen : P.mapFloor) : 'rgba(255,255,255,0.045)';
    ctx.fillRect(cx + 0.5, cy + 0.5, cell - 1, cell - 1);
    if (seen) {
      // Real topology: every wall of a charted cell in board-gold, so the
      // map reads as corridors and dead ends, not purple coverage blobs.
      ctx.strokeStyle = P.wall;
      ctx.lineWidth = Math.max(1.5, cell * 0.17);
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (cellObj.walls[0]) { ctx.moveTo(cx, cy); ctx.lineTo(cx + cell, cy); }
      if (cellObj.walls[1]) { ctx.moveTo(cx + cell, cy); ctx.lineTo(cx + cell, cy + cell); }
      if (cellObj.walls[2]) { ctx.moveTo(cx, cy + cell); ctx.lineTo(cx + cell, cy + cell); }
      if (cellObj.walls[3]) { ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + cell); }
      ctx.stroke();
    }
  }
  const dot = (cx, cy, colour, r) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const gem of world.gems) {
    if (!gem.taken && world.explored.has(cellIndex(world.maze.cols, gem.x, gem.y))) dot(gem.x, gem.y, P.gem, Math.max(2, cell * 0.18));
  }
  for (const key of world.keys) {
    if (!key.taken && world.explored.has(cellIndex(world.maze.cols, key.x, key.y))) dot(key.x, key.y, P.key, Math.max(2.4, cell * 0.22));
  }
  for (const idx of world.chalkMarks) {
    dot(idx % world.maze.cols, Math.floor(idx / world.maze.cols), P.chalk, Math.max(2, cell * 0.16));
  }
  if (world.exitKnown || world.explored.has(cellIndex(world.maze.cols, world.exit.x, world.exit.y)) || revealAll) {
    const ex = ox + (world.exit.x + 0.5) * cell;
    const ey = oy + (world.exit.y + 0.5) * cell;
    ctx.save();
    ctx.shadowColor = P.exit;
    ctx.shadowBlur = 10;
    ctx.fillStyle = P.exit;
    ctx.beginPath();
    ctx.arc(ex, ey, Math.max(3.4, cell * 0.3), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    const exitLabelX = Math.min(Math.max(ex, ox + 17), ox + mw - 17);
    const exitLabelY = ey - Math.max(9, cell * 0.55) < oy + 8 ? ey + Math.max(11, cell * 0.62) : ey - Math.max(9, cell * 0.55);
    roundRect(ctx, exitLabelX - 17, exitLabelY - 8, 34, 16, 8);
    ctx.fillStyle = 'rgba(10,6,26,0.9)';
    ctx.fill();
    text(ctx, 'EXIT', exitLabelX, exitLabelY, 10, P.exit, 'center', 800);
  }
  for (const sentry of world.sentries) {
    if (world.explored.has(cellIndex(world.maze.cols, sentry.x, sentry.y))) {
      dot(sentry.x, sentry.y, now < world.frozenUntil ? P.gem : P.sentry, Math.max(2.6, cell * 0.24));
    }
  }
  // Hero: white-ringed dot, impossible to lose.
  const hx = ox + (world.hero.x + 0.5) * cell;
  const hy = oy + (world.hero.y + 0.5) * cell;
  ctx.fillStyle = P.hero;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(hx, hy, Math.max(3.6, cell * 0.3), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function overlayCard(ctx, w, h) {
  ctx.fillStyle = 'rgba(8,5,22,0.9)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const x = (VIEW.width - w) / 2;
  const y = (VIEW.height - h) / 2;
  roundRect(ctx, x, y, w, h, 20);
  ctx.fillStyle = P.panel;
  ctx.fill();
  ctx.strokeStyle = P.accent;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  return { x, y };
}

function drawStartScreen(ctx, world, ui, now) {
  const { x, y } = overlayCard(ctx, 780, 560);
  const cx = x + 390;
  text(ctx, THEME.title, cx, y + 62, 42, P.accent, 'center', 800);
  text(ctx, THEME.subtitle, cx, y + 104, 17, P.dim, 'center', 600);
  let ly = y + 148;
  for (const line of HELP_LINES) {
    text(ctx, line, cx, ly, 16.5, P.ink, 'center', 600);
    ly += 30;
  }
  ly += 8;
  text(ctx, 'CHOOSE A LEVEL (keys 1–8)', cx, ly, 14, P.accent, 'center', 800);
  ly += 34;
  const chipW = 78;
  const totalW = LEVELS.length * chipW + (LEVELS.length - 1) * 8;
  for (let i = 0; i < LEVELS.length; i++) {
    const chipX = cx - totalW / 2 + i * (chipW + 8);
    const chosen = i === ui.selectedLevel;
    roundRect(ctx, chipX, ly - 22, chipW, 44, 10);
    ctx.fillStyle = chosen ? P.accent : 'rgba(255,255,255,0.08)';
    ctx.fill();
    text(ctx, `${i + 1}`, chipX + chipW / 2, ly - 6, 19, chosen ? '#241432' : P.ink, 'center', 800);
    text(ctx, `${LEVELS[i].cols}×${LEVELS[i].rows}`, chipX + chipW / 2, ly + 12, 11, chosen ? '#241432' : P.dim, 'center', 700);
  }
  ly += 58;
  const pulse = 0.85 + 0.15 * Math.sin(now * 4);
  roundRect(ctx, cx - 190, ly - 28, 380, 56, 14);
  ctx.fillStyle = P.exit;
  ctx.globalAlpha = pulse;
  ctx.fill();
  ctx.globalAlpha = 1;
  text(ctx, `▶  START LEVEL ${ui.selectedLevel + 1} — ${LEVELS[ui.selectedLevel].name}`, cx, ly, 19, '#10231c', 'center', 800);
  text(ctx, 'Press Enter or click Start · every maze is seeded and solvable', cx, ly + 52, 14, P.dim, 'center');
}

export const START_BUTTON = { x: 640 - 190, y: 480, w: 380, h: 56 };

function drawWinScreen(ctx, world, ui, now) {
  const grade = gradeRun(world);
  const { x, y } = overlayCard(ctx, 700, 500);
  const cx = x + 350;
  text(ctx, '✦ LEVEL COMPLETE ✦', cx, y + 58, 38, P.exit, 'center', 800);
  text(ctx, `${THEME.exitName} reached on Level ${world.levelIndex + 1} · ${world.spec.name}`, cx, y + 98, 17, P.dim, 'center');
  const starY = y + 152;
  for (let i = 0; i < 3; i++) {
    text(ctx, i < grade.stars ? '★' : '☆', cx + (i - 1) * 74, starY, 58, i < grade.stars ? P.key : P.dim, 'center', 800);
  }
  text(ctx, `GRADE ${grade.letter} · ${grade.score}/100`, cx, starY + 52, 24, P.accent, 'center', 800);
  const rows = [
    ['⏱ Time', formatTime(totalTime(world))],
    ['👣 Steps (par ' + world.parSteps + ')', String(world.steps)],
    [`◆ ${THEME.gemName}`, `${world.gemsGot}/${world.gems.length}`],
    ['♥ Hearts left', String(world.hearts)],
  ];
  let ry = starY + 104;
  for (const [label, value] of rows) {
    text(ctx, label, cx - 190, ry, 19, P.dim, 'left', 700);
    text(ctx, value, cx + 190, ry, 21, P.ink, 'right', 800);
    ry += 36;
  }
  const last = world.levelIndex >= LEVELS.length - 1;
  roundRect(ctx, cx - 210, ry + 6, 420, 54, 14);
  ctx.fillStyle = P.exit;
  ctx.fill();
  text(ctx, last ? '▶  PLAY AGAIN — LEVEL 1' : `▶  NEXT: LEVEL ${world.levelIndex + 2} — ${LEVELS[world.levelIndex + 1].name}`, cx, ry + 33, 18, '#10231c', 'center', 800);
  text(ctx, 'Press Enter for next level · R to replay this one', cx, ry + 84, 14, P.dim, 'center');
  // Confetti rains around the card only: grade and stat rows stay clean.
  for (let i = 0; i < 130; i++) {
    const fx = cellHash(i, 3, 51) * VIEW.width;
    const fall = (cellHash(i, 5, 52) * VIEW.height + now * (40 + cellHash(i, 7, 53) * 70)) % VIEW.height;
    if (fx > x - 10 && fx < x + 710 && fall > y - 10 && fall < y + 510) continue;
    const colours = [P.exit, P.accent, P.gem, P.sentry, P.key];
    ctx.fillStyle = colours[i % colours.length];
    ctx.save();
    ctx.translate(fx, fall);
    ctx.rotate(now * 2 + i);
    ctx.fillRect(-4, -2, 8, 4);
    ctx.restore();
  }
}

function drawLostScreen(ctx, world, ui) {
  const { x, y } = overlayCard(ctx, 640, 380);
  const cx = x + 320;
  text(ctx, 'THE MAZE KEEPS YOU', cx, y + 74, 36, P.danger, 'center', 800);
  text(ctx, `${THEME.sentryName} took your last heart on Level ${world.levelIndex + 1}.`, cx, y + 120, 17, P.dim, 'center');
  text(ctx, `Time ${formatTime(totalTime(world))} · Steps ${world.steps} · ${THEME.gemName} ${world.gemsGot}/${world.gems.length}`, cx, y + 162, 18, P.ink, 'center', 700);
  text(ctx, 'Your map remembers the route. Freeze, blast or outrun them next time.', cx, y + 200, 15, P.dim, 'center');
  roundRect(ctx, cx - 170, y + 240, 340, 54, 14);
  ctx.fillStyle = P.accent;
  ctx.fill();
  text(ctx, '↻  TRY AGAIN (Enter)', cx, y + 267, 19, '#241432', 'center', 800);
}

function drawPauseScreen(ctx) {
  const { x, y } = overlayCard(ctx, 480, 300);
  const cx = x + 240;
  text(ctx, 'PAUSED', cx, y + 76, 40, P.accent, 'center', 800);
  text(ctx, 'P or Enter to resume · R to restart the level', cx, y + 130, 16, P.dim, 'center');
  let ly = y + 176;
  for (const line of HELP_LINES.slice(0, 4)) {
    text(ctx, line, cx, ly, 14.5, P.ink, 'center', 600);
    ly += 27;
  }
}
