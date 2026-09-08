/** The panel's algorithm and speed, remembered in the page's localStorage. */
import { DEFAULT_ALGORITHM, isAlgorithm, type Algorithm } from './ai/algorithms';
import { SPEED_DELAY_MS, type Speed } from './controller';

export const SETTINGS_KEY = '__2048_autopilot_settings';

export interface Settings {
  algorithm: Algorithm;
  speed: Speed;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

const isSpeed = (v: unknown): v is Speed => typeof v === 'string' && Object.hasOwn(SPEED_DELAY_MS, v);

export function loadSettings(storage: Store): Settings {
  let saved: unknown = null;
  try {
    saved = JSON.parse(storage.getItem(SETTINGS_KEY) ?? 'null');
  } catch {
    // unreadable or blocked: use the defaults
  }
  const s = typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : {};
  return {
    algorithm: isAlgorithm(s.algorithm) ? s.algorithm : DEFAULT_ALGORITHM,
    speed: isSpeed(s.speed) ? s.speed : 'normal',
  };
}

export function saveSettings(storage: Store, settings: Settings): void {
  try {
    storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // storage full or blocked: the setting just won't be remembered
  }
}
