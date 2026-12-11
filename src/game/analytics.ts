export type AnalyticsParams = Record<string, string | number | boolean>;

type MetrikaFn = (id: number, method: 'reachGoal', goal: string, params?: AnalyticsParams) => void;

declare global {
  interface Window {
    __YM_COUNTER_ID__?: number;
    ym?: MetrikaFn;
  }
}

export const GAME_VERSION = '0.6.0';

/** Генерирует уникальный идентификатор одной игровой попытки. */
export function createRunId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `run_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Единая безопасная точка отправки игровых событий в Яндекс Метрику.
 * При отсутствии счётчика или блокировщике рекламы игра продолжает работать штатно.
 */
export function track(event: string, params: AnalyticsParams = {}): void {
  const data: AnalyticsParams = { ...params, game_version: GAME_VERSION };

  if (import.meta.env.DEV) {
    console.log('[analytics]', event, data);
  }

  if (typeof window === 'undefined') return;
  const counterId = window.__YM_COUNTER_ID__ ?? 0;
  const ym = window.ym;

  if (counterId > 0 && typeof ym === 'function') {
    try {
      ym(counterId, 'reachGoal', event, data);
    } catch (error) {
      console.warn('Analytics error', error);
    }
  }
}
