/**
 * Full screen for a monitor, as Premiere's Toggle Full Screen (Ctrl+`):
 * the monitor's panel fills the screen until Escape or the toggle again.
 */
import type { MonitorId, MontageStore } from '../../shared/store/store';

/** Each window's monitor panels, for the menu to find. */
const panels = new WeakMap<MontageStore, Map<MonitorId, HTMLElement>>();

export function registerMonitorPanel(
  store: MontageStore,
  monitor: MonitorId,
  element: HTMLElement | null,
): void {
  let known = panels.get(store);
  if (!known) {
    known = new Map<MonitorId, HTMLElement>();
    panels.set(store, known);
  }
  if (element) known.set(monitor, element);
  else known.delete(monitor);
}

export function isFullScreen(store: MontageStore, monitor: MonitorId): boolean {
  const element = panels.get(store)?.get(monitor);
  return element !== undefined && document.fullscreenElement === element;
}

export function toggleFullScreen(store: MontageStore, monitor: MonitorId): void {
  const element = panels.get(store)?.get(monitor);
  if (!element) return;
  if (document.fullscreenElement === element) {
    void document.exitFullscreen();
  } else {
    // Browsers may refuse, e.g. without a click or key press; nothing to do then.
    element.requestFullscreen().catch(() => undefined);
    element.focus();
  }
}
