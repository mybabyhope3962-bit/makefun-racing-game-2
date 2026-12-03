// Keyboard and mouse state. The keyboard is level-based (which keys are down
// right now) plus a small set of edge-triggered presses the screens consume;
// the mouse tracks position and clicks so the title and results screens can
// offer real buttons.

const held = new Set();
const pressed = new Set();
const mouse = { x: 0, y: 0, clicked: false };

export function bindInput(canvas) {
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
    if (!event.repeat) pressed.add(event.key.toLowerCase());
    held.add(event.key.toLowerCase());
  });
  window.addEventListener('keyup', (event) => held.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('mousedown', () => { mouse.clicked = true; });
}

/** The player's driving controls from the keys currently down. */
export function playerControls() {
  const left = held.has('arrowleft') || held.has('a');
  const right = held.has('arrowright') || held.has('d');
  return {
    steer: (left ? -1 : 0) + (right ? 1 : 0),
    throttle: held.has('arrowup') || held.has('w') ? 1 : 0,
    brake: held.has('arrowdown') || held.has('s') ? 1 : 0,
    drift: held.has(' '),
  };
}

/** True once for each fresh press of a key (consumed by reading). */
export function wasPressed(key) {
  if (!pressed.has(key)) return false;
  pressed.delete(key);
  return true;
}

/** Mouse state; `clicked` is consumed by reading it here. */
export function mouseState() {
  const state = { x: mouse.x, y: mouse.y, clicked: mouse.clicked };
  mouse.clicked = false;
  return state;
}
