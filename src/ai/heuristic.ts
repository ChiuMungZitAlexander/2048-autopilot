/**
 * Board evaluation. Per-row scores are precomputed for all 65536 rows; a board
 * scores the sum over its four rows and four columns.
 *
 * Weights and shape follow nneonneo/2048-ai (MIT, Copyright (c) 2014-2019
 * Robert Xiao and contributors; see THIRD_PARTY_NOTICES.md), which tuned them
 * for this exact representation.
 */
import type { Rows } from './board';

const LOST_PENALTY = 200000;
const MONOTONICITY_POWER = 4;
const MONOTONICITY_WEIGHT = 47;
const SUM_POWER = 3.5;
const SUM_WEIGHT = 11;
const MERGES_WEIGHT = 700;
const EMPTY_WEIGHT = 270;

export const ROW_HEURISTIC = new Float64Array(1 << 16);

function buildTable(): void {
  const line = [0, 0, 0, 0];
  for (let row = 0; row < 1 << 16; row++) {
    for (let x = 0; x < 4; x++) line[x] = (row >> (4 * x)) & 0xf;

    let sum = 0;
    let empty = 0;
    let merges = 0;
    let prev = 0;
    let counter = 0;
    for (const rank of line) {
      sum += Math.pow(rank, SUM_POWER);
      if (rank === 0) {
        empty++;
      } else {
        if (prev === rank) {
          counter++;
        } else if (counter > 0) {
          merges += 1 + counter;
          counter = 0;
        }
        prev = rank;
      }
    }
    if (counter > 0) merges += 1 + counter;

    let monoLeft = 0;
    let monoRight = 0;
    for (let i = 1; i < 4; i++) {
      const a = Math.pow(line[i - 1], MONOTONICITY_POWER);
      const b = Math.pow(line[i], MONOTONICITY_POWER);
      if (line[i - 1] > line[i]) monoLeft += a - b;
      else monoRight += b - a;
    }

    ROW_HEURISTIC[row] =
      LOST_PENALTY +
      EMPTY_WEIGHT * empty +
      MERGES_WEIGHT * merges -
      MONOTONICITY_WEIGHT * Math.min(monoLeft, monoRight) -
      SUM_WEIGHT * sum;
  }
}
buildTable();

/** Higher is better. Always positive for reachable boards. */
export function scoreRows(rows: Rows): number {
  const [r0, r1, r2, r3] = rows;
  let score = ROW_HEURISTIC[r0] + ROW_HEURISTIC[r1] + ROW_HEURISTIC[r2] + ROW_HEURISTIC[r3];
  for (let x = 0; x < 4; x++) {
    const s = 4 * x;
    const col = ((r0 >> s) & 0xf) | (((r1 >> s) & 0xf) << 4) | (((r2 >> s) & 0xf) << 8) | (((r3 >> s) & 0xf) << 12);
    score += ROW_HEURISTIC[col];
  }
  return score;
}
