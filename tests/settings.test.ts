import { describe, expect, test } from 'vitest';
import { SETTINGS_KEY, loadSettings, saveSettings } from '../src/settings';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

describe('settings', () => {
  test('defaults to expectimax at normal speed', () => {
    expect(loadSettings(memoryStorage())).toEqual({ algorithm: 'expectimax', speed: 'normal' });
  });

  test('round-trips what was saved', () => {
    const storage = memoryStorage();
    saveSettings(storage, { algorithm: 'minimax', speed: 'slow' });
    expect(JSON.parse(storage.data.get(SETTINGS_KEY)!)).toEqual({ algorithm: 'minimax', speed: 'slow' });
    expect(loadSettings(storage)).toEqual({ algorithm: 'minimax', speed: 'slow' });
  });

  test.each([
    ['not json', { algorithm: 'expectimax', speed: 'normal' }],
    ['{"algorithm":"greedy","speed":"fast"}', { algorithm: 'expectimax', speed: 'fast' }],
    ['{"algorithm":"rule","speed":"warp"}', { algorithm: 'rule', speed: 'normal' }],
    ['null', { algorithm: 'expectimax', speed: 'normal' }],
  ])('ignores bad values in %s', (raw, expected) => {
    expect(loadSettings(memoryStorage({ [SETTINGS_KEY]: raw }))).toEqual(expected);
  });

  test('a storage that throws (blocked by the browser) falls back to defaults and saving is skipped', () => {
    const blocked = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    };
    expect(loadSettings(blocked)).toEqual({ algorithm: 'expectimax', speed: 'normal' });
    expect(() => saveSettings(blocked, { algorithm: 'rule', speed: 'fast' })).not.toThrow();
  });
});
