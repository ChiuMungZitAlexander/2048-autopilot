import { describe, expect, test } from 'vitest';
import { createEngine } from '../src/engine';
import { handleRequest } from '../src/ai/worker';

const GRID = [
  [0, 2, 4, 8],
  [0, 4, 8, 16],
  [0, 2, 4, 8],
  [0, 4, 8, 16],
];

describe('engine', () => {
  test('computes in-thread when no worker source is given', async () => {
    const engine = createEngine(null);
    await expect(engine.bestMove(GRID)).resolves.toBe('left');
    engine.dispose();
  });

  test('computes in-thread when Worker is unavailable', async () => {
    const engine = createEngine('self.onmessage = () => {}');
    await expect(engine.bestMove(GRID)).resolves.toBe('left');
    engine.dispose();
  });

  test('worker handler answers with the request id', () => {
    expect(handleRequest({ id: 7, grid: GRID })).toEqual({ id: 7, dir: 'left' });
  });
});
