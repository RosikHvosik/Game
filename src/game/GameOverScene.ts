import Phaser from 'phaser';
import { GameOverData } from './types';
import { PALETTE, createPixelPanel, pixelTextStyle } from './pixelUi';

/**
 * Экран конца игры — победа или смерть в средневековом dark-fantasy оформлении.
 */
export class GameOverScene extends Phaser.Scene {
  private resultData: GameOverData = { roomsCleared: 0, kills: 0, victory: false, level: 1, crystals: 0 };

  constructor() {
    super('GameOverScene');
  }

  init(data: GameOverData): void {
    this.resultData = data;
  }

  create(): void {
    const { width, height } = this.scale;
    const victory = this.resultData.victory;

    // Тёмный обсидиановый фон и кованая бронзовая карточка
    this.add.rectangle(width / 2, height / 2, width, height, 0x100e14);
    createPixelPanel(
      this,
      width / 2,
      height / 2,
      660,
      460,
      PALETTE.panelDark,
      victory ? PALETTE.gold : PALETTE.crimson,
      victory ? PALETTE.goldBright : PALETTE.crimsonBright,
      0.98,
    );

    if (this.textures.exists('player_walk')) {
      const icon = this.add.sprite(width / 2, height * 0.23, 'player_walk', victory ? 0 : 2)
        .setScale(1.3);
      if (!victory) icon.setTint(0xb3a58d);
    }

    if (victory) {
      this.add.text(width / 2, height * 0.36, '✦  СВОБОДА  ✦', pixelTextStyle('42px', PALETTE.goldCss, PALETTE.goldStrokeCss, 5)).setOrigin(0.5);
      this.add.text(
        width / 2,
        height * 0.48,
        'Принц покинул Небесное Царство.\nОтныне каждый его день — настоящий.',
        { ...pixelTextStyle('17px', PALETTE.parchment), align: 'center', lineSpacing: 8 },
      ).setOrigin(0.5);
    } else {
      this.add.text(width / 2, height * 0.36, 'ПОВЕРЖЕН', pixelTextStyle('42px', PALETTE.crimsonCss, PALETTE.crimsonStrokeCss, 5)).setOrigin(0.5);
      this.add.text(
        width / 2,
        height * 0.48,
        'Стражи не пропустили Принца.\nНебесное Царство держит его в плену.',
        { ...pixelTextStyle('17px', PALETTE.parchmentMuted), align: 'center', lineSpacing: 8 },
      ).setOrigin(0.5);
    }

    // Статистика в пергаментно-бронзовой плашке
    createPixelPanel(this, width / 2, height * 0.65, 560, 102, PALETTE.panelInner, PALETTE.bronzeMuted, PALETTE.gold, 0.96);
    const scoreStr = this.resultData.score !== undefined ? `  |  ★ Очки: ${this.resultData.score}` : '';
    this.add.text(
      width / 2,
      height * 0.65,
      `Фаз пройдено: ${this.resultData.roomsCleared} / 3\nУровень Принца: ${this.resultData.level}  |  Кристаллов: ${this.resultData.crystals}${scoreStr}\nСтражей повержено: ${this.resultData.kills}`,
      { ...pixelTextStyle('16px', PALETTE.parchment), align: 'center', lineSpacing: 7 },
    ).setOrigin(0.5);

    // Кнопка рестарта в бронзовой рамке
    createPixelPanel(this, width / 2, height * 0.80, 440, 38, PALETTE.panelInner, PALETTE.bronzeBorder, PALETTE.goldBright, 0.96);
    this.add.text(
      width / 2,
      height * 0.80,
      '▶  ПРОБЕЛ или КЛИК — СЫГРАТЬ СНОВА',
      pixelTextStyle('14px', PALETTE.goldCss),
    ).setOrigin(0.5);

    if (this.input.keyboard) {
      this.input.keyboard.once('keydown-SPACE', () => this.scene.start('GameScene'));
    }
    this.input.once('pointerdown', () => this.scene.start('GameScene'));
  }
}
