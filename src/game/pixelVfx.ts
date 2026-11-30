import Phaser from 'phaser';
import { PIXEL_FONT } from './pixelUi';

/** Короткие квадратные пиксельные искры разлёта. */
export function spawnPixelSparks(
  scene: Phaser.Scene,
  x: number,
  y: number,
  color: number,
  count = 5,
  spread = 28,
  duration = 220,
  size = 4,
): void {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
    const dist = spread * (0.55 + Math.random() * 0.65);
    const px = scene.add.rectangle(x, y, size, size, color).setDepth(17);
    scene.tweens.add({
      targets: px,
      x: x + Math.cos(angle) * dist,
      y: y + Math.sin(angle) * dist,
      alpha: 0,
      scale: 0.4,
      duration,
      onComplete: () => px.destroy(),
    });
  }
}

/** Расширяющееся пиксельное кольцо ударной волны (без сглаженных векторных дуг). */
export function spawnPixelRing(
  scene: Phaser.Scene,
  x: number,
  y: number,
  radius: number,
  color: number,
  duration = 220,
): void {
  const ring = scene.add.graphics({ x, y }).setDepth(14);
  const baseR = Math.max(8, radius * 0.35);
  const steps = 20;
  ring.fillStyle(color, 0.95);
  for (let i = 0; i < steps; i++) {
    const a = (i * Math.PI * 2) / steps;
    const px = Math.round(Math.cos(a) * baseR);
    const py = Math.round(Math.sin(a) * baseR);
    ring.fillRect(px - 2, py - 2, 4, 4);
  }
  scene.tweens.add({
    targets: ring,
    scale: 2.8,
    alpha: 0,
    duration,
    ease: 'Cubic.easeOut',
    onComplete: () => ring.destroy(),
  });
}

/** Пиксельная руническая Аура Света из дискретных пиксель-рунических точек. */
export function drawRuneAura(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  radius: number,
  angle: number,
  flashAlpha: number,
): void {
  gfx.clear();
  const baseAlpha = 0.42 + flashAlpha * 0.5;
  const dots = Math.max(24, Math.round(radius * 0.32));
  for (let i = 0; i < dots; i++) {
    const a = angle * 0.35 + (i * Math.PI * 2) / dots;
    const px = Math.round(x + Math.cos(a) * radius);
    const py = Math.round(y + Math.sin(a) * radius);
    gfx.fillStyle(i % 2 === 0 ? 0x5ca9c9 : 0x3a8fb7, baseAlpha * 0.75);
    gfx.fillRect(px - 1, py - 1, 3, 3);
  }

  const runes = 8;
  for (let i = 0; i < runes; i++) {
    const a = angle + (i * Math.PI * 2) / runes;
    const rx = Math.round(x + Math.cos(a) * (radius - 4));
    const ry = Math.round(y + Math.sin(a) * (radius - 4));
    gfx.fillStyle(i % 2 === 0 ? 0xa5f3fc : 0xd4a64a, 0.8 + flashAlpha * 0.2);
    gfx.fillRect(rx - 2, ry - 2, 5, 5);
  }
}

/** Активный пиксельный рунический щит-ореол при удержании Блока / окне Парирования. */
export function drawBlockShield(
  gfx: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  timeMs: number,
  isParryWindow = false,
): void {
  gfx.clear();
  const pulse = 30 + Math.sin(timeMs * 0.015) * 2;
  const borderCol = isParryWindow ? 0xf0cc7a : 0x5ca9c9;
  const fillCol = isParryWindow ? 0xd4a64a : 0x3a8fb7;
  gfx.lineStyle(isParryWindow ? 3 : 2, borderCol, 0.95);
  gfx.strokeRect(Math.round(x - pulse), Math.round(y - pulse), pulse * 2, pulse * 2);
  gfx.fillStyle(fillCol, isParryWindow ? 0.22 : 0.14);
  gfx.fillRect(Math.round(x - pulse), Math.round(y - pulse), pulse * 2, pulse * 2);

  gfx.fillStyle(isParryWindow ? 0xfef08a : 0xd4a64a, 1);
  const c = Math.round(pulse);
  gfx.fillRect(Math.round(x - c - 2), Math.round(y - c - 2), 4, 4);
  gfx.fillRect(Math.round(x + c - 2), Math.round(y - c - 2), 4, 4);
  gfx.fillRect(Math.round(x - c - 2), Math.round(y + c - 2), 4, 4);
  gfx.fillRect(Math.round(x + c - 2), Math.round(y + c - 2), 4, 4);
}

/** Силуэт-призрак Принца во время рывка «Прорыв». */
export function spawnDashAfterimage(
  scene: Phaser.Scene,
  player: Phaser.GameObjects.Sprite,
  x: number,
  y: number,
): void {
  const ghost = scene.add.sprite(x, y, player.texture.key, player.frame.name)
    .setDepth(9)
    .setFlipX(player.flipX)
    .setTint(0x5ca9c9)
    .setAlpha(0.65);
  scene.tweens.add({
    targets: ghost,
    alpha: 0,
    duration: 180,
    onComplete: () => ghost.destroy(),
  });
}

/** Пиксельная энергетическая цепь между точками для «Цепи душ». */
export function spawnPixelChain(
  scene: Phaser.Scene,
  points: Array<{ x: number; y: number }>,
): void {
  if (points.length < 2) return;
  const gfx = scene.add.graphics().setDepth(17);
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(4, Math.round(dist / 7));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const jitter = s === 0 || s === steps ? 0 : (Math.random() - 0.5) * 10;
      const px = Math.round(a.x + (b.x - a.x) * t + jitter);
      const py = Math.round(a.y + (b.y - a.y) * t + jitter);
      gfx.fillStyle(s % 2 === 0 ? 0xf0cc7a : 0x7ec8e3, 1);
      gfx.fillRect(px - 2, py - 2, 4, 4);
    }
  }
  scene.tweens.add({
    targets: gfx,
    alpha: 0,
    duration: 190,
    onComplete: () => gfx.destroy(),
  });
}

/** Ледяные осколки для «Ледяной грани». */
export function spawnFrostShards(scene: Phaser.Scene, x: number, y: number): void {
  spawnPixelSparks(scene, x, y, 0x7ec8e3, 4, 22, 240, 4);
}

/** Зелёная вспышка и число исцеления для «Жатвы». */
export function spawnHealBurst(scene: Phaser.Scene, x: number, y: number, amount: number): void {
  spawnPixelSparks(scene, x, y, 0x5ca163, 6, 26, 280, 4);
  const txt = scene.add.text(x, y - 34, `+${amount} HP`, {
    fontFamily: PIXEL_FONT,
    fontSize: '13px',
    fontStyle: 'bold',
    color: '#7cd182',
    stroke: '#0b0a0f',
    strokeThickness: 3,
  }).setOrigin(0.5).setDepth(22);

  scene.tweens.add({
    targets: txt,
    y: txt.y - 22,
    alpha: 0,
    duration: 550,
    ease: 'Cubic.easeOut',
    onComplete: () => txt.destroy(),
  });
}
