import Phaser from 'phaser';
import { GameOverData } from './types';
import { PALETTE, createOrnamentDivider, createPixelPanel, drawPixelFrame, pixelTextStyle } from './pixelUi';
import { track } from './analytics';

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
      this.add.text(width / 2, height * 0.35, 'СВОБОДА', pixelTextStyle('42px', PALETTE.goldCss, PALETTE.goldStrokeCss, 5)).setOrigin(0.5);
      createOrnamentDivider(this, width / 2, height * 0.415, 420, PALETTE.bronzeBorder, PALETTE.gold);
      this.add.text(
        width / 2,
        height * 0.485,
        'Принц покинул Небесное Царство.\nОтныне каждый его день — настоящий.',
        { ...pixelTextStyle('17px', PALETTE.parchment), align: 'center', lineSpacing: 8 },
      ).setOrigin(0.5);
    } else {
      this.add.text(width / 2, height * 0.35, 'ПОВЕРЖЕН', pixelTextStyle('42px', PALETTE.crimsonCss, PALETTE.crimsonStrokeCss, 5)).setOrigin(0.5);
      createOrnamentDivider(this, width / 2, height * 0.415, 420, PALETTE.crimson, PALETTE.crimsonBright);
      this.add.text(
        width / 2,
        height * 0.485,
        'Стражи не пропустили Принца.\nНебесное Царство держит его в плену.',
        { ...pixelTextStyle('17px', PALETTE.parchmentMuted), align: 'center', lineSpacing: 8 },
      ).setOrigin(0.5);
    }

    // Статистика в пергаментно-бронзовой плашке
    createPixelPanel(this, width / 2, height * 0.65, 560, 102, PALETTE.panelInner, PALETTE.bronzeMuted, PALETTE.gold, 0.96);
    const scoreStr = this.resultData.score !== undefined ? `  |  Очки: ${this.resultData.score}` : '';
    const durStr = this.resultData.durationSec !== undefined ? `  |  Время: ${this.resultData.durationSec} с` : '';
    this.add.text(
      width / 2,
      height * 0.65,
      `Фаз пройдено: ${this.resultData.roomsCleared} / 3${durStr}\nУровень Принца: ${this.resultData.level}  |  Осколки: ${this.resultData.crystals}${scoreStr}\nСтражей повержено: ${this.resultData.kills}`,
      { ...pixelTextStyle('16px', PALETTE.parchment), align: 'center', lineSpacing: 7 },
    ).setOrigin(0.5);

    // Кнопка рестарта в бронзовой рамке
    const btnY = height * 0.80;
    const btnFrame = createPixelPanel(this, width / 2, btnY, 440, 38, PALETTE.panelInner, PALETTE.bronzeBorder, PALETTE.goldBright, 0.96);
    const btnText = this.add.text(
      width / 2,
      btnY,
      'ПРОБЕЛ ИЛИ КЛИК — НОВЫЙ ЗАБЕГ',
      pixelTextStyle('14px', PALETTE.goldCss),
    ).setOrigin(0.5);
    const btnHit = this.add.rectangle(width / 2, btnY, 440, 38, 0x000000, 0).setInteractive({ useHandCursor: true });
    btnHit.on('pointerover', () => {
      drawPixelFrame(btnFrame, width / 2, btnY, 440, 38, PALETTE.panelHover, PALETTE.gold, PALETTE.goldBright, 0.99);
      btnText.setColor(PALETTE.parchment);
    });
    btnHit.on('pointerout', () => {
      drawPixelFrame(btnFrame, width / 2, btnY, 440, 38, PALETTE.panelInner, PALETTE.bronzeBorder, PALETTE.goldBright, 0.96);
      btnText.setColor(PALETTE.goldCss);
    });

    this.add.text(
      width / 2,
      height * 0.875,
      'Собирается анонимная игровая статистика (без личных данных)',
      pixelTextStyle('10px', PALETTE.parchmentDim),
    ).setOrigin(0.5);

    let restarted = false;
    const restartRun = () => {
      if (restarted) return;
      restarted = true;
      track('restart', {
        prev_run_id: this.resultData.runId ?? '',
        prev_outcome: victory ? 'victory' : 'defeat',
        prev_score: this.resultData.score ?? 0,
      });
      this.scene.start('GameScene');
    };

    if (this.input.keyboard) {
      this.input.keyboard.once('keydown-SPACE', restartRun);
    }
    this.input.once('pointerdown', restartRun);
  }
}
