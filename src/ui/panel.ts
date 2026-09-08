/**
 * The small control panel in the bottom-right corner. Lives in a Shadow DOM
 * so the page's styles and ours never touch.
 */
import type { ControllerView, Speed, Status } from '../controller';

export interface PanelHandlers {
  onToggle(): void;
  onSpeed(speed: Speed): void;
  onClose(): void;
}

export interface Panel {
  render(view: ControllerView): void;
  destroy(): void;
}

const STRINGS = {
  en: {
    start: 'Start',
    pause: 'Pause',
    close: 'Close',
    best: 'Best tile',
    moves: 'Moves',
    speeds: { fast: 'Fast', normal: 'Normal', slow: 'Slow' } as Record<Speed, string>,
    status: {
      idle: 'Ready. Press Start.',
      waiting: 'Waiting for the board…',
      running: 'Playing',
      paused: 'Paused',
      stuck: 'The page is not responding. The site may have changed — press Start to retry.',
      'no-board': "Couldn't read the board. Make sure a game is in progress, then press Start.",
      'game-over': 'Game over',
      'tile-too-big': 'A tile above 32768 — stopped.',
    } as Record<Status, string>,
  },
  zh: {
    start: '开始',
    pause: '暂停',
    close: '关闭',
    best: '最大方块',
    moves: '步数',
    speeds: { fast: '快', normal: '中', slow: '慢' } as Record<Speed, string>,
    status: {
      idle: '准备好了，点"开始"。',
      waiting: '正在等待棋盘数据…',
      running: '自动游戏中',
      paused: '已暂停',
      stuck: '页面没有反应，网站可能改版了。点"开始"重试。',
      'no-board': '读不到棋盘。请确认游戏正在进行中，然后点"开始"。',
      'game-over': '游戏结束',
      'tile-too-big': '出现了超过 32768 的方块，已停止。',
    } as Record<Status, string>,
  },
};

function pickStrings() {
  const lang = typeof navigator !== 'undefined' ? navigator.language || '' : '';
  return lang.toLowerCase().startsWith('zh') ? STRINGS.zh : STRINGS.en;
}

const HOST_STYLE: Record<string, string> = {
  display: 'block',
  visibility: 'visible',
  opacity: '1',
  position: 'static',
  width: '0',
  height: '0',
  margin: '0',
  padding: '0',
  border: '0',
  transform: 'none',
  filter: 'none',
  'pointer-events': 'auto',
};

const CSS = `
:host { all: initial; }
.panel {
  position: fixed; right: 16px; bottom: 16px; z-index: 2147483647;
  width: 224px; box-sizing: border-box; padding: 12px 14px 14px;
  font: 13px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif;
  color: #f7f3ec; background: rgba(32, 29, 26, 0.94);
  border-radius: 12px; box-shadow: 0 6px 24px rgba(0, 0, 0, 0.25);
}
.head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
.title { font-weight: 700; font-size: 14px; letter-spacing: 0.01em; }
.close { all: unset; cursor: pointer; padding: 0 4px; font-size: 18px; line-height: 1; color: #b9b2a7; }
.close:hover, .close:focus-visible { color: #fff; }
.status { min-height: 2.8em; color: #ddd5c8; }
.stats { display: flex; gap: 14px; margin: 6px 0 10px; }
.stat b { display: block; font-size: 18px; color: #fff; font-variant-numeric: tabular-nums; }
.stat span { font-size: 11px; color: #b9b2a7; }
.toggle {
  all: unset; box-sizing: border-box; width: 100%; text-align: center; cursor: pointer;
  padding: 8px 0; border-radius: 8px; font-weight: 700; color: #201d1a; background: #f2c14e;
}
.toggle:hover { background: #f6cf6e; }
.toggle:focus-visible, .speed button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.speed { display: flex; gap: 4px; margin-top: 8px; }
.speed button {
  all: unset; flex: 1; text-align: center; cursor: pointer; padding: 4px 0; border-radius: 6px;
  color: #ddd5c8; background: rgba(255, 255, 255, 0.08);
}
.speed button[aria-pressed="true"] { color: #201d1a; background: #e9e1d4; font-weight: 600; }
`;

export function createPanel(handlers: PanelHandlers): Panel {
  const t = pickStrings();
  const host = document.createElement('div');
  host.setAttribute('data-2048-autopilot', '');
  // play2048.co's own CSS hides unknown elements in <body> (visibility, opacity).
  // Page rules beat `:host` rules, so pin the host's look with inline !important.
  for (const [prop, value] of Object.entries(HOST_STYLE)) host.style.setProperty(prop, value, 'important');
  const root = host.attachShadow({ mode: 'open' });

  root.innerHTML = `
    <style>${CSS}</style>
    <div class="panel" role="region" aria-label="2048 Autopilot">
      <div class="head">
        <span class="title">2048 Autopilot</span>
        <button class="close" type="button" aria-label="${t.close}" title="${t.close}">×</button>
      </div>
      <div class="status" aria-live="polite"></div>
      <div class="stats">
        <div class="stat"><b class="max">–</b><span>${t.best}</span></div>
        <div class="stat"><b class="moves">0</b><span>${t.moves}</span></div>
      </div>
      <button class="toggle" type="button"></button>
      <div class="speed" role="group">
        ${(['fast', 'normal', 'slow'] as Speed[])
          .map((s) => `<button type="button" data-speed="${s}" aria-pressed="false">${t.speeds[s]}</button>`)
          .join('')}
      </div>
    </div>`;

  const $ = <T extends Element>(sel: string) => root.querySelector(sel) as T;
  $<HTMLButtonElement>('.close').addEventListener('click', () => handlers.onClose());
  $<HTMLButtonElement>('.toggle').addEventListener('click', () => handlers.onToggle());
  root.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((b) =>
    b.addEventListener('click', () => handlers.onSpeed(b.dataset.speed as Speed)),
  );

  (document.body ?? document.documentElement).appendChild(host);

  return {
    render(view) {
      $<HTMLElement>('.status').textContent = t.status[view.status];
      $<HTMLElement>('.max').textContent = view.maxTile ? String(view.maxTile) : '–';
      $<HTMLElement>('.moves').textContent = String(view.moves);
      $<HTMLElement>('.toggle').textContent = view.running ? t.pause : t.start;
      root.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((b) =>
        b.setAttribute('aria-pressed', String(b.dataset.speed === view.speed)),
      );
    },
    destroy() {
      host.remove();
    },
  };
}
