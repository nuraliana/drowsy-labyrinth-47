// Maze generation and route-finding. Cells store four walls: [north, east, south, west].
import { shuffleInPlace } from './random.js';

export const DIRS = [
  { name: 'north', dx: 0, dy: -1, wall: 0, opposite: 2 },
  { name: 'east', dx: 1, dy: 0, wall: 1, opposite: 3 },
  { name: 'south', dx: 0, dy: 1, wall: 2, opposite: 0 },
  { name: 'west', dx: -1, dy: 0, wall: 3, opposite: 1 },
];

export function cellIndex(cols, x, y) {
  return y * cols + x;
}

export function inside(cols, rows, x, y) {
  return x >= 0 && y >= 0 && x < cols && y < rows;
}

// Recursive-backtracker carve, then braid a few loops so wrong turns can recover.
export function generateMaze(cols, rows, rng, braidRatio = 0.06) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: [true, true, true, true] });
    }
  }
  const visited = new Set([0]);
  const stack = [cells[0]];
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = current.x + dir.dx;
      const ny = current.y + dir.dy;
      if (inside(cols, rows, nx, ny) && !visited.has(cellIndex(cols, nx, ny))) {
        options.push({ dir, cell: cells[cellIndex(cols, nx, ny)] });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const chosen = options[Math.floor(rng() * options.length)];
    current.walls[chosen.dir.wall] = false;
    chosen.cell.walls[chosen.dir.opposite] = false;
    visited.add(cellIndex(cols, chosen.cell.x, chosen.cell.y));
    stack.push(chosen.cell);
  }
  const braidCount = Math.floor(cols * rows * braidRatio);
  for (let i = 0; i < braidCount; i++) {
    const cell = cells[Math.floor(rng() * cells.length)];
    const dir = DIRS[Math.floor(rng() * 4)];
    const nx = cell.x + dir.dx;
    const ny = cell.y + dir.dy;
    if (!inside(cols, rows, nx, ny)) continue;
    cell.walls[dir.wall] = false;
    cells[cellIndex(cols, nx, ny)].walls[dir.opposite] = false;
  }
  return { cols, rows, cells };
}

export function openNeighbours(maze, x, y) {
  const cell = maze.cells[cellIndex(maze.cols, x, y)];
  const out = [];
  for (const dir of DIRS) {
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!cell.walls[dir.wall] && inside(maze.cols, maze.rows, nx, ny)) {
      out.push({ x: nx, y: ny, dir });
    }
  }
  return out;
}

// Breadth-first distances from one cell; Infinity where unreachable.
export function distanceField(maze, startX, startY) {
  const dist = new Array(maze.cols * maze.rows).fill(Infinity);
  const queue = [{ x: startX, y: startY }];
  dist[cellIndex(maze.cols, startX, startY)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    const here = dist[cellIndex(maze.cols, at.x, at.y)];
    for (const next of openNeighbours(maze, at.x, at.y)) {
      const idx = cellIndex(maze.cols, next.x, next.y);
      if (dist[idx] === Infinity) {
        dist[idx] = here + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

// Shortest open route as a list of cells, start excluded, goal included. Null if none.
export function findPath(maze, fromX, fromY, toX, toY) {
  if (fromX === toX && fromY === toY) return [];
  const parent = new Map();
  const seen = new Set([cellIndex(maze.cols, fromX, fromY)]);
  const queue = [{ x: fromX, y: fromY }];
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    for (const next of openNeighbours(maze, at.x, at.y)) {
      const idx = cellIndex(maze.cols, next.x, next.y);
      if (seen.has(idx)) continue;
      seen.add(idx);
      parent.set(idx, at);
      if (next.x === toX && next.y === toY) {
        const path = [];
        let cursor = { x: toX, y: toY };
        while (!(cursor.x === fromX && cursor.y === fromY)) {
          path.unshift(cursor);
          cursor = parent.get(cellIndex(maze.cols, cursor.x, cursor.y));
        }
        return path;
      }
      queue.push(next);
    }
  }
  return null;
}

export function deadEnds(maze) {
  return maze.cells.filter((cell) => cell.walls.filter(Boolean).length === 3);
}

// Spread placement candidates: shuffled, far from the start, never on reserved cells.
export function placementSpots(maze, rng, reserved, minDistance) {
  const dist = distanceField(maze, 0, maze.rows - 1);
  const spots = maze.cells
    .filter((cell) => !reserved.has(cellIndex(maze.cols, cell.x, cell.y)))
    .filter((cell) => dist[cellIndex(maze.cols, cell.x, cell.y)] >= minDistance)
    .map((cell) => ({ x: cell.x, y: cell.y }));
  return shuffleInPlace(spots, rng);
}

export function farthestCell(maze, fromX, fromY) {
  const dist = distanceField(maze, fromX, fromY);
  let best = { x: fromX, y: fromY };
  let bestDist = -1;
  for (const cell of maze.cells) {
    const d = dist[cellIndex(maze.cols, cell.x, cell.y)];
    if (d !== Infinity && d > bestDist) {
      bestDist = d;
      best = { x: cell.x, y: cell.y };
    }
  }
  return { ...best, distance: bestDist };
}
