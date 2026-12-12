// Keyboard and mouse: held directions for smooth runs, clicks for walk-to routes.
const KEY_DIRS = {
  ArrowUp: 0, KeyW: 0,
  ArrowRight: 1, KeyD: 1,
  ArrowDown: 2, KeyS: 2,
  ArrowLeft: 3, KeyA: 3,
};

export function attachInput(canvas, handlers) {
  const held = [];
  window.addEventListener('keydown', (event) => {
    if (event.code in KEY_DIRS) {
      event.preventDefault();
      const dir = KEY_DIRS[event.code];
      if (!held.includes(dir)) held.push(dir);
      handlers.onDirection(dir);
      return;
    }
    if (event.repeat) return;
    handlers.onKey(event.code);
  });
  window.addEventListener('keyup', (event) => {
    if (event.code in KEY_DIRS) {
      const dir = KEY_DIRS[event.code];
      const at = held.indexOf(dir);
      if (at >= 0) held.splice(at, 1);
    }
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    handlers.onClick(x, y);
  });
  return {
    heldDirection() {
      return held.length ? held[held.length - 1] : null;
    },
  };
}
