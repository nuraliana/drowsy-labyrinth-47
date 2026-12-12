// World state and rules: hero, wardens, keys, tools, timer and the cost of a wrong turn.
import { LEVELS, THEME } from './config.js';
import { mulberry32, seedForLevel, shuffleInPlace } from './random.js';
import { DIRS, cellIndex, deadEnds, distanceField, farthestCell, findPath, generateMaze, inside, openNeighbours, placementSpots } from './maze.js';

export function createWorld(levelIndex, baseSeed) {
  const spec = LEVELS[levelIndex];
  const rng = mulberry32(seedForLevel(baseSeed, levelIndex));
  const maze = generateMaze(spec.cols, spec.rows, rng, spec.braid);
  const start = { x: 0, y: spec.rows - 1 };
  const exitSpot = farthestCell(maze, start.x, start.y);
  const exit = { x: exitSpot.x, y: exitSpot.y };
  const reserved = new Set([
    cellIndex(spec.cols, start.x, start.y),
    cellIndex(spec.cols, exit.x, exit.y),
  ]);
  const take = (spots, count) => {
    const picked = [];
    for (const spot of spots) {
      if (picked.length >= count) break;
      const idx = cellIndex(spec.cols, spot.x, spot.y);
      if (reserved.has(idx)) continue;
      reserved.add(idx);
      picked.push({ x: spot.x, y: spot.y, taken: false });
    }
    return picked;
  };
  // Keys hide in dead ends worth detouring into; shards reward the same curiosity.
  const ends = shuffleInPlace(
    deadEnds(maze)
      .filter((c) => !(c.x === exit.x && c.y === exit.y) && !(c.x === start.x && c.y === start.y))
      .map((c) => ({ x: c.x, y: c.y })),
    rng,
  );
  const keys = take(ends, spec.keys);
  if (keys.length < spec.keys) keys.push(...take(placementSpots(maze, rng, reserved, 8), spec.keys - keys.length));
  const gems = take([...ends, ...placementSpots(maze, rng, reserved, 5)], spec.gems);
  const traps = take(placementSpots(maze, rng, reserved, 6), spec.traps).map((t) => ({ ...t, sprung: false }));
  const sentrySpots = take(placementSpots(maze, rng, reserved, Math.floor(spec.cols * 0.7)), spec.sentries);
  const solution = findPath(maze, start.x, start.y, exit.x, exit.y) || [];

  const world = {
    levelIndex, spec, maze, start, exit, keys, gems, traps,
    hero: { x: start.x, y: start.y, px: start.x, py: start.y, facing: 1, moving: null },
    sentries: sentrySpots.map((s, i) => ({ x: s.x, y: s.y, px: s.x, py: s.y, home: { ...s }, phase: i * 0.37, moving: null })),
    explored: new Set(), visited: new Set(), chalkMarks: new Set(),
    steps: 0, elapsed: 0, penalty: 0, hearts: 3,
    gemsGot: 0, keysGot: 0, keysNeeded: spec.keys,
    chalkLeft: spec.chalk, compassLeft: spec.compass, signatureLeft: spec.signature,
    hintPath: [], hintUntil: 0, frozenUntil: 0, revealUntil: 0, phaseReady: false,
    exitKnown: false, message: '', messageUntil: 0, events: [], particles: [],
    won: false, lost: false, parSteps: solution.length,
    sentryClock: 0, invulnerableUntil: 0, slowUntil: 0, brokenWalls: [],
    rng: mulberry32(seedForLevel(baseSeed, levelIndex) ^ 0x9e3779b9),
  };
  revealAround(world, start.x, start.y);
  world.visited.add(cellIndex(spec.cols, start.x, start.y));
  return world;
}

export function revealAround(world, x, y, radius = 2) {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (Math.abs(dx) + Math.abs(dy) > radius) continue;
      const nx = x + dx;
      const ny = y + dy;
      if (inside(world.maze.cols, world.maze.rows, nx, ny)) {
        world.explored.add(cellIndex(world.maze.cols, nx, ny));
      }
    }
  }
}

function say(world, text, now) {
  world.message = text;
  world.messageUntil = now + 2.6;
}

export function burst(world, x, y, colour, count = 14) {
  for (let i = 0; i < count; i++) {
    const angle = world.rng() * Math.PI * 2;
    const speed = 0.6 + world.rng() * 1.8;
    world.particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.7,
      life: 0.7 + world.rng() * 0.6, age: 0, colour, size: 2 + world.rng() * 3,
    });
  }
}

// One hero step. Returns true when the step happened (tween is handled by main).
export function stepHero(world, dirIndex, now) {
  const hero = world.hero;
  const dir = DIRS[dirIndex];
  hero.facing = dirIndex;
  const nx = hero.x + dir.dx;
  const ny = hero.y + dir.dy;
  if (!inside(world.maze.cols, world.maze.rows, nx, ny)) {
    world.events.push('bump');
    return false;
  }
  const cell = world.maze.cells[cellIndex(world.maze.cols, hero.x, hero.y)];
  if (cell.walls[dir.wall]) {
    if (world.phaseReady) {
      world.phaseReady = false;
      say(world, 'You slip through the wall!', now);
      world.events.push('phase');
    } else {
      world.events.push('bump');
      say(world, 'A wall. Dead ends are information — mark them with Q.', now);
      return false;
    }
  }
  if (nx === world.exit.x && ny === world.exit.y && world.keysGot < world.keysNeeded) {
    world.events.push('locked');
    say(world, `Sealed. ${world.keysNeeded - world.keysGot} more ${THEME.keyName} needed.`, now);
    return false;
  }
  hero.moving = { fromX: hero.x, fromY: hero.y, toX: nx, toY: ny, t: 0 };
  hero.x = nx;
  hero.y = ny;
  world.steps += 1;
  world.visited.add(cellIndex(world.maze.cols, nx, ny));
  revealAround(world, nx, ny);
  world.events.push('step');
  collectAt(world, now);
  return true;
}

function collectAt(world, now) {
  const hero = world.hero;
  for (const gem of world.gems) {
    if (!gem.taken && gem.x === hero.x && gem.y === hero.y) {
      gem.taken = true;
      world.gemsGot += 1;
      world.events.push('gem');
      burst(world, hero.x + 0.5, hero.y + 0.5, THEME.palette.gem, 12);
      say(world, `${THEME.gemName} ${world.gemsGot}/${world.gems.length} — detours pay.`, now);
    }
  }
  for (const key of world.keys) {
    if (!key.taken && key.x === hero.x && key.y === hero.y) {
      key.taken = true;
      world.keysGot += 1;
      world.exitKnown = true;
      world.events.push('key');
      burst(world, hero.x + 0.5, hero.y + 0.5, THEME.palette.key, 18);
      say(world, world.keysGot >= world.keysNeeded
        ? `The ${THEME.exitName} is unsealed — go!`
        : `Key ${world.keysGot}/${world.keysNeeded}. The gate is marked on your map.`, now);
    }
  }
  for (const trap of world.traps) {
    if (!trap.sprung && trap.x === hero.x && trap.y === hero.y) {
      trap.sprung = true;
      world.penalty += 5;
      world.slowUntil = now + 1.4;
      world.events.push('trap');
      burst(world, hero.x + 0.5, hero.y + 0.5, THEME.palette.trap, 16);
      say(world, `${THEME.trapName}! +5 seconds and heavy feet.`, now);
    }
  }
  if (hero.x === world.exit.x && hero.y === world.exit.y && world.keysGot >= world.keysNeeded) {
    world.won = true;
    world.events.push('win');
    burst(world, hero.x + 0.5, hero.y + 0.5, THEME.palette.exit, 42);
    burst(world, hero.x + 0.5, hero.y + 0.5, THEME.palette.accent, 30);
  }
  checkSentryTouch(world, now);
}

export function checkSentryTouch(world, now) {
  if (now < world.invulnerableUntil || world.won) return;
  for (const sentry of world.sentries) {
    if (sentry.x === world.hero.x && sentry.y === world.hero.y) {
      world.hearts -= 1;
      world.invulnerableUntil = now + 2;
      world.penalty += 3;
      world.events.push('hurt');
      burst(world, world.hero.x + 0.5, world.hero.y + 0.5, THEME.palette.danger, 20);
      sentry.x = sentry.home.x;
      sentry.y = sentry.home.y;
      sentry.px = sentry.x;
      sentry.py = sentry.y;
      sentry.moving = null;
      say(world, world.hearts > 0
        ? `Caught by ${THEME.sentryName}! A heart lost, +3 seconds.`
        : 'Caught for the last time…', now);
      if (world.hearts <= 0) world.lost = true;
      return;
    }
  }
}

// Wardens hunt by shortest route when close, patrol when far. Frozen wardens wait.
export function updateSentries(world, dt, now) {
  world.sentryClock += dt;
  if (world.sentryClock < 0.46) return;
  world.sentryClock = 0;
  if (now < world.frozenUntil || world.won || world.lost) return;
  const distToHero = distanceField(world.maze, world.hero.x, world.hero.y);
  for (const sentry of world.sentries) {
    const here = distToHero[cellIndex(world.maze.cols, sentry.x, sentry.y)];
    let next = null;
    if (here <= 7) {
      const path = findPath(world.maze, sentry.x, sentry.y, world.hero.x, world.hero.y);
      if (path && path.length > 0) next = path[0];
    }
    if (!next) {
      const options = openNeighbours(world.maze, sentry.x, sentry.y);
      if (options.length > 0) next = options[Math.floor(world.rng() * options.length)];
    }
    if (next) {
      sentry.moving = { fromX: sentry.x, fromY: sentry.y, toX: next.x, toY: next.y, t: 0 };
      sentry.x = next.x;
      sentry.y = next.y;
    }
  }
  checkSentryTouch(world, now);
}

export function dropChalk(world, now) {
  const idx = cellIndex(world.maze.cols, world.hero.x, world.hero.y);
  if (world.chalkMarks.has(idx)) {
    say(world, 'Already marked. That junction is charted.', now);
    return;
  }
  if (world.chalkLeft <= 0) {
    world.events.push('denied');
    say(world, `No ${THEME.chalkName.toLowerCase()} left — trust the map.`, now);
    return;
  }
  world.chalkLeft -= 1;
  world.chalkMarks.add(idx);
  world.events.push('chalk');
  say(world, 'Marked. Dead ends you have paid for stay paid for.', now);
}

export function pulseCompass(world, now) {
  if (world.compassLeft <= 0) {
    world.events.push('denied');
    say(world, 'The pulse is spent. Your map remembers, though.', now);
    return;
  }
  const target = world.keysGot < world.keysNeeded
    ? world.keys.find((k) => !k.taken) || world.exit
    : world.exit;
  const path = findPath(world.maze, world.hero.x, world.hero.y, target.x, target.y);
  if (!path || path.length === 0) return;
  world.compassLeft -= 1;
  world.hintPath = path.slice(0, 9);
  world.hintUntil = now + 4;
  world.exitKnown = true;
  for (const cell of world.hintPath) {
    world.explored.add(cellIndex(world.maze.cols, cell.x, cell.y));
  }
  world.events.push('compass');
  say(world, target === world.exit ? 'The pulse runs toward the way out.' : 'The pulse runs toward a key.', now);
}

// The signature tool: each variant of this game bends the maze a different way.
export function useSignature(world, now) {
  if (world.signatureLeft <= 0) {
    world.events.push('denied');
    say(world, `${THEME.signatureName} is spent for this level.`, now);
    return;
  }
  const kind = THEME.signatureKind;
  if (kind === 'break') {
    const dir = DIRS[world.hero.facing];
    const nx = world.hero.x + dir.dx;
    const ny = world.hero.y + dir.dy;
    if (!inside(world.maze.cols, world.maze.rows, nx, ny)) {
      say(world, 'Face an inner wall to blast it.', now);
      return;
    }
    const cell = world.maze.cells[cellIndex(world.maze.cols, world.hero.x, world.hero.y)];
    if (!cell.walls[dir.wall]) {
      say(world, 'No wall that way — face a wall first.', now);
      return;
    }
    cell.walls[dir.wall] = false;
    world.maze.cells[cellIndex(world.maze.cols, nx, ny)].walls[dir.opposite] = false;
    world.brokenWalls.push({ x: world.hero.x, y: world.hero.y, dir: dir.wall });
    world.signatureLeft -= 1;
    world.events.push('blast');
    burst(world, (world.hero.x + nx) / 2 + 0.5, (world.hero.y + ny) / 2 + 0.5, THEME.palette.wall, 26);
    say(world, 'Wall blasted open — a shortcut of your own making!', now);
  } else if (kind === 'freeze') {
    world.signatureLeft -= 1;
    world.frozenUntil = now + 6;
    world.events.push('freeze');
    for (const sentry of world.sentries) burst(world, sentry.x + 0.5, sentry.y + 0.5, THEME.palette.gem, 10);
    say(world, `${THEME.sentryName} are frozen for 6 seconds — run!`, now);
  } else if (kind === 'reveal') {
    world.signatureLeft -= 1;
    world.revealUntil = now + 6;
    world.exitKnown = true;
    for (const cell of world.maze.cells) world.explored.add(cellIndex(world.maze.cols, cell.x, cell.y));
    const path = findPath(world.maze, world.hero.x, world.hero.y, world.exit.x, world.exit.y);
    world.hintPath = path ? path.slice(0, 14) : [];
    world.hintUntil = now + 6;
    world.events.push('reveal');
    say(world, 'The whole floor is charted — for six seconds.', now);
  } else if (kind === 'phase') {
    world.signatureLeft -= 1;
    world.phaseReady = true;
    world.events.push('phaseReady');
    burst(world, world.hero.x + 0.5, world.hero.y + 0.5, THEME.palette.accent, 16);
    say(world, 'Ember-step ready: your next step passes through a wall.', now);
  }
}

export function totalTime(world) {
  return world.elapsed + world.penalty;
}

// Grade blends route efficiency, shard hunting and hearts kept.
export function gradeRun(world) {
  const efficiency = world.parSteps > 0 ? world.parSteps / Math.max(world.steps, 1) : 0;
  const shardRatio = world.gems.length ? world.gemsGot / world.gems.length : 1;
  const score = efficiency * 55 + shardRatio * 30 + (world.hearts / 3) * 15;
  const stars = score >= 72 ? 3 : score >= 48 ? 2 : 1;
  const letter = score >= 85 ? 'S' : score >= 72 ? 'A' : score >= 55 ? 'B' : score >= 40 ? 'C' : 'D';
  return { score: Math.round(score), stars, letter };
}

export function updateParticles(world, dt) {
  for (const p of world.particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 2.2 * dt;
  }
  world.particles = world.particles.filter((p) => p.age < p.life);
}
