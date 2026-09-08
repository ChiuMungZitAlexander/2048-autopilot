import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Dir } from '../src/ai/board';
import type { GameSnapshot } from '../src/adapter/play2048';
import { createController, type ControllerView } from '../src/controller';

const GRID = [
  [2, 0, 0, 0],
  [0, 0, 0, 0],
  [0, 0, 0, 0],
  [0, 0, 0, 2],
];

function snap(moveCount: number, state = 'playing', grid = GRID): GameSnapshot {
  return { grid, state, score: 0, moveCount };
}

function setup(opts: { moves?: Array<Dir | null>; continueResults?: boolean[] } = {}) {
  const moves = [...(opts.moves ?? [])];
  const engine = { bestMove: vi.fn(async (_grid: number[][]) => (moves.length ? moves.shift()! : 'left') as Dir | null), dispose: vi.fn() };
  const pressed: Dir[] = [];
  const continueResults = [...(opts.continueResults ?? [true])];
  const deps = {
    engine,
    pressKey: vi.fn((d: Dir) => void pressed.push(d)),
    requestSnapshot: vi.fn(),
    clickContinue: vi.fn(() => (continueResults.length ? continueResults.shift()! : true)),
    onChange: vi.fn((_v: ControllerView) => {}),
    timeoutMs: 1000,
  };
  const c = createController(deps);
  return { c, deps, engine, pressed };
}

const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('controller', () => {
  test('presses the engine move after a playable snapshot', async () => {
    const { c, pressed, engine } = setup({ moves: ['up'] });
    c.onSnapshot(snap(5));
    c.start();
    await tick();
    expect(engine.bestMove).toHaveBeenCalledWith(GRID);
    expect(pressed).toEqual(['up']);
    expect(c.view()).toMatchObject({ running: true, status: 'running' });
  });

  test('waits for the next snapshot before pressing again', async () => {
    const { c, pressed } = setup({ moves: ['up', 'left'] });
    c.onSnapshot(snap(5));
    c.start();
    await tick(500);
    expect(pressed).toEqual(['up']);
    c.onSnapshot(snap(6));
    await tick(500);
    expect(pressed).toEqual(['up', 'left']);
  });

  test('uses the latest snapshot when several arrive while thinking', async () => {
    const { c, engine, pressed } = setup();
    let release!: (d: Dir) => void;
    engine.bestMove.mockImplementationOnce(() => new Promise<Dir | null>((r) => (release = r)));
    const newest = [
      [4, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 4],
    ];
    c.onSnapshot(snap(5));
    c.start();
    await tick();
    c.onSnapshot(snap(6));
    c.onSnapshot(snap(7, 'playing', newest));
    release('down');
    await tick();
    expect(engine.bestMove.mock.calls.map((call) => call[0])).toEqual([GRID, newest]);
    expect(pressed).toEqual(['left']);
  });

  test('does not press while paused even if snapshots arrive', async () => {
    const { c, pressed } = setup();
    c.onSnapshot(snap(5));
    await tick(2000);
    c.start();
    c.pause();
    c.onSnapshot(snap(6));
    await tick(5000);
    expect(pressed).toEqual([]);
    expect(c.view()).toMatchObject({ running: false, status: 'paused' });
  });

  test('stops with game-over when the state is over', async () => {
    const { c, pressed } = setup();
    c.onSnapshot(snap(5, 'gameOver'));
    c.start();
    await tick();
    expect(pressed).toEqual([]);
    expect(c.view()).toMatchObject({ running: false, status: 'game-over' });
  });

  test('stops with game-over when the engine finds no move', async () => {
    const { c, pressed } = setup({ moves: [null] });
    c.onSnapshot(snap(5));
    c.start();
    await tick();
    expect(pressed).toEqual([]);
    expect(c.view()).toMatchObject({ running: false, status: 'game-over' });
  });

  test('clicks continue on won and keeps playing', async () => {
    const { c, deps, pressed } = setup({ moves: ['right'], continueResults: [false, false, true] });
    c.onSnapshot(snap(5, 'gameWon'));
    c.start();
    await tick(1200);
    expect(deps.clickContinue).toHaveBeenCalledTimes(3);
    expect(pressed).toEqual(['right']);
  });

  test('retries once then pauses with stuck when a press gets no update', async () => {
    const { c, pressed } = setup({ moves: ['up'] });
    c.onSnapshot(snap(5));
    c.start();
    await tick(5000);
    expect(pressed).toEqual(['up', 'up']);
    expect(c.view()).toMatchObject({ running: false, status: 'stuck' });
  });

  test('with no snapshot yet: requests one, then probes left, up, right, down until one arrives', async () => {
    const { c, deps, pressed, engine } = setup({ moves: ['down'] });
    c.start();
    expect(c.view().status).toBe('waiting');
    await tick(1);
    expect(deps.requestSnapshot).toHaveBeenCalled();
    await tick(1200);
    expect(pressed.slice(0, 2)).toEqual(['left', 'up']);
    c.onSnapshot(snap(1));
    await tick(500);
    expect(engine.bestMove).toHaveBeenCalledTimes(1);
    expect(pressed).toEqual(['left', 'up', 'down']);
  });

  test('pauses with no-board when probing gets no update at all', async () => {
    const { c, pressed } = setup();
    c.start();
    await tick(10_000);
    expect(pressed).toEqual(['left', 'up', 'right', 'down']);
    expect(c.view()).toMatchObject({ running: false, status: 'no-board' });
  });

  test('plays on when won but no Keep Going button appears (dialog already dismissed)', async () => {
    const { c, pressed } = setup({ moves: ['up'], continueResults: [false, false, false, false, false, false, false, false] });
    c.onSnapshot(snap(5, 'gameWon'));
    c.start();
    await tick(1500);
    expect(pressed).toEqual(['up']);
  });

  test('pause and resume right after Keep Going keeps playing without waiting for a button', async () => {
    const { c, deps, pressed } = setup({ moves: ['right'], continueResults: [true, false, false, false, false, false] });
    c.onSnapshot(snap(5, 'gameWon'));
    c.start();
    await tick(50);
    expect(deps.clickContinue).toHaveBeenCalledTimes(1);
    c.pause();
    c.start();
    await tick(100);
    expect(pressed).toEqual(['right']);
    expect(deps.clickContinue).toHaveBeenCalledTimes(1);
  });

  test('waits while the player is choosing a power-up target', async () => {
    const { c, pressed } = setup();
    c.onSnapshot(snap(5, 'selecting'));
    c.start();
    await tick(20_000);
    expect(pressed).toEqual([]);
    expect(c.view()).toMatchObject({ running: true, status: 'waiting' });
  });

  test('pauses with stuck when the site reports a state it does not know', async () => {
    const { c, pressed } = setup();
    c.onSnapshot(snap(5, 'somethingNew'));
    c.start();
    await tick(5000);
    expect(pressed).toEqual([]);
    expect(c.view()).toMatchObject({ running: false, status: 'stuck' });
  });

  test('pauses with tile-too-big when a tile does not fit the AI board', async () => {
    const { c, pressed } = setup();
    c.onSnapshot(snap(5, 'playing', [[65536, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]));
    c.start();
    await tick();
    expect(pressed).toEqual([]);
    expect(c.view()).toMatchObject({ running: false, status: 'tile-too-big' });
  });

  test('shows the game\'s own move count, so it resets on a new game', () => {
    const { c } = setup();
    c.onSnapshot(snap(2748));
    expect(c.view().moves).toBe(2748);
    c.onSnapshot(snap(0, 'fresh'));
    expect(c.view().moves).toBe(0);
  });

  test('reports the largest tile and notifies on change', async () => {
    const { c, deps } = setup();
    c.onSnapshot(snap(5, 'playing', [[2, 0, 0, 0], [0, 512, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]));
    expect(c.view().maxTile).toBe(512);
    expect(deps.onChange).toHaveBeenCalled();
  });
});
