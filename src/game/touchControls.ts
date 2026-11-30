import { sfx } from './sfx';

export function bindTouchControls(canPlay: () => boolean, attack: () => void, pause: () => void) {
  const panel = document.getElementById('touch-controls')!;
  const pad = document.getElementById('move-pad')!;
  const block = document.getElementById('touch-block')!;
  const sound = document.getElementById('touch-sound')!;
  const events = new AbortController();
  const options = { signal: events.signal };
  const state = { x: 0, y: 0, blocking: false };
  let stickId: number | null = null;
  let blockId: number | null = null;

  function resetStick() {
    stickId = null;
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
    const bounds = pad.getBoundingClientRect();
    const dx = e.clientX - bounds.left - bounds.width / 2;
    const dy = e.clientY - bounds.top - bounds.height / 2;
    const distance = Math.hypot(dx, dy);
    const travel = Math.min(distance, bounds.width * 0.28);
    const nx = dx / (distance || 1);
    const ny = dy / (distance || 1);
    state.x = distance > bounds.width * 0.08 ? nx : 0;
    state.y = distance > bounds.width * 0.08 ? ny : 0;
    pad.style.setProperty('--pad-x', `${nx * travel}px`);
    pad.style.setProperty('--pad-y', `${ny * travel}px`);
  }
  pad.addEventListener('pointerdown', e => {
    if (!canPlay() || stickId !== null) return;
    stickId = e.pointerId;
    pad.setPointerCapture(e.pointerId);
    move(e);
  }, options);
  pad.addEventListener('pointermove', move, options);
  block.addEventListener('pointerdown', e => {
    if (!canPlay() || blockId !== null) return;
    blockId = e.pointerId;
    block.setPointerCapture(e.pointerId);
    state.blocking = true;
    block.classList.add('held');
  }, options);
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    pad.addEventListener(end, e => { if (e.pointerId === stickId) resetStick(); }, options);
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
  refreshSound();
  panel.hidden = false;
  return { state, reset, destroy() { reset(); events.abort(); panel.hidden = true; } };
}
