import { sfx } from './sfx';

export function bindTouchControls(canPlay: () => boolean, attack: () => void, pause: () => void) {
  const panel = document.getElementById('touch-controls')!;
  const pad = document.getElementById('move-pad')!;
  const surface = document.getElementById('app')!;
  const radius = 32;
  const deadZone = 5;
  let originX = 0;
  let originY = 0;
  const block = document.getElementById('touch-block')!;
  const sound = document.getElementById('touch-sound')!;
  const events = new AbortController();
  const options = { signal: events.signal };
  const state = { x: 0, y: 0, blocking: false };
  let stickId: number | null = null;
  let blockId: number | null = null;

  function resetStick() {
    stickId = null;
    pad.hidden = true;
    state.x = state.y = 0;
    pad.style.removeProperty('--pad-x');
    pad.style.removeProperty('--pad-y');
  }
  function resetBlock() {
    blockId = null;
    state.blocking = false;
    block.classList.remove('held');
  }
  function reset() {
    resetStick();
    resetBlock();
  }
  function move(e: PointerEvent) {
    if (e.pointerId !== stickId) return;
    const dx = e.clientX - originX;
    const dy = e.clientY - originY;
    const distance = Math.hypot(dx, dy);
    const nx = dx / (distance || 1);
    const ny = dy / (distance || 1);
    const travel = Math.min(distance, radius);
    originX = e.clientX - nx * travel;
    originY = e.clientY - ny * travel;
    state.x = distance > deadZone ? nx : 0;
    state.y = distance > deadZone ? ny : 0;
    pad.style.left = `${originX}px`;
    pad.style.top = `${originY}px`;
    pad.style.setProperty('--pad-x', `${nx * travel}px`);
    pad.style.setProperty('--pad-y', `${ny * travel}px`);
  }
  surface.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || !canPlay() || stickId !== null) return;
    if (e.target instanceof Element && e.target.closest('button')) return;
    stickId = e.pointerId;
    originX = e.clientX;
    originY = e.clientY;
    pad.hidden = false;
    surface.setPointerCapture(e.pointerId);
    move(e);
  }, options);
  surface.addEventListener('pointermove', move, options);
  block.addEventListener('pointerdown', e => {
    if (!canPlay() || blockId !== null) return;
    blockId = e.pointerId;
    block.setPointerCapture(e.pointerId);
    state.blocking = true;
    block.classList.add('held');
  }, options);
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    surface.addEventListener(end, e => { if (e.pointerId === stickId) resetStick(); }, options);
    block.addEventListener(end, e => { if (e.pointerId === blockId) resetBlock(); }, options);
  }
  const attackButton = document.getElementById('touch-attack')!;
  attackButton.addEventListener('pointerdown', () => {
    if (canPlay()) attack();
  }, options);
  attackButton.addEventListener('click', e => {
    if (e.detail === 0 && canPlay()) attack();
  }, options);
  document.getElementById('touch-pause')!.addEventListener('click', pause, options);
  sound.addEventListener('click', () => sfx.toggleMute(), options);
  function refreshSound() {
    sound.textContent = sfx.muted ? 'Звук: выкл' : 'Звук: вкл';
    sound.setAttribute('aria-label', sfx.muted ? 'Включить звук' : 'Выключить звук');
  }
  sfx.addEventListener('change', refreshSound, options);
  window.addEventListener('blur', reset, options);
  window.addEventListener('resize', reset, options);
  refreshSound();
  panel.hidden = false;
  return { state, reset, destroy() { reset(); events.abort(); panel.hidden = true; } };
}
