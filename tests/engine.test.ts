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

  // The corner rule says left here, expectimax says right.
  const H = [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 2, 0, 0],
    [4, 8, 16, 32],
  ];

  test('passes the chosen algorithm to the in-thread search; expectimax by default', async () => {
    const engine = createEngine(null);
    await expect(engine.bestMove(H, 'rule')).resolves.toBe('left');
    await expect(engine.bestMove(H)).resolves.toBe('right');
    engine.dispose();
  });

  test('worker handler uses the requested algorithm and rejects unknown ones', () => {
    expect(handleRequest({ id: 1, grid: H, algorithm: 'rule' })).toEqual({ id: 1, dir: 'left' });
    expect(handleRequest({ id: 2, grid: H })).toEqual({ id: 2, dir: 'right' });
    expect(handleRequest({ id: 3, grid: H, algorithm: 'greedy' as never })).toEqual({
      id: 3,
      error: 'unknown algorithm: greedy',
    });
  });

  test('worker handler answers with the request id', () => {
    expect(handleRequest({ id: 7, grid: GRID })).toEqual({ id: 7, dir: 'left' });
  });
});
