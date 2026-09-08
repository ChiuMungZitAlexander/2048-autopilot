import { describe, expect, test } from 'vitest';
import { fromGrid, move, DIRS } from '../../src/ai/board';
import { bestMove } from '../../src/ai/search';
import { playGame } from '../../src/ai/sim';

describe('bestMove', () => {
  test('returns null on a dead board', () => {
    const dead = fromGrid([
      [2, 4, 2, 4],
      [4, 2, 4, 2],
      [2, 4, 2, 4],
      [4, 2, 4, 2],
    ]);
    expect(bestMove(dead)).toBeNull();
  });

  test('returns the only legal move', () => {
    // Only sliding left changes this board: column 0 is empty, the rest has no merges.
    const board = fromGrid([
      [0, 2, 4, 8],
      [0, 4, 8, 16],
      [0, 2, 4, 8],
      [0, 4, 8, 16],
    ]);
    const legal = DIRS.filter((d) => move(board, d).moved);
    expect(legal).toEqual(['left']);
    expect(bestMove(board)).toBe('left');
  });

  test('always returns a move that changes the board', () => {
    const board = fromGrid([
      [2, 2, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ]);
    const dir = bestMove(board);
    expect(dir).not.toBeNull();
    expect(move(board, dir!).moved).toBe(true);
  });
});

describe('playGame', () => {
  test('is deterministic for a seed', () => {
    const a = playGame({ seed: 1, stopAt: 256 });
    const b = playGame({ seed: 1, stopAt: 256 });
    expect({ ...a, msPerMove: 0 }).toEqual({ ...b, msPerMove: 0 });
  });

  test('reaches 512 from seed 1', () => {
    expect(playGame({ seed: 1, stopAt: 512 }).maxTile).toBeGreaterThanOrEqual(512);
  });
});
