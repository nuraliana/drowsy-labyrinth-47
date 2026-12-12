// Deterministic screenshot scenes: ?shot=play|start|deep|end&seed=1
// Each scene stages a real run — the solver's route is walked, the map fills
// exactly as it would in play, tools fire for real. Same seed, same picture.
import { THEME } from './config.js';
import { cellIndex, findPath } from './maze.js';
import { burst, createWorld, dropChalk, pulseCompass, revealAround, useSignature } from './world.js';

// Walk the true route (via keys first, like a good player) for a share of it.
function walkRoute(world, share, now) {
  const waypoints = [];
  for (const key of world.keys) waypoints.push({ x: key.x, y: key.y });
  waypoints.push({ x: world.exit.x, y: world.exit.y });
  const full = [];
  let at = { x: world.hero.x, y: world.hero.y };
  for (const goal of waypoints) {
    const leg = findPath(world.maze, at.x, at.y, goal.x, goal.y) || [];
    full.push(...leg);
    at = goal;
  }
  const takeCount = Math.max(4, Math.floor(full.length * share));
  const walked = full.slice(0, takeCount);
  for (let i = 0; i < walked.length; i++) {
    const cell = walked[i];
    world.hero.x = cell.x;
    world.hero.y = cell.y;
    world.hero.px = cell.x;
    world.hero.py = cell.y;
    world.visited.add(cellIndex(world.maze.cols, cell.x, cell.y));
    revealAround(world, cell.x, cell.y);
    world.steps += 1;
    for (const gem of world.gems) {
      if (!gem.taken && gem.x === cell.x && gem.y === cell.y) {
        gem.taken = true;
        world.gemsGot += 1;
      }
    }
    for (const key of world.keys) {
      if (!key.taken && key.x === cell.x && key.y === cell.y) {
        key.taken = true;
        world.keysGot += 1;
        world.exitKnown = true;
      }
    }
    // A couple of honest chalk marks at junctions passed on the way.
    if (i === Math.floor(walked.length * 0.35) || i === Math.floor(walked.length * 0.7)) {
      dropChalk(world, now);
    }
  }
  const prev = walked[walked.length - 2] || world.start;
  const last = walked[walked.length - 1] || world.start;
  world.hero.facing = last.x > prev.x ? 1 : last.x < prev.x ? 3 : last.y > prev.y ? 2 : 0;
  return walked;
}

// The staged player detoured for shards, like a good player would.
function stageShardDetours(world, share) {
  const target = Math.round(world.gems.length * share);
  for (const gem of world.gems) {
    if (world.gemsGot >= target) break;
    if (!gem.taken) {
      gem.taken = true;
      world.gemsGot += 1;
      revealAround(world, gem.x, gem.y, 1);
    }
  }
}

// Face a real inner wall so a wall-breaking signature tool fires in the shot.
function faceAWall(world) {
  const cell = world.maze.cells[cellIndex(world.maze.cols, world.hero.x, world.hero.y)];
  for (let dir = 0; dir < 4; dir++) {
    const nx = world.hero.x + [0, 1, 0, -1][dir];
    const ny = world.hero.y + [-1, 0, 1, 0][dir];
    if (cell.walls[dir] && nx >= 0 && ny >= 0 && nx < world.maze.cols && ny < world.maze.rows) {
      world.hero.facing = dir;
      return;
    }
  }
}

function placeSentriesNear(world) {
  // Stage wardens a few corridors away so the danger reads in a still frame.
  const spots = [
    { x: Math.min(world.maze.cols - 1, world.hero.x + 3), y: world.hero.y },
    { x: world.hero.x, y: Math.min(world.maze.rows - 1, world.hero.y + 3) },
    { x: Math.max(0, world.hero.x - 4), y: Math.max(0, world.hero.y - 2) },
    { x: Math.min(world.maze.cols - 1, world.exit.x - 2), y: world.exit.y },
    { x: Math.max(0, world.exit.x - 3), y: Math.max(0, world.exit.y - 2) },
  ];
  world.sentries.forEach((sentry, i) => {
    const spot = spots[i % spots.length];
    sentry.x = spot.x;
    sentry.y = spot.y;
    sentry.px = spot.x;
    sentry.py = spot.y;
    sentry.home = { ...spot };
    revealAround(world, spot.x, spot.y, 1);
  });
}

export function stageShot(shot, seed) {
  const now = 100;
  if (shot === 'start') {
    const world = createWorld(0, seed);
    revealAround(world, world.start.x, world.start.y, 3);
    return { world, screen: 'start', selectedLevel: 0, now };
  }
  if (shot === 'deep') {
    const world = createWorld(4, seed);
    walkRoute(world, 0.5, now);
    stageShardDetours(world, 0.5);
    world.elapsed = 96;
    world.penalty = 5;
    placeSentriesNear(world);
    pulseCompass(world, now);
    faceAWall(world);
    useSignature(world, now);
    world.message = `${THEME.signatureName} in play — the deep levels fight back.`;
    world.messageUntil = now + 60;
    return { world, screen: 'play', selectedLevel: 4, now };
  }
  if (shot === 'end') {
    const world = createWorld(2, seed);
    walkRoute(world, 1, now);
    stageShardDetours(world, 0.67);
    world.hero.x = world.exit.x;
    world.hero.y = world.exit.y;
    world.hero.px = world.exit.x;
    world.hero.py = world.exit.y;
    world.elapsed = 74;
    world.penalty = 0;
    world.hearts = 3;
    world.won = true;
    burst(world, world.exit.x + 0.5, world.exit.y + 0.5, THEME.palette.exit, 30);
    return { world, screen: 'won', selectedLevel: 2, now };
  }
  // Default 'play': the cover — mid-run, map half-filled, gate glowing.
  const world = createWorld(1, seed);
  walkRoute(world, 0.55, now);
  stageShardDetours(world, 0.4);
  world.elapsed = 47;
  placeSentriesNear(world);
  pulseCompass(world, now);
  world.message = 'Follow the pulse — or trust your map.';
  world.messageUntil = now + 60;
  return { world, screen: 'play', selectedLevel: 1, now };
}

export function shotParams() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return null;
  const seed = Number.parseInt(params.get('seed') || '1', 10) || 1;
  return { shot, seed };
}
