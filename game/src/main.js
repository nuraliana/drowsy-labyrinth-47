// Boot and game loop: screens, tweened movement, click-to-walk, tool keys.
import { LEVELS } from './config.js';
import { findPath } from './maze.js';
import { createWorld, dropChalk, pulseCompass, stepHero, updateParticles, updateSentries, useSignature } from './world.js';
import { START_BUTTON, boardGeometry, drawScene } from './render.js';
import { attachInput } from './input.js';
import { Sfx } from './audio.js';
import { shotParams, stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sfx = new Sfx();
const BASE_SEED = 20261212;

const ui = { screen: 'start', selectedLevel: 0, paused: false, muted: false };
let world = createWorld(0, BASE_SEED);
let walkQueue = [];
let clock = 0;
let lastFrame = performance.now();
const staged = shotParams();
if (staged) {
  const scene = stageShot(staged.shot, staged.seed);
  world = scene.world;
  ui.screen = scene.screen;
  ui.selectedLevel = scene.selectedLevel;
  clock = scene.now;
}

function startLevel(levelIndex) {
  ui.selectedLevel = levelIndex;
  world = createWorld(levelIndex, BASE_SEED);
  walkQueue = [];
  ui.screen = 'play';
  ui.paused = false;
  sfx.play('start');
}

function heroBusy() {
  return world.hero.moving !== null;
}

function tryStep(dirIndex) {
  if (ui.screen !== 'play' || ui.paused || heroBusy() || world.won || world.lost) return false;
  const moved = stepHero(world, dirIndex, clock);
  drainEvents();
  if (world.won) ui.screen = 'won';
  if (world.lost) ui.screen = 'lost';
  return moved;
}

function drainEvents() {
  for (const event of world.events) sfx.play(event);
  world.events.length = 0;
}

const input = attachInput(canvas, {
  onDirection(dir) {
    sfx.wake();
    walkQueue = [];
    tryStep(dir);
  },
  onKey(code) {
    sfx.wake();
    if (code === 'KeyM') {
      ui.muted = sfx.toggleMute();
      return;
    }
    if (ui.screen === 'start') {
      if (code.startsWith('Digit')) {
        const n = Number(code.slice(5));
        if (n >= 1 && n <= LEVELS.length) {
          ui.selectedLevel = n - 1;
          world = createWorld(ui.selectedLevel, BASE_SEED);
        }
      }
      if (code === 'Enter' || code === 'Space') startLevel(ui.selectedLevel);
      return;
    }
    if (ui.screen === 'won') {
      if (code === 'Enter' || code === 'Space') {
        startLevel(world.levelIndex >= LEVELS.length - 1 ? 0 : world.levelIndex + 1);
      }
      if (code === 'KeyR') startLevel(world.levelIndex);
      return;
    }
    if (ui.screen === 'lost') {
      if (code === 'Enter' || code === 'Space' || code === 'KeyR') startLevel(world.levelIndex);
      return;
    }
    // Play screen.
    if (code === 'KeyP' || code === 'Escape') ui.paused = !ui.paused;
    else if (code === 'Enter' && ui.paused) ui.paused = false;
    else if (code === 'KeyR') startLevel(world.levelIndex);
    else if (!ui.paused && code === 'KeyQ') { dropChalk(world, clock); drainEvents(); }
    else if (!ui.paused && code === 'KeyE') { pulseCompass(world, clock); drainEvents(); }
    else if (!ui.paused && code === 'KeyF') { useSignature(world, clock); drainEvents(); }
  },
  onClick(x, y) {
    sfx.wake();
    if (ui.screen === 'start') {
      if (x >= START_BUTTON.x && x <= START_BUTTON.x + START_BUTTON.w &&
          y >= START_BUTTON.y && y <= START_BUTTON.y + START_BUTTON.h) {
        startLevel(ui.selectedLevel);
      }
      return;
    }
    if (ui.screen === 'won') {
      startLevel(world.levelIndex >= LEVELS.length - 1 ? 0 : world.levelIndex + 1);
      return;
    }
    if (ui.screen === 'lost') {
      startLevel(world.levelIndex);
      return;
    }
    if (ui.paused) return;
    // Click a corridor: walk the shortest open route there.
    const g = boardGeometry(world);
    const cx = Math.floor((x - g.x) / g.cell);
    const cy = Math.floor((y - g.y) / g.cell);
    if (cx < 0 || cy < 0 || cx >= world.maze.cols || cy >= world.maze.rows) return;
    const path = findPath(world.maze, world.hero.x, world.hero.y, cx, cy);
    if (path && path.length > 0) walkQueue = path;
  },
});

function advanceTween(mover, dt, secondsPerCell) {
  if (!mover.moving) return;
  mover.moving.t += dt / secondsPerCell;
  const t = Math.min(1, mover.moving.t);
  const ease = t * t * (3 - 2 * t);
  mover.px = mover.moving.fromX + (mover.moving.toX - mover.moving.fromX) * ease;
  mover.py = mover.moving.fromY + (mover.moving.toY - mover.moving.fromY) * ease;
  if (t >= 1) {
    mover.px = mover.moving.toX;
    mover.py = mover.moving.toY;
    mover.moving = null;
  }
}

function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - lastFrame) / 1000);
  lastFrame = nowMs;
  if (!staged) {
    clock += dt;
    if (ui.screen === 'play' && !ui.paused) {
      world.elapsed += dt;
      const stepSeconds = clock < world.slowUntil ? 0.24 : 0.115;
      advanceTween(world.hero, dt, stepSeconds);
      for (const sentry of world.sentries) advanceTween(sentry, dt, 0.3);
      updateSentries(world, dt, clock);
      drainEvents();
      if (world.lost) ui.screen = 'lost';
      if (!heroBusy()) {
        if (walkQueue.length > 0) {
          const next = walkQueue[0];
          const dx = next.x - world.hero.x;
          const dy = next.y - world.hero.y;
          const dir = dx === 1 ? 1 : dx === -1 ? 3 : dy === 1 ? 2 : 0;
          if (tryStep(dir)) walkQueue.shift();
          else walkQueue = [];
        } else {
          const held = input.heldDirection();
          if (held !== null) tryStep(held);
        }
      }
      updateParticles(world, dt);
    } else if (ui.screen === 'won') {
      updateParticles(world, dt);
    }
  }
  drawScene(ctx, world, ui, clock);
  requestAnimationFrame(frame);
}

drawScene(ctx, world, ui, clock);
requestAnimationFrame(frame);
