// The keys. Nothing here knows what a kart is: it reports what the hands are asking for this step,
// plus the one-shot presses (start, item, restart) that a step should see once and only once.

export const ACT_START = 1;
export const ACT_ITEM = 2;
export const ACT_RESTART = 4;

const LEFT = ['ArrowLeft', 'KeyA'];
const RIGHT = ['ArrowRight', 'KeyD'];
const UP = ['ArrowUp', 'KeyW'];
const DOWN = ['ArrowDown', 'KeyS'];
const DRIFT = ['Space', 'ShiftLeft', 'ShiftRight'];
const ITEM = ['KeyX', 'KeyE', 'Enter'];
const START = ['Space', 'Enter'];
const RESTART = ['KeyR'];

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let driftWasHeld = false;

  const anyHeld = (codes) => codes.some((code) => held.has(code));

  function onKey(event, down) {
    if (event.repeat && down) return;
    const code = event.code;
    const known = [...LEFT, ...RIGHT, ...UP, ...DOWN, ...DRIFT, ...ITEM, ...START, ...RESTART].includes(code);
    if (!known) return;
    event.preventDefault();
    if (down) {
      held.add(code);
      if (START.includes(code)) actions |= ACT_START;
      if (ITEM.includes(code)) actions |= ACT_ITEM;
      if (RESTART.includes(code)) actions |= ACT_RESTART;
    } else {
      held.delete(code);
    }
  }

  window.addEventListener('keydown', (event) => onKey(event, true));
  window.addEventListener('keyup', (event) => onKey(event, false));
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', () => { actions |= ACT_START | ACT_ITEM; });

  return {
    /** What the driver is asking for on this fixed step. */
    sample() {
      const throttle = anyHeld(UP) ? 1 : anyHeld(DOWN) ? -1 : 0;
      const steer = anyHeld(LEFT) && !anyHeld(RIGHT) ? -1 : anyHeld(RIGHT) && !anyHeld(LEFT) ? 1 : 0;
      const drift = anyHeld(DRIFT);
      const driftReleased = driftWasHeld && !drift;
      driftWasHeld = drift;
      return { throttle, steer, drift, driftReleased, item: false };
    },
    /** One-shot presses since the last call. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    clear() {
      held.clear();
      actions = 0;
      driftWasHeld = false;
    },
  };
}
