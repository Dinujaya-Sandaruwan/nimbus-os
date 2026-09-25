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
