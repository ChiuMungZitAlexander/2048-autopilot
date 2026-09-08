import { describe, expect, test } from 'vitest';
import { fromGrid, move } from '../../src/ai/board';
import {
  ALGORITHMS,
  DEFAULT_ALGORITHM,
  chooseMove,
  cornerRule,
  isAlgorithm,
  minimax,
  monteCarlo,
} from '../../src/ai/algorithms';
import { bestMove } from '../../src/ai/search';
import { createRng, playGame } from '../../src/ai/sim';

const MIXED = [
  [2, 4, 8, 16],
  [0, 2, 4, 8],
  [0, 0, 2, 4],
  [0, 0, 0, 2],
];
// Columns 1-3 are full with no vertical merges and rows end without merges: only "left" moves.
const ONLY_LEFT = [
  [0, 2, 4, 8],
  [0, 4, 8, 16],
  [0, 2, 4, 8],
  [0, 4, 8, 16],
];
const DEAD = [
  [2, 4, 2, 4],
  [4, 2, 4, 2],
  [2, 4, 2, 4],
  [4, 2, 4, 2],
];
const EMPTY = [0, 0, 0, 0];

describe('algorithm list', () => {
  test('has the five algorithms of the old bookmarklet, expectimax by default', () => {
    expect(ALGORITHMS).toEqual(['rule', 'montecarlo', 'minimax', 'expectimax', 'expectimax-deep']);
    expect(DEFAULT_ALGORITHM).toBe('expectimax');
  });

  test('isAlgorithm accepts only known ids', () => {
    expect(isAlgorithm('minimax')).toBe(true);
    expect(isAlgorithm('greedy')).toBe(false);
    expect(isAlgorithm(undefined)).toBe(false);
  });
});

describe('cornerRule', () => {
  test('prefers down', () => {
    expect(cornerRule(fromGrid([[2, 0, 0, 0], EMPTY, EMPTY, EMPTY]))).toBe('down');
  });

  test('falls back to left when down does not move', () => {
    expect(cornerRule(fromGrid([EMPTY, EMPTY, EMPTY, [0, 0, 2, 4]]))).toBe('left');
  });

  test('then right', () => {
    expect(cornerRule(fromGrid([EMPTY, EMPTY, EMPTY, [2, 4, 0, 0]]))).toBe('right');
  });

  test('moves up only when nothing else moves', () => {
    expect(cornerRule(fromGrid([EMPTY, EMPTY, EMPTY, [2, 4, 8, 16]]))).toBe('up');
  });

  test('returns null when no move is possible', () => {
    expect(cornerRule(fromGrid(DEAD))).toBeNull();
  });
});

describe('monteCarlo', () => {
  test('is repeatable with the same random source', () => {
    const a = monteCarlo(fromGrid(MIXED), 50, createRng(3));
    const b = monteCarlo(fromGrid(MIXED), 50, createRng(3));
    expect(a).toBe(b);
    expect(move(fromGrid(MIXED), a!).moved).toBe(true);
  });

  test('returns null when no move is possible', () => {
    expect(monteCarlo(fromGrid(DEAD), 10, createRng(1))).toBeNull();
  });
});

describe('minimax', () => {
  test('returns a legal move, or null when there is none', () => {
    const dir = minimax(fromGrid(MIXED), 4);
    expect(dir).not.toBeNull();
    expect(move(fromGrid(MIXED), dir!).moved).toBe(true);
    expect(minimax(fromGrid(DEAD), 4)).toBeNull();
  });
});

describe('chooseMove', () => {
  test.each(ALGORITHMS)('%s picks the only legal move and gives up on a dead board', (algo) => {
    expect(chooseMove(fromGrid(ONLY_LEFT), algo, createRng(1))).toBe('left');
    expect(chooseMove(fromGrid(DEAD), algo, createRng(1))).toBeNull();
  });

  test('expectimax is the standard search; deep allows six levels', () => {
    const rows = fromGrid(MIXED);
    expect(chooseMove(rows, 'expectimax')).toBe(bestMove(rows, { maxDepth: 4 }));
    expect(chooseMove(rows, 'expectimax-deep')).toBe(bestMove(rows, { maxDepth: 6 }));
  });
});

describe('strength (seeded headless games)', () => {
  test('the corner rule finishes a game with at least a 64 tile', () => {
    expect(playGame({ seed: 1, algorithm: 'rule' }).maxTile).toBeGreaterThanOrEqual(64);
  });

  test.each(['montecarlo', 'minimax'] as const)('%s reaches 512', (algorithm) => {
    expect(playGame({ seed: 1, stopAt: 512, algorithm }).maxTile).toBeGreaterThanOrEqual(512);
  });
});
