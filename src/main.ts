/**
 * Wires the adapter, engine, controller and panel together.
 * `boot` is called by the bookmarklet and userscript entry files.
 */
import {
  clickContinue,
  installHook,
  pressKey,
  requestSnapshot,
} from './adapter/play2048';
import { createController, type ControllerView } from './controller';
import { createEngine } from './engine';
import { createPanel, type Panel } from './ui/panel';

/** Minified AI worker code, injected by the build. */
declare const __WORKER_SOURCE__: string | undefined;

export type Mode = 'bookmarklet' | 'userscript';

interface Instance {
  toggle(): void;
  close(): void;
  view(): ControllerView;
}

type AutopilotWindow = Window & { __2048_autopilot__?: Instance };

export function isSupportedPage(loc: { hostname: string }): boolean {
  return loc.hostname === 'play2048.co';
}

export function boot(mode: Mode, opts: { hostname?: string } = {}): void {
  const hostname = opts.hostname ?? location.hostname;
  if (!isSupportedPage({ hostname })) {
    if (mode === 'bookmarklet') window.alert('2048 Autopilot only works on https://play2048.co');
    return;
  }

  const w = window as AutopilotWindow;
  if (w.__2048_autopilot__) {
    w.__2048_autopilot__.toggle();
    return;
  }

  const engine = createEngine(typeof __WORKER_SOURCE__ === 'string' ? __WORKER_SOURCE__ : null);
  let panel: Panel | null = null;
  const controller = createController({
    engine,
    pressKey,
    requestSnapshot,
    clickContinue,
    onChange: (view) => panel?.render(view),
  });
  const uninstallHook = installHook((s) => controller.onSnapshot(s));

  const instance: Instance = {
    toggle: () => controller.toggle(),
    view: () => controller.view(),
    close() {
      controller.pause();
      uninstallHook();
      engine.dispose();
      panel?.destroy();
      panel = null;
      delete w.__2048_autopilot__;
    },
  };
  w.__2048_autopilot__ = instance;

  const showPanel = () => {
    if (w.__2048_autopilot__ !== instance) return; // closed before the page was ready
    panel = createPanel({
      onToggle: () => controller.toggle(),
      onSpeed: (speed) => controller.setSpeed(speed),
      onClose: () => instance.close(),
    });
    panel.render(controller.view());
  };
  if (document.body) showPanel();
  else document.addEventListener('DOMContentLoaded', showPanel, { once: true });

  if (mode === 'bookmarklet') controller.start();
}
