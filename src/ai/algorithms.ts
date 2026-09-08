/**
 * The move pickers the panel offers. The two expectimax entries are the search
 * in search.ts; the corner rule, Monte Carlo and minimax are ports of the ones
 * in the earlier 2048.org bookmarklet, rewritten for the row-table board.
 */
import { DIRS, emptyCells, move, setCell, type Dir, type Rows } from './board';
import { scoreRows } from './heuristic';
import { bestMove, DEFAULT_MAX_DEPTH, distinctTiles } from './search';

export const ALGORITHMS = ['rule', 'montecarlo', 'minimax', 'expectimax', 'expectimax-deep'] as const;
export type Algorithm = (typeof ALGORITHMS)[number];
export const DEFAULT_ALGORITHM: Algorithm = 'expectimax';

/** Depth cap of "Expectimax (deep)". */
export const DEEP_MAX_DEPTH = 6;
/** Random games played per direction by Monte Carlo. */
export const MONTE_CARLO_RUNS = 200;
/** Depth cap of minimax. */
export const MINIMAX_MAX_DEPTH = 4;

export function isAlgorithm(value: unknown): value is Algorithm {
  return typeof value === 'string' && (ALGORITHMS as readonly string[]).includes(value);
}

// ---- Fixed rule: keep the big tiles in the bottom-left corner. ----

const CORNER_ORDER: readonly Dir[] = ['down', 'left', 'right', 'up'];

/** Down if it moves, else left, else right; up only when forced. */
export function cornerRule(rows: Rows): Dir | null {
  for (const dir of CORNER_ORDER) if (move(rows, dir).moved) return dir;
  return null;
}

// ---- Monte Carlo: play random games to the end, keep the best average score. ----

function spawnRandom(rows: Rows, rng: () => number): Rows {
  const empty = emptyCells(rows);
  if (empty.length === 0) return rows;
  return setCell(rows, empty[Math.floor(rng() * empty.length)], rng() < 0.9 ? 1 : 2);
}

/** Score gained by random moves until no move is left. */
function randomPlayout(start: Rows, rng: () => number): number {
  let rows = start;
  let score = 0;
  for (;;) {
    const first = Math.floor(rng() * 4);
    let moved = false;
    for (let k = 0; k < 4; k++) {
      const r = move(rows, DIRS[(first + k) & 3]);
      if (!r.moved) continue;
      score += r.gained;
      rows = spawnRandom(r.rows, rng);
      moved = true;
      break;
    }
    if (!moved) return score;
  }
}

export function monteCarlo(rows: Rows, runs = MONTE_CARLO_RUNS, rng: () => number = Math.random): Dir | null {
  let best: Dir | null = null;
  let bestAverage = -Infinity;
  for (const dir of DIRS) {
    const r = move(rows, dir);
    if (!r.moved) continue;
    let total = 0;
    for (let i = 0; i < runs; i++) total += r.gained + randomPlayout(spawnRandom(r.rows, rng), rng);
    if (total / runs > bestAverage) {
      bestAverage = total / runs;
      best = dir;
    }
  }
  return best;
}

// ---- Minimax with alpha-beta: every new tile lands where it hurts most. ----

export function minimax(rows: Rows, maxDepth = MINIMAX_MAX_DEPTH): Dir | null {
  // Rounds of "new tile, then my move" looked at after the current move.
  const limit = Math.max(2, Math.min(maxDepth, distinctTiles(rows) - 2));

  function minNode(board: Rows, depth: number, alpha: number, beta: number): number {
    const empty = emptyCells(board);
    if (depth >= limit || empty.length === 0) return scoreRows(board);
    let worst = Infinity;
    for (const cell of empty) {
      for (const exp of [1, 2]) {
        worst = Math.min(worst, maxNode(setCell(board, cell, exp), depth, alpha, beta));
        if (worst <= alpha) return worst;
        beta = Math.min(beta, worst);
      }
    }
    return worst;
  }

  function maxNode(board: Rows, depth: number, alpha: number, beta: number): number {
    let best = 0; // no move left: the game is lost
    for (const dir of DIRS) {
      const r = move(board, dir);
      if (!r.moved) continue;
      best = Math.max(best, minNode(r.rows, depth + 1, alpha, beta));
      if (best >= beta) return best;
      alpha = Math.max(alpha, best);
    }
    return best;
  }

  let best: Dir | null = null;
  let bestValue = -Infinity;
  let alpha = -Infinity;
  for (const dir of DIRS) {
    const r = move(rows, dir);
    if (!r.moved) continue;
    const value = minNode(r.rows, 0, alpha, Infinity);
    if (value > bestValue) {
      bestValue = value;
      best = dir;
    }
    alpha = Math.max(alpha, value);
  }
  return best;
}

/** The move `algorithm` picks for `rows`, or null if no move changes the board. */
export function chooseMove(rows: Rows, algorithm: Algorithm, rng: () => number = Math.random): Dir | null {
  switch (algorithm) {
    case 'rule':
      return cornerRule(rows);
    case 'montecarlo':
      return monteCarlo(rows, MONTE_CARLO_RUNS, rng);
    case 'minimax':
      return minimax(rows, MINIMAX_MAX_DEPTH);
    case 'expectimax':
      return bestMove(rows, { maxDepth: DEFAULT_MAX_DEPTH });
    case 'expectimax-deep':
      return bestMove(rows, { maxDepth: DEEP_MAX_DEPTH });
  }
}
