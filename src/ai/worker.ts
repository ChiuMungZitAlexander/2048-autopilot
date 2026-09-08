/** Web Worker entry: answers `{ id, grid, algorithm }` with `{ id, dir }`. */
import { DEFAULT_ALGORITHM, chooseMove, fromGrid, isAlgorithm, type Algorithm, type Dir } from './index';

export interface WorkerRequest {
  id: number;
  grid: number[][];
  /** Defaults to expectimax. */
  algorithm?: Algorithm;
}

export interface WorkerResponse {
  id: number;
  dir?: Dir | null;
  error?: string;
}

export function handleRequest(req: WorkerRequest): WorkerResponse {
  try {
    const algorithm = req.algorithm ?? DEFAULT_ALGORITHM;
    if (!isAlgorithm(algorithm)) return { id: req.id, error: `unknown algorithm: ${String(algorithm)}` };
    return { id: req.id, dir: chooseMove(fromGrid(req.grid), algorithm) };
  } catch (e) {
    return { id: req.id, error: e instanceof Error ? e.message : String(e) };
  }
}

const scope = globalThis as unknown as {
  importScripts?: unknown;
  onmessage: ((e: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(msg: WorkerResponse): void;
};
if (typeof scope.importScripts === 'function') {
  scope.onmessage = (e) => scope.postMessage(handleRequest(e.data));
}
