/**
 * Runs the AI in a Blob-URL Web Worker so the page stays responsive, and
 * falls back to computing on the main thread if a worker cannot be used.
 */
import { DEFAULT_ALGORITHM, chooseMove, fromGrid, type Algorithm, type Dir } from './ai/index';
import type { WorkerResponse } from './ai/worker';

export interface Engine {
  /** The move `algorithm` (expectimax by default) picks for `grid[y][x]`. */
  bestMove(grid: number[][], algorithm?: Algorithm): Promise<Dir | null>;
  dispose(): void;
}

interface Pending {
  grid: number[][];
  algorithm: Algorithm;
  resolve(dir: Dir | null): void;
  reject(err: Error): void;
}

function computeInThread(grid: number[][], algorithm: Algorithm): Promise<Dir | null> {
  return new Promise((resolve, reject) => {
    try {
      resolve(chooseMove(fromGrid(grid), algorithm));
    } catch (e) {
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
}

export function createEngine(workerSource: string | null): Engine {
  let worker: Worker | null = null;
  let url: string | null = null;
  const pending = new Map<number, Pending>();
  let nextId = 1;

  function fallBack(): void {
    worker?.terminate();
    worker = null;
    for (const [id, p] of pending) {
      pending.delete(id);
      computeInThread(p.grid, p.algorithm).then(p.resolve, p.reject);
    }
  }

  if (workerSource && typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined') {
    try {
      url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
      worker = new Worker(url);
      worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
        const p = pending.get(e.data.id);
        if (!p) return;
        pending.delete(e.data.id);
        if (e.data.error !== undefined) p.reject(new Error(e.data.error));
        else p.resolve(e.data.dir ?? null);
      };
      worker.onerror = (e) => {
        e.preventDefault?.();
        fallBack();
      };
    } catch {
      worker = null;
    }
  }

  return {
    bestMove(grid, algorithm = DEFAULT_ALGORITHM) {
      if (!worker) return computeInThread(grid, algorithm);
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { grid, algorithm, resolve, reject });
        worker!.postMessage({ id, grid, algorithm });
      });
    },
    dispose() {
      worker?.terminate();
      worker = null;
      if (url) URL.revokeObjectURL(url);
    },
  };
}
