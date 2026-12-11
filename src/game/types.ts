// Общие типы данных для проекта

export interface GameOverData {
  roomsCleared: number;
  kills: number;
  victory: boolean;
  level: number;
  crystals: number;
  score?: number;
  runId?: string;
  durationSec?: number;
}
