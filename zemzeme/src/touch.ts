/** کنترل لمسی مستقل (وقتی میزبان گیم‌پد لمسی ندارد) */
export const touchMove = { x: 0, y: 0 };

export function setupTouch(onLook: (dx: number, dy: number) => void): (playing: boolean) => void {
  const host = (globalThis as { pillowfort?: { gamepad?: unknown } }).pillowfort?.gamepad;
  const root = document.getElementById('touch')!;
  if (host || !('ontouchstart' in window || navigator.maxTouchPoints > 0)) return () => {};

  const stick = document.getElementById('stick')!;
  const knob = document.getElementById('knob')!;
  const look = document.getElementById('lookpad')!;
  let stickId = -1;
  let lookId = -1;
  let lx = 0;
  let ly = 0;
  const release = (): void => {
    stickId = lookId = -1;
    touchMove.x = touchMove.y = 0;
    knob.style.transform = '';
  };
  const moveStick = (e: PointerEvent): void => {
    const r = stick.getBoundingClientRect();
    const max = r.width / 2;
    let x = e.clientX - r.left - max;
    let y = e.clientY - r.top - max;
    const k = Math.min(1, max / Math.max(1, Math.hypot(x, y)));
    x *= k;
    y *= k;
    touchMove.x = x / max;
    touchMove.y = -y / max;
    knob.style.transform = `translate(${x}px, ${y}px)`;
  };
  stick.addEventListener('pointerdown', (e) => { stickId = e.pointerId; stick.setPointerCapture(e.pointerId); moveStick(e); });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) moveStick(e); });
  look.addEventListener('pointerdown', (e) => { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; look.setPointerCapture(e.pointerId); });
  look.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookId) return;
    onLook(e.clientX - lx, e.clientY - ly);
    lx = e.clientX;
    ly = e.clientY;
  });
  for (const ev of ['pointerup', 'pointercancel']) {
    stick.addEventListener(ev, (e) => { if ((e as PointerEvent).pointerId === stickId) { stickId = -1; touchMove.x = touchMove.y = 0; knob.style.transform = ''; } });
    look.addEventListener(ev, (e) => { if ((e as PointerEvent).pointerId === lookId) lookId = -1; });
  }
  root.querySelectorAll<HTMLButtonElement>('button[data-key]').forEach((btn) => {
    const code = btn.dataset.key!;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      window.dispatchEvent(new KeyboardEvent('keydown', { code }));
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) {
      btn.addEventListener(ev, () => window.dispatchEvent(new KeyboardEvent('keyup', { code })));
    }
  });
  let shown = false;
  return (playing: boolean) => {
    if (playing === shown) return;
    shown = playing;
    root.classList.toggle('active', playing);
    if (!playing) release();
  };
}
