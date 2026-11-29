// Keyboard and mouse input, split into two independent control sets.
// P1: A/D move, W jump, S block, F jab, G kick, H bolt, T uppercut.
// P2: arrows move/jump/block, comma jab, period kick, slash bolt, M uppercut
//     (numpad 1/2/3/0 mirror the same four attacks).

export const P1_KEYS = {
  left: ['KeyA'],
  right: ['KeyD'],
  jump: ['KeyW'],
  block: ['KeyS'],
  jab: ['KeyF'],
  kick: ['KeyG'],
  bolt: ['KeyH'],
  uppercut: ['KeyT'],
};

export const P2_KEYS = {
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  jump: ['ArrowUp'],
  block: ['ArrowDown'],
  jab: ['Comma', 'Numpad1'],
  kick: ['Period', 'Numpad2'],
  bolt: ['Slash', 'Numpad3'],
  uppercut: ['KeyM', 'Numpad0'],
};

// Keys the page must never let scroll or otherwise steal from the game.
const CAPTURED = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space',
  'Slash', 'Comma', 'Period', 'KeyM',
]);

export function createInput() {
  const down = new Set();
  const pressed = new Set(); // edge-triggered: cleared once per frame
  const mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };

  function onKeyDown(event) {
    if (CAPTURED.has(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    down.add(event.code);
  }

  function onKeyUp(event) {
    down.delete(event.code);
  }

  function onMouseMove(event) {
    const rect = event.target.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) * (1280 / rect.width);
    mouse.y = (event.clientY - rect.top) * (720 / rect.height);
  }

  function onMouseDown(event) {
    onMouseMove(event);
    mouse.clicked = true;
    mouse.clickX = mouse.x;
    mouse.clickY = mouse.y;
  }

  function attach(canvas) {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('mousedown', onMouseDown);
  }

  function held(bindings, action) {
    return bindings[action].some((code) => down.has(code));
  }

  function tapped(bindings, action) {
    return bindings[action].some((code) => pressed.has(code));
  }

  function anyTapped(codes) {
    return codes.some((code) => pressed.has(code));
  }

  function endFrame() {
    pressed.clear();
    mouse.clicked = false;
  }

  return { down, pressed, mouse, attach, held, tapped, anyTapped, endFrame };
}

// Read one player's intent from the shared input state.
export function readPlayer(input, bindings) {
  return {
    left: input.held(bindings, 'left'),
    right: input.held(bindings, 'right'),
    jump: input.tapped(bindings, 'jump'),
    block: input.held(bindings, 'block'),
    jab: input.tapped(bindings, 'jab'),
    kick: input.tapped(bindings, 'kick'),
    bolt: input.tapped(bindings, 'bolt'),
    uppercut: input.tapped(bindings, 'uppercut'),
  };
}
