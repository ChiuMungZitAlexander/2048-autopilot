/**
 * Play headless games and report how far the AI gets.
 *
 *   npm run sim -- --games 20 --stop-at 2048 --seed 1 --max-depth 4
 */
import { parseArgs } from 'node:util';
import { playGame } from '../src/ai/sim';
import { DEFAULT_MAX_DEPTH } from '../src/ai/search';

const { values } = parseArgs({
  options: {
    games: { type: 'string', default: '20' },
    'stop-at': { type: 'string', default: '2048' },
    seed: { type: 'string', default: '1' },
    'max-depth': { type: 'string', default: String(DEFAULT_MAX_DEPTH) },
  },
});

const games = Number(values.games);
const stopAt = Number(values['stop-at']);
const firstSeed = Number(values.seed);
const maxDepth = Number(values['max-depth']);

let reached = 0;
let totalMs = 0;
let totalMoves = 0;
for (let i = 0; i < games; i++) {
  const seed = firstSeed + i;
  const r = playGame({ seed, stopAt: stopAt || undefined, maxDepth });
  if (r.maxTile >= stopAt) reached++;
  totalMs += r.msPerMove * r.moves;
  totalMoves += r.moves;
  console.log(
    `seed ${seed}: max ${r.maxTile}, score ${r.score}, moves ${r.moves}, ${r.msPerMove.toFixed(1)} ms/move`,
  );
}
console.log(`reached ${stopAt}: ${reached}/${games}, avg ${(totalMs / Math.max(1, totalMoves)).toFixed(1)} ms/move`);
