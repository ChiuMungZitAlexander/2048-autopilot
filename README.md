# 2048 Autopilot

**English** · [简体中文](README.zh-CN.md)

One-click autopilot for 2048 on [play2048.co](https://play2048.co) and [2048.org](https://www.2048.org). Open the game, click once, pick an algorithm and watch it play — no install, no command line.

![2048 Autopilot playing on play2048.co](assets/demo.gif)

## Install

Go to the **[install page](https://chiumungzitalexander.github.io/2048-autopilot/)** and pick one:

| | Bookmarklet | Userscript |
| --- | --- | --- |
| Setup | Drag a button to your bookmarks bar | Needs [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/) |
| Opening the panel | Click the bookmark on the game page | Appears by itself on the game page |
| Good for | Trying it out | Using it often |

The bookmarklet has to live on the install page because GitHub strips `javascript:` links from READMEs.
The userscript can be installed directly: [2048-autopilot.user.js](https://chiumungzitalexander.github.io/2048-autopilot/2048-autopilot.user.js).

> **Status:** the bookmarklet has been tested on play2048.co and 2048.org in desktop Chrome. The userscript has **not yet been tested** in Tampermonkey or Violentmonkey — if it doesn't work for you, use the bookmarklet and please [open an issue](https://github.com/ChiuMungZitAlexander/2048-autopilot/issues).

## Usage

1. Open [play2048.co](https://play2048.co) or [2048.org](https://www.2048.org).
2. Click the bookmark. A panel appears in the bottom-right corner; **nothing moves yet**.
3. Pick an algorithm and a speed, then press **Start**.

| Control | What it does |
| --- | --- |
| **Algorithm** | Which AI picks the moves (see below). You can switch while it plays; the next move uses the new one. |
| **Start / Pause** | Starts or pauses. Clicking the bookmark again while it plays also pauses; it never starts it. |
| **Step** | Plays a single move with the current algorithm, so you can follow its choices one at a time. On play2048.co the first Step after opening the panel is a plain move (left, or the next direction that works): the site only shows its board after a move. |
| **Fast / Normal / Slow** | Delay between moves: none / 120 ms / 400 ms. |
| **×** | Removes the panel and stops. Click the bookmark again (bookmarklet) or reload the page (userscript) to bring it back. |

- The panel shows the best tile, the score and the moves. When a game ends it shows that game's algorithm, best tile, score and moves, so you can compare algorithms.
- Your algorithm and speed are remembered (in the site's local storage) for next time.
- At 2048 it presses **Keep going** and aims for higher tiles.
- It never uses power-ups (undo, swap, remove), and it never starts a new game for you.
- If you play a move yourself, it simply continues from the new board.

## Algorithms

| Algorithm | How it picks a move | Reached 2048 (simulation) | Thinking per move |
| --- | --- | --- | --- |
| Corner rule | Down if that moves anything, else left, else right; up only when forced | 0 of 20 (best tiles 128–512) | ~0 ms |
| Monte Carlo | For each direction, plays 200 random games to the end and keeps the best average score | 8 of 10 | ~4 ms |
| Minimax (worst-case tiles) | Looks 2–4 rounds ahead, assuming every new tile lands where it hurts most | 10 of 10 | ~9 ms |
| **Expectimax (standard)** — default | Looks 3–4 rounds ahead, averaging over new tiles (a 2 with 90 %, a 4 with 10 %) | 20 of 20 | ~13 ms |
| Expectimax (deep) | The same, up to 6 rounds ahead | 5 of 5 | ~54 ms |

Minimax and both Expectimax settings score the boards they reach with one board evaluation (empty cells, merges, monotonic rows, tile sizes; weights from [nneonneo/2048-ai](https://github.com/nneonneo/2048-ai)). Monte Carlo uses no evaluation: it compares the game scores of its random games.
Numbers come from headless games (`bun run sim --algo <name>`, seeds from 1, stopped at 2048), timed in Node on a laptop.
Played to the end, standard expectimax finished 6 games with a best tile of **16384** (4 games) and **8192** (2 games).
These are small samples, so expect some variation.

On the real sites, standard expectimax at **Fast** reached 2048 on 2048.org in about 13 seconds, pressed *Keep going* and played on.

## How it works

- **play2048.co** draws the board on a `<canvas>` inside a Web Worker, so the board is not in the page's HTML. The autopilot listens to the messages the page sends to that worker — each one carries the full board — and presses arrow keys by dispatching `keydown` events.
- **2048.org** runs the original open-source game, which saves the board to `localStorage` after every move. The autopilot reads that save and sends `keydown` events with the key codes the game expects.

The AI works on a compact 64-bit board with precomputed row tables, and runs in its own Web Worker so the page stays smooth; if the browser won't create one, it runs on the page instead.

All of it runs in your browser. The autopilot makes no network requests and collects no data.

## FAQ

**I clicked the bookmark and nothing moves.**
That's on purpose: the bookmark only opens the panel. Pick an algorithm and press **Start** (or **Step**).

**It starts playing as soon as I click the bookmark / the panel shows no version.**
That bookmark is an old copy: a bookmarklet keeps the code from the day you dragged it and doesn't update. The panel shows its version next to the title (v0.2.1 and later; the first version without auto-start is v0.2.0). Delete the old bookmark and drag the button from the [install page](https://chiumungzitalexander.github.io/2048-autopilot/) again.

**It stopped working / says "The page is not responding".**
The site probably changed its code. Everything site-specific lives in [`src/adapter/`](src/adapter/) — please [open an issue](https://github.com/ChiuMungZitAlexander/2048-autopilot/issues).

**It says "Couldn't read the board".**
Make sure a game is in progress — not the game-over screen or an open dialog — then press **Start**.

**On 2048.org the move count starts at 0 in the middle of a game.**
2048.org doesn't save a move count, so the panel counts the moves it sees from the moment it was opened (and restarts at 0 for a new game).

**Does it work on other 2048 sites or the mobile app?**
Only `https://play2048.co` and `https://2048.org` in a desktop browser. It has been tested in Chrome; Firefox, Safari and mobile browsers have not been tested.

**Will my "Best" score change?**
Yes. The sites record the autopilot's games like any other, so your Best score will show what the autopilot reached.

## Development

```bash
bun install
bun run test      # unit tests (vitest)
bun run sim --games 20 --stop-at 2048                  # headless games, expectimax; also --seed, --max-depth
bun run sim --games 10 --stop-at 2048 --algo minimax   # any panel algorithm
bun run build     # dist/site/ (install page + userscript) and dist/bookmarklet.txt
bun run typecheck
```

| Path | What's there |
| --- | --- |
| `src/ai/` | Board, heuristic, expectimax search, the other algorithms (`algorithms.ts`), simulator, worker entry. No browser APIs. |
| `src/adapter/` | One file per site (`play2048.ts`, `org2048.ts`): reading the board and pressing keys. `types.ts` is what they share. |
| `src/controller.ts` | The play loop: think, press, wait for the page, repeat; plus Step and the end-of-game summary. |
| `src/ui/panel.ts` | The corner panel (Shadow DOM). |
| `src/settings.ts` | Remembering the algorithm and speed. |
| `src/main.ts` | Wires everything together for the bookmarklet and the userscript. |
| `site/index.html` | Install page template. |

**Publishing the install page:** in the repository's *Settings → Pages*, set *Source* to **GitHub Actions**. Every push to `main` then runs the tests, builds, and deploys `dist/site/` ([workflow](.github/workflows/pages.yml)). The repository URL is set in `package.json` (`homepage`, `repository.url`).

**The demo GIF** is recorded by [`scripts/record-gif.mjs`](scripts/record-gif.mjs) (`bun run build && node scripts/record-gif.mjs`): it opens play2048.co in headless Chrome, runs the built bookmarklet, captures every frame and encodes a 15 fps GIF with ffmpeg.

## Credits

The board evaluation follows the heuristic and weights of [nneonneo/2048-ai](https://github.com/nneonneo/2048-ai) (MIT); its license notice is in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Disclaimer

Not affiliated with play2048.co, 2048.org or Gabriele Cirulli. Made for fun.

## License

[MIT](LICENSE)
