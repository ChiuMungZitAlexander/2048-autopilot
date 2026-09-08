/**
 * Runs the AI in a Blob-URL Web Worker so the page stays responsive, and
 * falls back to computing on the main thread if a worker cannot be used.
 */
import { bestMove, fromGrid, type Dir } from './ai/index';
import type { WorkerResponse } from './ai/worker';

export interface Engine {
  bestMove(grid: number[][]): Promise<Dir | null>;
  dispose(): void;
}

interface Pending {
  grid: number[][];
  resolve(dir: Dir | null): void;
  reject(err: Error): void;
}

function computeInThread(grid: number[][]): Promise<Dir | null> {
  return new Promise((resolve, reject) => {
    try {
      resolve(bestMove(fromGrid(grid)));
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
      computeInThread(p.grid).then(p.resolve, p.reject);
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
    bestMove(grid) {
      if (!worker) return computeInThread(grid);
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { grid, resolve, reject });
        worker!.postMessage({ id, grid });
      });
    },
    dispose() {
      worker?.terminate();
      worker = null;
      if (url) URL.revokeObjectURL(url);
    },
  };
}
