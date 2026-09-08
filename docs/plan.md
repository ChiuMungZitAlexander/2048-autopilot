# 2048-autopilot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A one-click autoplayer for play2048.co, shipped as a bookmarklet and a userscript, with an install page, bilingual README and a demo GIF.

**Architecture:** A browser-free expectimax AI (`src/ai`) on 16-bit-row lookup tables; a site adapter (`src/adapter/play2048.ts`) that reads the board by intercepting the page's `update` messages to its render worker and moves by dispatching `keydown`; a controller loop; a Shadow-DOM panel. esbuild emits the userscript, the bookmarklet and a static install page into `dist/site/`, deployed to GitHub Pages by Actions.

**Tech Stack:** TypeScript 5, esbuild, vitest (+ jsdom for DOM tests), tsx for scripts, Node 24, ffmpeg for the GIF.

**Spec:** `docs/design.md`

## Global Constraints

- Only `https://play2048.co/*` is supported; anywhere else the bookmarklet shows a message and does nothing else.
- No network requests from the injected code. No use of powerups (undo/swap/remove), never press "New Game".
- The AI never runs on the page's main thread when a Blob worker can be created; fallback to main thread only if that fails.
- Acceptance: `bun run sim --games 20 --stop-at 2048` reaches 2048 in ≥ 18/20 games with average ≤ 100 ms per move.
- Repository URL lives only in `package.json` (`repository.url`, `homepage`); build reads it. Homepage: `https://chiumungzitalexander.github.io/2048-autopilot/`.
- License MIT. README credits nneonneo/2048-ai for the heuristic.
- Commits only with the user's OK (none are listed per task).

## Review Focus

1. Bookmarklet clicked on a non-play2048.co page → visible message, no hook installed. (Task 5 test `isSupportedPage`.)
2. Bookmarklet clicked twice → second click toggles run/pause; no second hook or panel. (Task 5 test `boot twice`.)
3. A key press that produces no update (focus in an ad iframe, a modal, the first-visit tutorial) → retry once, then pause with status `stuck`; never spin. (Task 4 test.)
4. The user plays by hand while paused, or while running → paused: nothing pressed; running: the latest snapshot wins. (Task 4 tests.)
5. The page recreates its render worker (seen: `destroy` → `init`) → the prototype hook still sees updates from the new worker. (Task 3 test with a fake `Worker`.)

---

### Task 1: Scaffold and board core

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `LICENSE`
- Create: `src/ai/board.ts`
- Test: `tests/ai/board.test.ts`

**Interfaces:**
- Produces:
  - `type Rows = [number, number, number, number]` — row y; cell x stored at bits `4*x` as exponent (0 empty, 1 → 2, … 15 → 32768).
  - `const DIRS = ['up','right','down','left'] as const; type Dir = typeof DIRS[number]`
  - `fromGrid(grid: number[][]): Rows` — `grid[y][x]` tile value, 0 empty; throws `RangeError` for values > 32768 or not a power of two.
  - `toGrid(rows: Rows): number[][]`
  - `move(rows: Rows, dir: Dir): { rows: Rows; gained: number; moved: boolean }`
  - `emptyCells(rows: Rows): number[]` (index `y*4+x`), `setCell(rows: Rows, index: number, exp: number): Rows`, `maxTile(rows: Rows): number`
  - Internal tables (exported for `search.ts`): `ROW_LEFT`, `ROW_RIGHT: Uint16Array(65536)`, `ROW_GAIN: Uint32Array(65536)`, `transpose(rows: Rows): Rows`.

- [ ] **Step 1:** `package.json` scripts: `build` → `tsx scripts/build.ts`, `test` → `vitest run`, `sim` → `tsx scripts/sim.ts`. devDeps: typescript, esbuild, vitest, jsdom, tsx. `bun install`.
- [ ] **Step 2: Write failing tests** in `tests/ai/board.test.ts`:
  - `fromGrid/toGrid round-trip` on `[[2,0,0,4],[0,8,0,0],[0,0,16,0],[32768,0,0,2]]`.
  - `move left merges once per pair`: row `[2,2,2,2]` → `[4,4,0,0]`, gained 8; `[2,2,4,0]` → `[4,4,0,0]`, gained 4; `[4,0,4,8]` → `[8,8,0,0]`, gained 8.
  - `move right/up/down` mirror the same cases on the matching axis.
  - `moved is false` when nothing changes (`[2,4,8,16]` left).
  - `fromGrid rejects 65536 and 3` with `RangeError`.
- [ ] **Step 3:** Run `bunx vitest run tests/ai/board.test.ts` → FAIL (module missing).
- [ ] **Step 4:** Implement `src/ai/board.ts`. Tables built once at module load by sliding each of the 65536 rows left; right = reverse(left(reverse(row))); up/down = transpose → left/right → transpose.
- [ ] **Step 5:** Run → PASS.

### Task 2: Heuristic, search, simulator

**Files:**
- Create: `src/ai/heuristic.ts`, `src/ai/search.ts`, `src/ai/sim.ts`, `src/ai/index.ts`, `scripts/sim.ts`
- Test: `tests/ai/search.test.ts`

**Interfaces:**
- Consumes: Task 1 board API.
- Produces:
  - `scoreRows(rows: Rows): number` — sum of per-row table value over rows and `transpose(rows)`.
  - `bestMove(rows: Rows, opts?: { maxDepth?: number }): Dir | null` — null when no move changes the board.
  - `playGame(opts: { seed: number; stopAt?: number; maxDepth?: number }): { maxTile: number; score: number; moves: number; msPerMove: number }`
  - `src/ai/index.ts` re-exports `bestMove`, `fromGrid`, `toGrid`, `Dir`, `DIRS`, `Rows`.

- [ ] **Step 1: Write failing tests:**
  - `returns null on a dead board` (`[[2,4,2,4],[4,2,4,2],[2,4,2,4],[4,2,4,2]]`).
  - `returns the only legal move` (board where only `left` changes anything).
  - `playGame is deterministic for a seed` (two runs, seed 1, `stopAt: 256`, equal results).
  - `reaches 512 from seed 1` (`stopAt: 512`, expect `maxTile >= 512`).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Heuristic per row (nneonneo/2048-ai weights as the starting point): lost penalty 200000, monotonicity power 4 weight 47, sum power 3.5 weight 11, merges weight 700, empty weight 270; precompute into `Float64Array(65536)`. Search: expectimax, depth limit `max(3, distinctTiles - 2)` capped by `maxDepth` (default chosen in Step 5), chance nodes spawn 2 (p 0.9) / 4 (p 0.1) in each empty cell, prune when cumulative probability < 1e-4, transposition table keyed by the 64-bit board (two 32-bit halves in typed arrays) storing value + depth, reset per `bestMove` call. RNG in `sim.ts`: mulberry32(seed); game starts with two spawned tiles.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** `scripts/sim.ts` parses `--games N --stop-at T --seed S --max-depth D`, prints one line per game and a summary (`reached T: k/N`, `avg ms/move`). Tune the default `maxDepth` and, if needed, weights until the Global Constraints acceptance holds. Run in parallel shells with different `--seed` offsets to save time.

### Task 3: play2048.co adapter

**Files:**
- Create: `src/adapter/play2048.ts`
- Test: `tests/adapter/play2048.test.ts`, `tests/fixtures/update-message.json` (from the recorded message in design.md research)

**Interfaces:**
- Consumes: `Dir`.
- Produces:
  - `interface GameSnapshot { grid: number[][]; state: string; score: number; moveCount: number }`
  - `parseUpdateMessage(msg: unknown): GameSnapshot | null` — accepts only `{type:'call', call:'update', args:[{board, state, score, moveCount}]}`; `grid[y][x] = board[y][x]?.value ?? 0`.
  - `classifyState(state: string): 'playable' | 'won' | 'over' | 'unknown'`
  - `installHook(onSnapshot: (s: GameSnapshot) => void): () => void` — wraps `Worker.prototype.postMessage`, calls through to the original, returns an uninstaller.
  - `pressKey(dir: Dir): void` — `window.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true }))` with `code` = `ArrowUp|ArrowRight|ArrowDown|ArrowLeft`.
  - `requestSnapshot(): void` — a non-move nudge that makes the page re-send `update` (Step 5 decides which; no-op if none exists).
  - `clickContinue(): boolean` — clicks the after-win "keep going" control; false if not found.

- [ ] **Step 1: Write failing tests:**
  - `parses the recorded update message` → grid `[[4,0,0,0],[4,0,0,0],[0,0,0,0],[2,0,2,0]]`, state `playing`, moveCount 2.
  - `ignores other messages` (`{type:'call',call:'destroy'}`, `{type:'addListener'}`, our own `{id, grid}`) → null.
  - `hook sees updates from workers created after install` — set `globalThis.Worker` to a fake class with a prototype `postMessage`, install, construct a new instance, post the fixture → callback called once, original `postMessage` still called.
  - `uninstall restores the original postMessage`.
  - `pressKey dispatches the arrow code on window` (jsdom, listener on window capture).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Live checks in the built-in browser on play2048.co** (inject the adapter bundle with `javascript_tool`): (a) grep the page bundle for the state enum values and fill `classifyState` (known: `playing`; `fresh` is playable); (b) find a `requestSnapshot` nudge (try `resize`, `visibilitychange`, `focus`) that yields an `update` without a move; (c) locate the win "keep going" control (start a game from a saved state if reachable, otherwise match by button text containing "keep" / "continue", case-insensitive). Record findings as comments next to the code.

### Task 4: Engine and controller loop

**Files:**
- Create: `src/ai/worker.ts`, `src/engine.ts`, `src/controller.ts`
- Test: `tests/controller.test.ts`

**Interfaces:**
- Consumes: `bestMove`, `fromGrid` (Task 2); `GameSnapshot`, `classifyState` (Task 3).
- Produces:
  - `src/ai/worker.ts`: worker entry; on `{ id: number, grid: number[][] }` posts `{ id, dir: Dir | null }`.
  - `createEngine(workerSource: string | null): { bestMove(grid: number[][]): Promise<Dir | null>; dispose(): void }` — Blob worker from `workerSource`; on any failure computes in-thread.
  - `type Speed = 'fast' | 'normal' | 'slow'` with extra delay after each move 0 / 120 / 400 ms.
  - `type Status = 'idle' | 'waiting' | 'running' | 'paused' | 'stuck' | 'game-over' | 'tile-too-big'`
  - `interface ControllerView { running: boolean; status: Status; speed: Speed; maxTile: number; moves: number }`
  - `createController(deps: { engine; pressKey(d: Dir): void; requestSnapshot(): void; clickContinue(): boolean; onChange(v: ControllerView): void; timeoutMs?: number }): { onSnapshot(s: GameSnapshot): void; start(): void; pause(): void; toggle(): void; setSpeed(s: Speed): void; view(): ControllerView }` — `timeoutMs` default 1500.

- [ ] **Step 1: Write failing tests** (fake engine returning a scripted `Dir`, vitest fake timers):
  - `presses the engine move after a playable snapshot`.
  - `waits for a newer moveCount before pressing again`.
  - `uses the latest snapshot when several arrive while thinking`.
  - `does not press while paused even if snapshots arrive`.
  - `stops with game-over when the state is over, or when the engine returns null`.
  - `clicks continue on won and keeps playing`.
  - `retries once then pauses with stuck when a press gets no update`.
  - `with no snapshot yet: requestSnapshot, then probes left, up, right, down until one arrives`.
  - `pauses with tile-too-big when fromGrid throws`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run → PASS.

### Task 5: Panel, entry points, build

**Files:**
- Create: `src/ui/panel.ts`, `src/main.ts`, `scripts/build.ts`, `site/index.html` (template), `.github/workflows/pages.yml`
- Test: `tests/main.test.ts`

**Interfaces:**
- Consumes: everything above.
- Produces:
  - `createPanel(handlers: { onToggle(): void; onSpeed(s: Speed): void; onClose(): void }): { render(v: ControllerView): void; destroy(): void }` — fixed bottom-right, Shadow DOM, labels in English with Chinese only in README.
  - `isSupportedPage(loc: { hostname: string }): boolean` — `play2048.co` only.
  - `boot(mode: 'bookmarklet' | 'userscript'): void` — guards on `window.__2048_autopilot__`; second call toggles. Bookmarklet: panel + start immediately. Userscript: hook at document-start, panel after `DOMContentLoaded`, starts paused.
  - Build outputs: `dist/site/index.html` (install page with draggable `javascript:` link and a userscript link), `dist/site/2048-autopilot.user.js` (header with `@name 2048 Autopilot`, `@match https://play2048.co/*`, `@run-at document-start`, `@grant none`, `@version` from package.json, `@downloadURL`/`@updateURL` = homepage + file name), `dist/bookmarklet.txt`. Worker code is bundled first and injected as a string via esbuild `define`. Build warns if the bookmarklet exceeds 64 KB.

- [ ] **Step 1: Write failing tests** (jsdom): `isSupportedPage` true for `play2048.co`, false for `example.com` and `next.play2048.co`; `boot on an unsupported page shows a message and installs no hook`; `boot twice toggles instead of adding a second panel`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** `bun run build`; check the three outputs exist and the userscript header is first.
- [ ] **Step 6: Live acceptance in the built-in browser:** open play2048.co, inject `dist/bookmarklet.txt`'s code, watch it play past 2048 and through "keep going"; click it again to pause; open `dist/site/index.html` via an artifact or local view to check the install page renders.

### Task 6: README, GIF, Pages

**Files:**
- Create: `README.md`, `README.zh-CN.md`, `assets/demo.gif`, `scripts/record-gif.md` (how the GIF was made)

- [ ] **Step 1:** Record: in the built-in browser, take screenshots of the board region every ~300 ms during a run to `/tmp`-equivalent scratch dir, then `ffmpeg -framerate 10 -i frame-%04d.png -vf "fps=10,scale=480:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse" assets/demo.gif`; keep it ≤ 5 MB and ≤ 20 s (speed `fast`, cut to the 1024 → 2048 stretch if needed).
- [ ] **Step 2:** `README.md` sections: title + one-line pitch, GIF, Install (bookmarklet via install page link; userscript via `.user.js` link), Usage (panel controls, speeds, what happens at 2048 / game over), How it works (board from render-worker messages, expectimax), FAQ (stopped working after a site update; other 2048 sites unsupported), Development (`bun install`, `bun run test`, `bun run sim`, `bun run build`), Credits (nneonneo/2048-ai heuristic), Disclaimer (not affiliated with play2048.co / Gabriele Cirulli; for fun), License. `README.zh-CN.md` is the same content in Chinese; each links to the other at the top.
- [ ] **Step 3:** Verify every link target in both READMEs exists (files) or matches `homepage` (URLs); `bun run test` and `bun run build` pass.
