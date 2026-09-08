/**
 * The autoplay loop: read the latest board, ask the engine, press the key,
 * wait for the page to report the new board, repeat.
 */
import { fromGrid, type Dir } from './ai/board';
import { classifyState, type GameSnapshot } from './adapter/play2048';
import type { Engine } from './engine';

export type Speed = 'fast' | 'normal' | 'slow';
export const SPEED_DELAY_MS: Record<Speed, number> = { fast: 0, normal: 120, slow: 400 };

export type Status =
  | 'idle'
  | 'waiting'
  | 'running'
  | 'paused'
  | 'stuck'
  | 'no-board'
  | 'game-over'
  | 'tile-too-big';

export interface ControllerView {
  running: boolean;
  status: Status;
  speed: Speed;
  maxTile: number;
  /** The game's own move count (resets when a new game starts). */
  moves: number;
}

export interface ControllerDeps {
  engine: Pick<Engine, 'bestMove'>;
  pressKey(dir: Dir): void;
  requestSnapshot(): void;
  clickContinue(): boolean;
  onChange(view: ControllerView): void;
  /** How long to wait for the page to answer a key press. */
  timeoutMs?: number;
}

export interface Controller {
  onSnapshot(s: GameSnapshot): void;
  start(): void;
  pause(): void;
  toggle(): void;
  setSpeed(s: Speed): void;
  view(): ControllerView;
}

const PROBE_ORDER: Dir[] = ['left', 'up', 'right', 'down'];
const CONTINUE_RETRY_MS = 300;
/** Unrecognised game states are waited out this many `timeoutMs` periods before giving up. */
const UNKNOWN_STATE_WAITS = 3;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function gridMax(grid: number[][]): number {
  let best = 0;
  for (const row of grid) for (const v of row) best = Math.max(best, v);
  return best;
}

export function createController(deps: ControllerDeps): Controller {
  const timeoutMs = deps.timeoutMs ?? 1500;
  const probeWaitMs = Math.min(timeoutMs, 500);

  const view: ControllerView = { running: false, status: 'idle', speed: 'normal', maxTile: 0, moves: 0 };
  let latest: GameSnapshot | null = null;
  let seq = 0; // number of snapshots received
  let runToken = 0;
  let waiters: Array<() => void> = [];
  // Snapshot seq for which the win dialog is known to be dismissed. Kept across
  // runs: "Keep Going" does not make the page send a new board.
  let continuedSeq = -1;

  function emit(patch: Partial<ControllerView>): void {
    Object.assign(view, patch);
    deps.onChange({ ...view });
  }

  /** Resolve true when a snapshot newer than `afterSeq` arrives, false on timeout. */
  function waitForSnapshot(afterSeq: number, ms: number): Promise<boolean> {
    if (seq > afterSeq) return Promise.resolve(true);
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        waiters = waiters.filter((w) => w !== wake);
        resolve(false);
      }, ms);
      const wake = () => {
        clearTimeout(timer);
        resolve(true);
      };
      waiters.push(wake);
    });
  }

  function stop(status: Status): void {
    runToken++;
    emit({ running: false, status });
  }

  async function run(token: number): Promise<void> {
    const live = () => token === runToken;
    let continueAttempts = 0;
    let unknownWaits = 0;

    while (live()) {
      // 1. Get a board. With none yet, nudge the page, then probe with moves.
      if (!latest) {
        deps.requestSnapshot();
        let got = await waitForSnapshot(seq, probeWaitMs);
        for (const dir of PROBE_ORDER) {
          if (got || !live()) break;
          deps.pressKey(dir);
          got = await waitForSnapshot(seq, probeWaitMs);
        }
        if (!live()) return;
        if (!got) return stop('no-board');
        continue;
      }

      const snap = latest;
      const snapSeq = seq;
      let kind = classifyState(snap.state);
      if (kind === 'won' && continuedSeq === snapSeq) kind = 'playable';

      if (kind !== 'won') continueAttempts = 0;
      if (kind !== 'unknown') unknownWaits = 0;

      if (kind === 'over') return stop('game-over');
      if (kind === 'busy' || kind === 'unknown') {
        emit({ status: 'waiting' });
        const got = await waitForSnapshot(snapSeq, timeoutMs);
        if (!live()) return;
        // A state we don't know may mean the site changed: say so instead of waiting forever.
        if (!got && kind === 'unknown' && ++unknownWaits >= UNKNOWN_STATE_WAITS) return stop('stuck');
        continue;
      }
      if (kind === 'won') {
        if (deps.clickContinue()) {
          continuedSeq = snapSeq;
          await sleep(CONTINUE_RETRY_MS);
          continue;
        }
        // The dialog shows up a moment after the winning move. If it never does,
        // the player already dismissed it: just play on.
        if (++continueAttempts * CONTINUE_RETRY_MS < timeoutMs) {
          await sleep(CONTINUE_RETRY_MS);
          continue;
        }
        continuedSeq = snapSeq;
        continue;
      }

      // 2. Think.
      try {
        fromGrid(snap.grid);
      } catch {
        return stop('tile-too-big');
      }
      emit({ status: 'running' });
      let dir: Dir | null;
      try {
        dir = await deps.engine.bestMove(snap.grid);
      } catch {
        if (live()) stop('stuck');
        return;
      }
      if (!live()) return;
      if (seq !== snapSeq) continue; // the board changed while thinking
      if (!dir) return stop('game-over');

      // 3. Press, and wait for the page to report the new board.
      deps.pressKey(dir);
      let got = await waitForSnapshot(snapSeq, timeoutMs);
      if (!live()) return;
      if (!got) {
        deps.pressKey(dir);
        got = await waitForSnapshot(snapSeq, timeoutMs);
        if (!live()) return;
        if (!got) return stop('stuck');
      }

      const delay = SPEED_DELAY_MS[view.speed];
      if (delay > 0) await sleep(delay);
    }
  }

  const controller: Controller = {
    onSnapshot(s) {
      latest = s;
      seq++;
      const wake = waiters;
      waiters = [];
      wake.forEach((w) => w());
      emit({ maxTile: gridMax(s.grid), moves: s.moveCount });
    },
    start() {
      if (view.running) return;
      const token = ++runToken;
      emit({ running: true, status: latest ? 'running' : 'waiting' });
      void run(token);
    },
    pause() {
      if (!view.running) return;
      stop('paused');
    },
    toggle() {
      if (view.running) controller.pause();
      else controller.start();
    },
    setSpeed(speed) {
      emit({ speed });
    },
    view: () => ({ ...view }),
  };
  return controller;
}
