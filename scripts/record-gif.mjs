#!/usr/bin/env node
/**
 * Record assets/demo.gif: open play2048.co in headless Chrome, run the built
 * bookmarklet, capture every frame the page paints (DevTools screencast) and
 * encode a 15 fps GIF with ffmpeg.
 *
 *   bun run build && node scripts/record-gif.mjs
 *
 * The first seconds play at Normal speed in real time; then the panel switches
 * to Fast and the GIF fast-forwards to a little past the 2048 tile.
 * Needs Google Chrome (or CHROME_PATH) and ffmpeg on PATH. No package dependencies.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = process.argv[2] ?? 'assets/demo.gif';
const FPS = 15;
const VIEW = { width: 1024, height: 880 };
const CROP = { x: 352, y: 8, width: 672, height: 872 }; // title, board and the panel
const GIF_WIDTH = 440;
const NORMAL_SECONDS = 4; // real time at Normal speed
const FAST_SECONDS = 7; // fast-forward from the switch to Fast until past 2048
const HOLD_SECONDS = 1.5; // last frame
const PORT = 9399;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const work = mkdtempSync(join(tmpdir(), '2048-gif-'));
const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${join(work, 'profile')}`,
    `--window-size=${VIEW.width},${VIEW.height}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--lang=en-US',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

async function connect() {
  for (let i = 0; i < 50; i++) {
    try {
      const page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page');
      if (page) return new WebSocket(page.webSocketDebuggerUrl);
    } catch {}
    await sleep(200);
  }
  throw new Error('Chrome did not start');
}

const ws = await connect();
await new Promise((r) => (ws.onopen = r));
let nextId = 0;
const pending = new Map();
const handlers = {};
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id) pending.get(m.id)?.(m), pending.delete(m.id);
  else handlers[m.method]?.(m.params);
};
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const panel = (js) =>
  evaluate(`(() => { const root = document.querySelector('[data-2048-autopilot]').shadowRoot; ${js} })()`);

try {
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { ...VIEW, deviceScaleFactor: 1, mobile: false });
  const loaded = new Promise((r) => (handlers['Page.loadEventFired'] = r));
  await send('Page.navigate', { url: 'https://play2048.co/' });
  await loaded;
  await sleep(3000);
  // Close the first-visit "Welcome" tip, start a fresh game.
  await evaluate(`[...document.querySelectorAll('button')].find(b => /bg-near-black/.test(b.className) && /absolute/.test(b.className))?.click()`);
  await evaluate(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'New Game')?.click()`);
  await sleep(800);

  const href = readFileSync('dist/bookmarklet.txt', 'utf8').trim();
  await evaluate(decodeURIComponent(href.slice('javascript:'.length)));
  await panel(`root.querySelector('[data-speed="normal"]').click(); const s = root.querySelector('select'); s.value = 'expectimax'; s.dispatchEvent(new Event('change'));`);
  await sleep(500);

  const frames = [];
  handlers['Page.screencastFrame'] = (p) => {
    const file = join(work, `f${String(frames.length).padStart(5, '0')}.jpg`);
    writeFileSync(file, Buffer.from(p.data, 'base64'));
    frames.push({ file, t: p.metadata.timestamp });
    send('Page.screencastFrameAck', { sessionId: p.sessionId }).catch(() => {});
  };
  await send('Page.startScreencast', { format: 'jpeg', quality: 95, everyNthFrame: 1 });
  await sleep(700); // a moment of the ready panel
  const startAt = frames.length;
  await panel(`root.querySelector('.toggle').click()`);
  await sleep(NORMAL_SECONDS * 1000);
  const fastAt = frames.length;
  await panel(`root.querySelector('[data-speed="fast"]').click()`);
  for (let i = 0; i < 600; i++) {
    await sleep(500);
    const view = await evaluate('window.__2048_autopilot__.view()');
    if (view.maxTile >= 2048) break;
  }
  await sleep(2000); // Keep Going is clicked and play goes on
  await send('Page.stopScreencast');
  await sleep(300);
  console.log(`captured ${frames.length} frames`);

  // Output frames at FPS: real time up to the switch to Fast, then evenly spread.
  const pickAt = (t) => {
    let best = frames[0];
    for (const f of frames) if (f.t <= t) best = f;
    return best;
  };
  const out = [];
  const t0 = frames[Math.max(0, startAt - Math.round(0.6 * FPS))]?.t ?? frames[0].t;
  const tFast = frames[fastAt]?.t ?? frames.at(-1).t;
  for (let t = t0; t < tFast; t += 1 / FPS) out.push(pickAt(t));
  const fastFrames = FAST_SECONDS * FPS;
  const tEnd = frames.at(-1).t;
  for (let k = 0; k <= fastFrames; k++) out.push(pickAt(tFast + ((tEnd - tFast) * k) / fastFrames));

  const list = out.map((f) => `file '${f.file}'\nduration ${(1 / FPS).toFixed(6)}`).join('\n');
  writeFileSync(join(work, 'list.txt'), `${list}\nfile '${out.at(-1).file}'\n`);
  const crop = `crop=${CROP.width}:${CROP.height}:${CROP.x}:${CROP.y}`;
  execFileSync(
    'ffmpeg',
    [
      '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(work, 'list.txt'),
      '-vf',
      `fps=${FPS},${crop},scale=${GIF_WIDTH}:-1:flags=lanczos,tpad=stop_mode=clone:stop_duration=${HOLD_SECONDS},` +
        'split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
      '-loop', '0', OUT,
    ],
    { stdio: 'inherit' },
  );
  console.log(`wrote ${OUT} (${out.length} frames + ${HOLD_SECONDS}s hold at ${FPS} fps)`);
} finally {
  ws.close();
  chrome.kill();
  await sleep(500);
  rmSync(work, { recursive: true, force: true });
}
