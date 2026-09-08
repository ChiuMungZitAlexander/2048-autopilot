/**
 * Expectimax search: the player picks the best move, the game places a 2
 * (p = 0.9) or a 4 (p = 0.1) in a random empty cell.
 */
import { DIRS, ROW_GAIN_LEFT, ROW_LEFT, ROW_RIGHT, transpose, type Dir, type Rows } from './board';
import { scoreRows } from './heuristic';

/** Branches less likely than this are scored by the heuristic directly. */
const PROB_CUTOFF = 0.0001;
/** Default cap on search depth (player moves), tuned with `npm run sim`. */
export const DEFAULT_MAX_DEPTH = 4;

// ---- Transposition table: open addressing over typed arrays. ----
const TABLE_BITS = 20;
const TABLE_SIZE = 1 << TABLE_BITS;
const TABLE_MASK = TABLE_SIZE - 1;
const MAX_PROBES = 8;
const keyHi = new Int32Array(TABLE_SIZE);
const keyLo = new Int32Array(TABLE_SIZE);
const entryGen = new Uint32Array(TABLE_SIZE);
const entryDepth = new Uint8Array(TABLE_SIZE);
const entryValue = new Float64Array(TABLE_SIZE);
let generation = 0;

function slot(hi: number, lo: number): number {
  let h = Math.imul(hi ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(lo ^ 0xc2b2ae35, 0x27d4eb2f);
  h ^= h >>> 15;
  return h & TABLE_MASK;
}

function lookup(hi: number, lo: number, depth: number): number | undefined {
  let i = slot(hi, lo);
  for (let p = 0; p < MAX_PROBES; p++, i = (i + 1) & TABLE_MASK) {
    if (entryGen[i] !== generation) return undefined;
    if (keyHi[i] === hi && keyLo[i] === lo) return entryDepth[i] <= depth ? entryValue[i] : undefined;
  }
  return undefined;
}

function store(hi: number, lo: number, depth: number, value: number): void {
  let i = slot(hi, lo);
  for (let p = 0; p < MAX_PROBES; p++, i = (i + 1) & TABLE_MASK) {
    if (entryGen[i] !== generation || (keyHi[i] === hi && keyLo[i] === lo)) {
      entryGen[i] = generation;
      keyHi[i] = hi;
      keyLo[i] = lo;
      entryDepth[i] = depth;
      entryValue[i] = value;
      return;
    }
  }
}

// ---- Moves without result objects. Returns null when nothing moves. ----
function applyMove(rows: Rows, dir: number): Rows | null {
  let out: Rows;
  if (dir === 1 || dir === 3) {
    const table = dir === 3 ? ROW_LEFT : ROW_RIGHT;
    out = [table[rows[0]], table[rows[1]], table[rows[2]], table[rows[3]]];
  } else {
    const t = transpose(rows);
    const table = dir === 0 ? ROW_LEFT : ROW_RIGHT;
    out = transpose([table[t[0]], table[t[1]], table[t[2]], table[t[3]]]);
  }
  if (out[0] === rows[0] && out[1] === rows[1] && out[2] === rows[2] && out[3] === rows[3]) return null;
  return out;
}
void ROW_GAIN_LEFT;

interface SearchState {
  depthLimit: number;
  depth: number;
}

function moveNode(state: SearchState, rows: Rows, prob: number): number {
  let best = 0;
  state.depth++;
  for (let d = 0; d < 4; d++) {
    const next = applyMove(rows, d);
    if (next) best = Math.max(best, chanceNode(state, next, prob));
  }
  state.depth--;
  return best;
}

function chanceNode(state: SearchState, rows: Rows, prob: number): number {
  if (prob < PROB_CUTOFF || state.depth >= state.depthLimit) return scoreRows(rows);

  const hi = (rows[0] << 16) | rows[1];
  const lo = (rows[2] << 16) | rows[3];
  const cached = lookup(hi, lo, state.depth);
  if (cached !== undefined) return cached;

  let open = 0;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) if (((rows[y] >> (4 * x)) & 0xf) === 0) open++;
  }
  if (open === 0) return scoreRows(rows);
  const cellProb = prob / open;

  let total = 0;
  for (let y = 0; y < 4; y++) {
    const row = rows[y];
    for (let x = 0; x < 4; x++) {
      const s = 4 * x;
      if (((row >> s) & 0xf) !== 0) continue;
      const with2: Rows = [rows[0], rows[1], rows[2], rows[3]];
      with2[y] = row | (1 << s);
      total += 0.9 * moveNode(state, with2, cellProb * 0.9);
      const with4: Rows = [rows[0], rows[1], rows[2], rows[3]];
      with4[y] = row | (2 << s);
      total += 0.1 * moveNode(state, with4, cellProb * 0.1);
    }
  }
  const value = total / open;
  store(hi, lo, state.depth, value);
  return value;
}

/** Number of different tile values on the board. */
export function distinctTiles(rows: Rows): number {
  let mask = 0;
  for (const row of rows) {
    for (let x = 0; x < 4; x++) mask |= 1 << ((row >> (4 * x)) & 0xf);
  }
  mask >>= 1; // ignore empty cells
  let count = 0;
  for (; mask; mask >>= 1) count += mask & 1;
  return count;
}

/** The best direction for `rows`, or null if no move changes the board. */
export function bestMove(rows: Rows, opts: { maxDepth?: number } = {}): Dir | null {
  const maxDepth = opts.maxDepth ?? DEFAULT_MAX_DEPTH;
  generation = (generation + 1) >>> 0 || 1;
  const state: SearchState = { depthLimit: Math.min(maxDepth, Math.max(3, distinctTiles(rows) - 2)), depth: 0 };

  let best: Dir | null = null;
  let bestScore = -Infinity;
  for (let d = 0; d < 4; d++) {
    const next = applyMove(rows, d);
    if (!next) continue;
    const score = chanceNode(state, next, 1) + 1e-6;
    if (score > bestScore) {
      bestScore = score;
      best = DIRS[d];
    }
  }
  return best;
}
