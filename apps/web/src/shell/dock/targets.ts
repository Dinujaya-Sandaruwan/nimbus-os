/**
 * Where each app's icon sits in the dock, so windows can minimise into
 * it and launch animations can start from it.
 */
const targets = new Map<string, HTMLElement>();

export function registerDockTarget(appId: string, element: HTMLElement): () => void {
  targets.set(appId, element);
  return () => {
    if (targets.get(appId) === element) targets.delete(appId);
  };
}

/** Centre of the app's dock icon, or the bottom centre of the screen. */
export function dockTargetFor(appId: string): { x: number; y: number } {
  const element = targets.get(appId);
  if (element?.isConnected) {
    const rect = element.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }
  return { x: window.innerWidth / 2, y: window.innerHeight - 30 };
}

/** Bounding box of the app's dock icon, or a small box at the dock centre. */
export function dockRectFor(appId: string): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const element = targets.get(appId);
  if (element?.isConnected) {
    const rect = element.getBoundingClientRect();
    return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
  }
  return { x: window.innerWidth / 2 - 24, y: window.innerHeight - 56, width: 48, height: 48 };
}
