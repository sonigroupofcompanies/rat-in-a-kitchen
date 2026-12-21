// Keyboard state with edge detection ("pressed this frame").
// WASD walks (camera-relative); the mouse / touchpad turns the camera. Arrow ←/→ also turn it.
const P1 = { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], act: ['KeyE', 'Space'], dig: ['KeyQ'], gnaw: ['KeyG'], sprint: ['ShiftLeft'], climb: ['KeyC'], turnL: [], turnR: [] };
const P1_SOLO_EXTRA = { up: ['ArrowUp'], down: ['ArrowDown'], left: [], right: [], act: ['Enter'], dig: ['Period'], gnaw: ['Semicolon'], sprint: ['ShiftRight'], climb: [], turnL: ['ArrowLeft'], turnR: ['ArrowRight'] };
// Player 2 has no mouse: ↑/↓ walk, ←/→ turn.
const P2 = { up: ['ArrowUp'], down: ['ArrowDown'], left: [], right: [], act: ['Enter', 'Slash'], dig: ['ShiftRight', 'Period'], gnaw: ['Semicolon'], sprint: ['ControlRight', 'Quote'], climb: ['Comma'], turnL: ['ArrowLeft'], turnR: ['ArrowRight'] };
const CAPTURE = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Slash', 'F1', 'Quote']);

export function createInput(mode) {
  const down = new Set();
  const pressed = new Set();
  const p1 = mode === 'coop' ? P1 : Object.fromEntries(Object.entries(P1).map(([k, v]) => [k, [...v, ...P1_SOLO_EXTRA[k]]]));
  const p2 = P2;

  const onDown = (e) => {
    if (CAPTURE.has(e.code)) e.preventDefault();
    if (!down.has(e.code)) pressed.add(e.code);
    down.add(e.code);
  };
  const onUp = (e) => down.delete(e.code);
  const onBlur = () => down.clear();
  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  window.addEventListener('blur', onBlur);

  const any = (keys, set) => keys.some((k) => set.has(k));
  const player = (m) => {
    const x = (any(m.right, down) ? 1 : 0) - (any(m.left, down) ? 1 : 0);
    const y = (any(m.down, down) ? 1 : 0) - (any(m.up, down) ? 1 : 0);
    const turn = (any(m.turnR, down) ? 1 : 0) - (any(m.turnL, down) ? 1 : 0);
    const navNext = any(m.right, pressed) || any(m.down, pressed) || any(m.turnR, pressed);
    const navPrev = any(m.left, pressed) || any(m.up, pressed) || any(m.turnL, pressed);
    return {
      mx: x, my: y, turn,
      act: any(m.act, down), actP: any(m.act, pressed),
      dig: any(m.dig, down), digP: any(m.dig, pressed),
      gnaw: any(m.gnaw, down), gnawP: any(m.gnaw, pressed),
      sprint: any(m.sprint, down),
      climbP: any(m.climb, pressed),
      nav: navNext ? 1 : navPrev ? -1 : 0,
      anyDirP: navNext || navPrev,
    };
  };

  return {
    read() {
      const out = {
        p1: player(p1),
        p2: mode === 'coop' ? player(p2) : null,
        tabP: pressed.has('Tab'),
        cmd: pressed.has('Digit1') ? 'steal' : pressed.has('Digit2') ? 'follow' : pressed.has('Digit3') ? 'hide' : pressed.has('Digit4') ? 'distract' : null,
        pauseP: pressed.has('Escape') || pressed.has('KeyP'),
        viewP: pressed.has('KeyV'),
        helpP: pressed.has('KeyH') || pressed.has('F1'),
        fullP: pressed.has('KeyF'),
      };
      pressed.clear();
      return out;
    },
    clear() { down.clear(); pressed.clear(); },
    dispose() {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}
