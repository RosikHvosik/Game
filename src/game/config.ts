import Phaser from 'phaser';
import { GameScene } from './GameScene';
import { GameOverScene } from './GameOverScene';

export function createGame(parent: string): Phaser.Game {
  const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    parent,
    width: 960,
    height: 640,
    backgroundColor: '#121016',
    pixelArt: true,
    roundPixels: true,
    // Первая сцена в массиве запускается автоматически
    scene: [GameScene, GameOverScene],
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
  };

  return new Phaser.Game(config);
}
