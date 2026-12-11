import Phaser from 'phaser';

export const PIXEL_FONT = "ui-monospace, 'Cascadia Mono', 'Courier New', monospace";

/**
 * Единая тёмно-фэнтезийная средневековая палитра под пиксель-арт игры
 * (тёмный кованый металл, состаренная бронза, пергамент, античное золото и рунический лазурит).
 */
export const PALETTE = {
  bgDeep: 0x0b0a0f,
  panelDark: 0x181620,
  panelInner: 0x221e2b,
  panelHover: 0x2d2738,
  bronzeBorder: 0x7c6549,
  bronzeMuted: 0x564635,
  gold: 0xd4a64a,
  goldBright: 0xf0cc7a,
  sapphire: 0x3a8fb7,
  sapphireBright: 0x7ec8e3,
  crimson: 0xa82832,
  crimsonBright: 0xd96b6b,
  emerald: 0x42854c,
  amber: 0xc97a2e,
  parchment: '#ede0c8',
  parchmentMuted: '#b3a58d',
  parchmentDim: '#847864',
  goldCss: '#e6b85c',
  goldStrokeCss: '#4a3110',
  sapphireCss: '#7ec8e3',
  sapphireStrokeCss: '#16384d',
  crimsonCss: '#e07a7a',
  crimsonStrokeCss: '#4d1418',
  darkStrokeCss: '#0b0a0f',
} as const;

export function pixelTextStyle(
  fontSize: string,
  color: string = PALETTE.parchment,
  stroke: string = PALETTE.darkStrokeCss,
  strokeThickness = 3,
): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    fontFamily: PIXEL_FONT,
    fontSize,
    color,
    fontStyle: 'bold',
    stroke,
    strokeThickness,
  };
}

/**
 * Рисует средневековую пиксельную рамку из кованого железа и бронзы
 * с тёмной тенью, фаской и золотыми угловыми заклёпками.
 */
export function drawPixelFrame(
  gfx: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  w: number,
  h: number,
  fillColor: number = PALETTE.panelDark,
  borderColor: number = PALETTE.bronzeBorder,
  cornerColor: number = PALETTE.gold,
  alpha = 0.96,
): void {
  const x = Math.round(cx - w / 2);
  const y = Math.round(cy - h / 2);
  const rw = Math.round(w);
  const rh = Math.round(h);

  gfx.clear();
  // Внешняя тёмная кайма кованого железа
  gfx.fillStyle(PALETTE.bgDeep, alpha);
  gfx.fillRect(x - 2, y - 2, rw + 4, rh + 4);

  // Основной фон панели (тёмный камень/кожа)
  gfx.fillStyle(fillColor, alpha);
  gfx.fillRect(x, y, rw, rh);

  // Верхняя мягкая фаска (объём ковки)
  gfx.fillStyle(0xffffff, 0.05);
  gfx.fillRect(x + 2, y + 2, rw - 4, 2);

  // Основная бронзовая пиксельная рамка (2 px)
  gfx.lineStyle(2, borderColor, 1);
  gfx.strokeRect(x, y, rw, rh);

  // Внутренняя тёмная канавка
  gfx.lineStyle(1, PALETTE.bgDeep, 0.9);
  gfx.strokeRect(x + 2, y + 2, rw - 4, rh - 4);

  // 4 угловые золотые пиксельные заклёпки 4x4
  gfx.fillStyle(cornerColor, 1);
  gfx.fillRect(x - 1, y - 1, 4, 4);
  gfx.fillRect(x + rw - 3, y - 1, 4, 4);
  gfx.fillRect(x - 1, y + rh - 3, 4, 4);
  gfx.fillRect(x + rw - 3, y + rh - 3, 4, 4);
}

/**
 * Рисует тонкий средневековый орнамент-разделитель с центральной заклёпкой.
 */
export function createOrnamentDivider(
  scene: Phaser.Scene,
  cx: number,
  cy: number,
  w: number,
  lineColor: number = PALETTE.bronzeBorder,
  gemColor: number = PALETTE.gold,
): Phaser.GameObjects.Graphics {
  const gfx = scene.add.graphics();
  const half = Math.round(w / 2);
  const y = Math.round(cy);

  gfx.fillStyle(lineColor, 0.9);
  gfx.fillRect(cx - half, y, w, 2);
  gfx.fillStyle(gemColor, 1);
  gfx.fillRect(cx - half, y - 1, 4, 4);
  gfx.fillRect(cx + half - 4, y - 1, 4, 4);
  gfx.fillRect(cx - 4, y - 3, 8, 8);
  gfx.fillStyle(PALETTE.bgDeep, 1);
  gfx.fillRect(cx - 2, y - 1, 4, 4);

  return gfx;
}

export function createPixelPanel(
  scene: Phaser.Scene,
  cx: number,
  cy: number,
  w: number,
  h: number,
  fillColor: number = PALETTE.panelDark,
  borderColor: number = PALETTE.bronzeBorder,
  cornerColor: number = PALETTE.gold,
  alpha = 0.96,
): Phaser.GameObjects.Graphics {
  const gfx = scene.add.graphics();
  drawPixelFrame(gfx, cx, cy, w, h, fillColor, borderColor, cornerColor, alpha);
  return gfx;
}
