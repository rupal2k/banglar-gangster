// Keyboard, mouse and touch into one small state object the game reads each frame.
export const input = {
  moveX: 0, // -1 left … 1 right (steer when driving)
  moveY: 0, // -1 back … 1 forward (throttle when driving)
  lookDX: 0, // accumulated look deltas in pixels, cleared by consumeLook()
  lookDY: 0,
  run: false,
  jump: false, // edge-triggered: cleared by consume()
  crouch: false,
  car: false,
  punch: false, // edge-triggered
  advance: false, // edge-triggered: next line of dialogue
  block: false, // held
};

const keys = new Set<string>();
let stickX = 0;
let stickY = 0;
let touchRun = false;
let touchBlock = false;
let mouseBlock = false;

export function consume(name: 'jump' | 'crouch' | 'car' | 'punch' | 'advance'): boolean {
  const v = input[name];
  input[name] = false;
  return v;
}

export function consumeLook(): [number, number] {
  const d: [number, number] = [input.lookDX, input.lookDY];
  input.lookDX = 0;
  input.lookDY = 0;
  return d;
}

/** Call once per frame before reading moveX/moveY/run. */
export function pollInput(): void {
  const kx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const ky = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
  input.moveX = Math.max(-1, Math.min(1, kx + stickX));
  input.moveY = Math.max(-1, Math.min(1, ky + stickY));
  input.block = keys.has('KeyQ') || touchBlock || mouseBlock;
  input.run = keys.has('ShiftLeft') || keys.has('ShiftRight') || touchRun || Math.hypot(stickX, stickY) > 0.95;
}

export function setupInput(canvas: HTMLCanvasElement): void {
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Space') input.jump = true;
    if (e.code === 'KeyC') input.crouch = true;
    if (e.code === 'KeyE') input.car = true;
    if (e.code === 'KeyF' || e.code === 'KeyJ') input.punch = true;
    if (e.code === 'Enter') input.advance = true;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); mouseBlock = false; touchBlock = false; });

  // Desktop: click to lock the pointer, then the mouse looks around
  canvas.addEventListener('click', () => {
    if (matchMedia('(pointer: fine)').matches && document.pointerLockElement !== canvas) void canvas.requestPointerLock();
  });
  // with the pointer locked: left button punches, right button blocks
  canvas.addEventListener('mousedown', (e) => {
    if (document.pointerLockElement !== canvas) return;
    if (e.button === 0) input.punch = true;
    if (e.button === 2) mouseBlock = true;
  });
  window.addEventListener('mouseup', (e) => { if (e.button === 2) mouseBlock = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement === canvas) {
      input.lookDX += e.movementX;
      input.lookDY += e.movementY;
    }
  });

  // Touch: left stick, right half drags the camera, buttons
  const stick = document.getElementById('stick')!;
  const knob = document.getElementById('knob')!;
  let stickId: number | null = null;
  const R = 52;
  const moveStick = (e: PointerEvent) => {
    const r = stick.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    stickX = dx / R;
    stickY = -dy / R;
  };
  stick.addEventListener('pointerdown', (e) => { stickId = e.pointerId; stick.setPointerCapture(e.pointerId); moveStick(e); });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) moveStick(e); });
  const endStick = (e: PointerEvent) => {
    if (e.pointerId !== stickId) return;
    stickId = null; stickX = 0; stickY = 0; knob.style.transform = '';
  };
  stick.addEventListener('pointerup', endStick);
  stick.addEventListener('pointercancel', endStick);

  const look = document.getElementById('look')!;
  const last = new Map<number, [number, number]>();
  look.addEventListener('pointerdown', (e) => { look.setPointerCapture(e.pointerId); last.set(e.pointerId, [e.clientX, e.clientY]); });
  look.addEventListener('pointermove', (e) => {
    const p = last.get(e.pointerId);
    if (!p) return;
    input.lookDX += (e.clientX - p[0]) * 1.6;
    input.lookDY += (e.clientY - p[1]) * 1.6;
    last.set(e.pointerId, [e.clientX, e.clientY]);
  });
  const endLook = (e: PointerEvent) => last.delete(e.pointerId);
  look.addEventListener('pointerup', endLook);
  look.addEventListener('pointercancel', endLook);

  const tap = (id: string, fn: () => void) => document.getElementById(id)!.addEventListener('pointerdown', (e) => { e.preventDefault(); fn(); });
  tap('bJump', () => { input.jump = true; });
  tap('bCar', () => { input.car = true; });
  tap('bCrouch', () => { input.crouch = true; });
  tap('bPunch', () => { input.punch = true; });
  const blockBtn = document.getElementById('bBlock')!;
  blockBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); touchBlock = true; blockBtn.setPointerCapture(e.pointerId); });
  for (const ev of ['pointerup', 'pointercancel'] as const) blockBtn.addEventListener(ev, () => { touchBlock = false; });
  document.getElementById('dialog')!.addEventListener('pointerdown', (e) => { e.preventDefault(); input.advance = true; });
  tap('bRun', () => { touchRun = !touchRun; document.getElementById('bRun')!.style.background = touchRun ? '#f5b53d' : ''; });
}
