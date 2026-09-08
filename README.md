# 2048 Autopilot

**English** · [简体中文](README.zh-CN.md)

One-click autopilot for [play2048.co](https://play2048.co). Open the game, click once, and watch it play — no install, no command line.

![2048 Autopilot playing on play2048.co](assets/demo.gif)

## Install

Go to the **[install page](https://chiumungzitalexander.github.io/2048-autopilot/)** and pick one:

| | Bookmarklet | Userscript |
| --- | --- | --- |
| Setup | Drag a button to your bookmarks bar | Needs [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/) |
| Starting it | Click the bookmark on play2048.co | Press **Start** in the panel |
| Good for | Trying it out | Using it often |

The bookmarklet has to live on the install page because GitHub strips `javascript:` links from READMEs.
The userscript can be installed directly: [2048-autopilot.user.js](https://chiumungzitalexander.github.io/2048-autopilot/2048-autopilot.user.js).

> **Status:** the bookmarklet has been tested on play2048.co in a Chromium-based desktop browser. The userscript has **not yet been tested** in Tampermonkey or Violentmonkey — if it doesn't work for you, use the bookmarklet and please [open an issue](https://github.com/ChiuMungZitAlexander/2048-autopilot/issues).

## Usage

1. Open [play2048.co](https://play2048.co).
2. Click the bookmark (it starts right away), or press **Start** in the userscript's panel.
3. A panel in the bottom-right corner shows the best tile and the move count.

| Control | What it does |
| --- | --- |
| **Start / Pause** | Starts or pauses. Clicking the bookmark again does the same. |
| **Fast / Normal / Slow** | Delay between moves: none / 120 ms / 400 ms. |
| **×** | Removes the panel and stops the autopilot. Click the bookmark again (bookmarklet) or reload the page (userscript) to bring it back. |

- At 2048 it presses **Keep Going** and aims for higher tiles.
- When the game is over it stops and says so.
- It never uses power-ups (undo, swap, remove), and it never starts a new game for you.
- If you play a move yourself while it is running, it simply continues from the new board.

## How well does it play?

In headless simulation (`npm run sim`), with the default search depth:

- reached 2048 in **20 of 20** games (seeds 1–20), averaging about **13 ms per move**;
- played to the end, 6 games finished with a best tile of **16384** (4 games) and **8192** (2 games).

On the real site, two test runs both went past 2048 and reached 4096 before being paused by hand.
These are small samples, so expect some variation.

## How it works

play2048.co draws the board on a `<canvas>` inside a Web Worker, so the board is not in the page's HTML.
Instead, the autopilot listens to the messages the page sends to that worker — each one carries the full board — and presses arrow keys by dispatching `keydown` events, just like a keyboard would.

The moves come from an **expectimax** search (the player picks the best move; the game places a 2 or a 4 at random) over a compact 64-bit board with precomputed row tables. The search runs in its own Web Worker so the page stays smooth; if the browser won't create one, it runs on the page instead.

All of it runs in your browser. The autopilot makes no network requests and collects no data.

## FAQ

**It stopped working / says "The page is not responding".**
play2048.co probably changed its code. Everything site-specific lives in [`src/adapter/play2048.ts`](src/adapter/play2048.ts) — please [open an issue](https://github.com/ChiuMungZitAlexander/2048-autopilot/issues).

**It says "Couldn't read the board".**
Make sure a game is in progress — not the game-over screen or an open dialog — then press **Start**.

**Does it work on other 2048 sites or the mobile app?**
No. Only `https://play2048.co` in a desktop browser is supported. It has been tested in a Chromium-based browser; Firefox, Safari and mobile browsers have not been tested.

**Will my "Best" score change?**
Yes. The site records the autopilot's games like any other, so your Best score will show what the autopilot reached.

## Development

```bash
npm install
npm test          # unit tests (vitest)
npm run sim -- --games 20 --stop-at 2048   # headless games; also --seed, --max-depth
npm run build     # dist/site/ (install page + userscript) and dist/bookmarklet.txt
npm run typecheck
```

| Path | What's there |
| --- | --- |
| `src/ai/` | Board, heuristic, expectimax search, simulator, worker entry. No browser APIs. |
| `src/adapter/play2048.ts` | Reading the board and pressing keys on play2048.co. |
| `src/controller.ts` | The play loop: think, press, wait for the page, repeat. |
| `src/ui/panel.ts` | The corner panel (Shadow DOM). |
| `src/main.ts` | Wires everything together for the bookmarklet and the userscript. |
| `site/index.html` | Install page template. |

**Publishing the install page:** in the repository's *Settings → Pages*, set *Source* to **GitHub Actions**. Every push to `main` then runs the tests, builds, and deploys `dist/site/` ([workflow](.github/workflows/pages.yml)). The repository URL is set in `package.json` (`homepage`, `repository.url`).

How the demo GIF was made: [scripts/record-gif.md](scripts/record-gif.md).

## Credits

The board evaluation follows the heuristic and weights of [nneonneo/2048-ai](https://github.com/nneonneo/2048-ai) (MIT); its license notice is in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Disclaimer

Not affiliated with play2048.co or Gabriele Cirulli. Made for fun.

## License

[MIT](LICENSE)
