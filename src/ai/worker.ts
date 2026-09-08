/** Web Worker entry: answers `{ id, grid }` with `{ id, dir }`. */
import { bestMove, fromGrid, type Dir } from './index';

export interface WorkerRequest {
  id: number;
  grid: number[][];
}

export interface WorkerResponse {
  id: number;
  dir?: Dir | null;
  error?: string;
}

export function handleRequest(req: WorkerRequest): WorkerResponse {
  try {
    return { id: req.id, dir: bestMove(fromGrid(req.grid)) };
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
