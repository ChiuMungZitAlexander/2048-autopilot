import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Dir } from '../src/ai/board';
import { classifyState, type GameSnapshot } from '../src/adapter/play2048';
import type { Algorithm } from '../src/ai/algorithms';
import { createController, type ControllerView } from '../src/controller';

const GRID = [
  [2, 0, 0, 0],
  [0, 0, 0, 0],
  [0, 0, 0, 0],
  [0, 0, 0, 2],
];

function snap(moveCount: number, state = 'playing', grid = GRID, score = 0): GameSnapshot {
  return { grid, state, score, moveCount };
}

function setup(opts: { moves?: Array<Dir | null>; continueResults?: boolean[] } = {}) {
  const moves = [...(opts.moves ?? [])];
  const engine = { bestMove: vi.fn(async (_grid: number[][], _algorithm: Algorithm) => (moves.length ? moves.shift()! : 'left') as Dir | null), dispose: vi.fn() };
  const pressed: Dir[] = [];
  const continueResults = [...(opts.continueResults ?? [true])];
  const deps = {
    engine,
    pressKey: vi.fn((d: Dir) => void pressed.push(d)),
    requestSnapshot: vi.fn(),
    clickContinue: vi.fn(() => (continueResults.length ? continueResults.shift()! : true)),
    classify: vi.fn(classifyState),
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
    expect(engine.bestMove).toHaveBeenCalledWith(GRID, 'expectimax');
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

  test('asks the engine with the chosen algorithm; a change applies from the next move', async () => {
    const { c, engine } = setup({ moves: ['up', 'left'] });
    expect(c.view().algorithm).toBe('expectimax');
    c.setAlgorithm('minimax');
    c.onSnapshot(snap(5));
    c.start();
    await tick();
    expect(engine.bestMove).toHaveBeenLastCalledWith(GRID, 'minimax');
    c.setAlgorithm('rule');
    c.onSnapshot(snap(6));
    await tick(200);
    expect(engine.bestMove).toHaveBeenLastCalledWith(GRID, 'rule');
    expect(c.view().algorithm).toBe('rule');
  });

  test('step makes exactly one move, then stops', async () => {
    const { c, pressed } = setup({ moves: ['up', 'left'] });
    c.onSnapshot(snap(5));
    c.step();
    await tick();
    expect(pressed).toEqual(['up']);
    c.onSnapshot(snap(6));
    await tick(5000);
    expect(pressed).toEqual(['up']);
    expect(c.view()).toMatchObject({ running: false, status: 'paused' });
  });

  test('step does nothing while running', async () => {
    const { c, pressed } = setup({ moves: ['up', 'left'] });
    c.onSnapshot(snap(5));
    c.start();
    await tick();
    c.step();
    await tick();
    expect(pressed).toEqual(['up']);
    expect(c.view().running).toBe(true);
  });

  test('when a game ends, the view keeps its summary: algorithm, best tile, score, moves', async () => {
    const { c } = setup();
    const board = [[2, 0, 0, 0], [0, 512, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    c.setAlgorithm('minimax');
    c.onSnapshot(snap(321, 'gameOver', board, 6789));
    c.start();
    await tick();
    expect(c.view()).toMatchObject({
      status: 'game-over',
      lastGame: { algorithm: 'minimax', maxTile: 512, score: 6789, moves: 321 },
    });
  });

  test('starting again clears the last game summary', async () => {
    const { c } = setup({ moves: [null, 'up'] });
    c.onSnapshot(snap(9, 'playing', GRID, 100));
    c.start();
    await tick();
    expect(c.view().lastGame).toMatchObject({ score: 100, moves: 9 });
    c.onSnapshot(snap(0, 'fresh'));
    c.start();
    expect(c.view().lastGame).toBeNull();
  });

  test("reads the game state through the adapter's classify", async () => {
    const { c, deps, pressed } = setup();
    deps.classify.mockImplementation((s: string) => (s === 'done' ? 'over' : 'playable'));
    c.onSnapshot(snap(5, 'done'));
    c.start();
    await tick();
    expect(pressed).toEqual([]);
    expect(c.view().status).toBe('game-over');
  });

  test('shows the score', () => {
    const { c } = setup();
    c.onSnapshot(snap(5, 'playing', GRID, 1234));
    expect(c.view().score).toBe(1234);
  });

  test('a board delivered synchronously by requestSnapshot is used without probing (2048.org)', async () => {
    const { c, deps, pressed } = setup({ moves: ['up'] });
    deps.requestSnapshot.mockImplementation(() => c.onSnapshot(snap(5)));
    c.step();
    await tick();
    expect(pressed).toEqual(['up']);
  });

  test('a probe move answered synchronously stops the probing', async () => {
    const { c, deps, pressed } = setup({ moves: ['down'] });
    deps.pressKey.mockImplementation((d: Dir) => {
      pressed.push(d);
      c.onSnapshot(snap(pressed.length));
    });
    c.start();
    await tick(600);
    expect(pressed.slice(0, 2)).toEqual(['left', 'down']);
  });

  test('a first Step that had to probe for the board stops there: the probe was its one move (play2048.co)', async () => {
    const { c, deps, pressed, engine } = setup({ moves: ['down'] });
    // play2048.co only reports the board after a move, a moment later.
    deps.pressKey.mockImplementation((d: Dir) => {
      pressed.push(d);
      setTimeout(() => c.onSnapshot(snap(1)), 20);
    });
    c.step();
    await tick(3000);
    expect(pressed).toEqual(['left']);
    expect(engine.bestMove).not.toHaveBeenCalled();
    expect(c.view()).toMatchObject({ running: false, status: 'paused' });
  });

  test('a first Step whose probe is answered synchronously is one move too', async () => {
    const { c, deps, pressed } = setup({ moves: ['down'] });
    deps.pressKey.mockImplementation((d: Dir) => {
      pressed.push(d);
      c.onSnapshot(snap(pressed.length));
    });
    c.step();
    await tick(3000);
    expect(pressed).toEqual(['left']);
    expect(c.view()).toMatchObject({ running: false, status: 'paused' });
  });
});
