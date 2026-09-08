/** Headless games for testing and tuning the AI. */
import { emptyCells, maxTile, move, setCell, type Rows } from './board';
import { chooseMove, type Algorithm } from './algorithms';
import { bestMove } from './search';

/** Small seeded PRNG (mulberry32). Returns floats in [0, 1). */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Place a 2 (p = 0.9) or 4 in a random empty cell. */
export function spawn(rows: Rows, rng: () => number): Rows {
  const empty = emptyCells(rows);
  if (empty.length === 0) return rows;
  const index = empty[Math.floor(rng() * empty.length)];
  return setCell(rows, index, rng() < 0.9 ? 1 : 2);
}

export interface GameResult {
  maxTile: number;
  score: number;
  moves: number;
  msPerMove: number;
}

/**
 * Play one seeded game. Without `algorithm` it uses the expectimax search with
 * `maxDepth`; with one, the panel's move picker of that name.
 */
export function playGame(opts: { seed: number; stopAt?: number; maxDepth?: number; algorithm?: Algorithm }): GameResult {
  const rng = createRng(opts.seed);
  const aiRng = createRng(opts.seed ^ 0x5bd1e995); // Monte Carlo's own random source
  let rows: Rows = spawn(spawn([0, 0, 0, 0], rng), rng);
  let score = 0;
  let moves = 0;
  let thinking = 0;

  while (!opts.stopAt || maxTile(rows) < opts.stopAt) {
    const t0 = performance.now();
    const dir = opts.algorithm
      ? chooseMove(rows, opts.algorithm, aiRng)
      : bestMove(rows, { maxDepth: opts.maxDepth });
    thinking += performance.now() - t0;
    if (!dir) break;
    const r = move(rows, dir);
    score += r.gained;
    rows = spawn(r.rows, rng);
    moves++;
  }
  return { maxTile: maxTile(rows), score, moves, msPerMove: moves ? thinking / moves : 0 };
}
