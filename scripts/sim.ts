/**
 * Play headless games and report how far the AI gets.
 *
 *   npm run sim -- --games 20 --stop-at 2048 --seed 1 --max-depth 4
 *   npm run sim -- --games 10 --algo minimax
 *
 * `--algo` picks one of the panel's algorithms (rule, montecarlo, minimax,
 * expectimax, expectimax-deep); without it, expectimax with `--max-depth`.
 */
import { parseArgs } from 'node:util';
import { playGame } from '../src/ai/sim';
import { DEFAULT_MAX_DEPTH } from '../src/ai/search';
import { ALGORITHMS, isAlgorithm } from '../src/ai/algorithms';

const { values } = parseArgs({
  options: {
    games: { type: 'string', default: '20' },
    'stop-at': { type: 'string', default: '2048' },
    seed: { type: 'string', default: '1' },
    'max-depth': { type: 'string', default: String(DEFAULT_MAX_DEPTH) },
    algo: { type: 'string' },
  },
});

const games = Number(values.games);
const stopAt = Number(values['stop-at']);
const firstSeed = Number(values.seed);
const maxDepth = Number(values['max-depth']);
const algorithm = values.algo;
if (algorithm !== undefined && !isAlgorithm(algorithm)) {
  console.error(`unknown --algo ${algorithm}; use one of: ${ALGORITHMS.join(', ')}`);
  process.exit(1);
}
const tiles = new Map<number, number>();

let reached = 0;
let totalMs = 0;
let totalMoves = 0;
for (let i = 0; i < games; i++) {
  const seed = firstSeed + i;
  const r = playGame({ seed, stopAt: stopAt || undefined, maxDepth, algorithm });
  tiles.set(r.maxTile, (tiles.get(r.maxTile) ?? 0) + 1);
  if (r.maxTile >= stopAt) reached++;
  totalMs += r.msPerMove * r.moves;
  totalMoves += r.moves;
  console.log(
    `seed ${seed}: max ${r.maxTile}, score ${r.score}, moves ${r.moves}, ${r.msPerMove.toFixed(1)} ms/move`,
  );
}
const spread = [...tiles].sort((a, b) => a[0] - b[0]).map(([t, n]) => `${t}×${n}`).join(' ');
console.log(
  `${algorithm ?? `expectimax (max depth ${maxDepth})`}: reached ${stopAt}: ${reached}/${games}, ` +
    `max tiles ${spread}, avg ${(totalMs / Math.max(1, totalMoves)).toFixed(1)} ms/move`,
);
