/**
 * The way out when Nimbus can't reach the screen. This runs before anything
 * else has loaded and for when something else failed to, so it uses plain DOM,
 * imports nothing and is styled by the inline rules in index.html.
 */

/** The page has already been reloaded once to get over a failed load. */
const RELOADED_KEY = 'nimbus.boot-reloaded';

export interface BootFailure {
  title: string;
  message: string;
  /** The underlying error, tucked under Details. */
  detail?: string;
}

function readFlag(): boolean {
  try {
    return sessionStorage.getItem(RELOADED_KEY) !== null;
  } catch {
    // Storage can be blocked. Without it a reload could loop, so never reload by itself.
    return true;
  }
}

/**
 * Reloads the page if that hasn't been tried yet this session, as a failed
 * import is usually a file replaced by a new build. Returns false if it has.
 */
export function reloadOnce(reload: () => void = () => window.location.reload()): boolean {
  if (readFlag()) return false;
  try {
    sessionStorage.setItem(RELOADED_KEY, '1');
  } catch {
    return false;
  }
  reload();
  return true;
}

/** Nimbus reached the screen: a later failure may reload by itself again. */
export function clearReloadFlag(): void {
  try {
    sessionStorage.removeItem(RELOADED_KEY);
  } catch {
    // Nothing was stored if storage is blocked.
  }
}

/** Takes down the splash in index.html once something else is on the screen. */
export function dismissPreboot(): void {
  document.getElementById('preboot')?.remove();
}

/** The same page without the 3D room, the shortest way to the desktop. */
export function withoutRoomUrl(location: Pick<Location, 'pathname' | 'search'>): string {
  const params = new URLSearchParams(location.search);
  params.set('skip-intro', '');
  return `${location.pathname}?${params.toString()}`;
}

function button(label: string, primary: boolean, onClick: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = primary ? 'boot-button boot-button-primary' : 'boot-button';
  element.textContent = label;
  element.addEventListener('click', () => {
    // A reload can take a moment with nothing else to show for it.
    element.disabled = true;
    element.classList.add('is-pending');
    onClick();
  });
  return element;
}

/**
 * Shows what went wrong above everything else on the page, with ways on.
 * Showing it again replaces it. Returns a function that takes it down, for
 * when what looked stuck turns out only to have been slow.
 */
export function showBootFailure({ title, message, detail }: BootFailure): () => void {
  dismissPreboot();
  document.getElementById('boot-failure')?.remove();
  const panel = document.createElement('div');
  panel.id = 'boot-failure';
  panel.className = 'boot-screen';
  panel.setAttribute('role', 'alert');

  const heading = document.createElement('h1');
  heading.className = 'boot-title';
  heading.textContent = title;
  const text = document.createElement('p');
  text.className = 'boot-text';
  text.textContent = message;
  panel.append(heading, text);

  const buttons = document.createElement('div');
  buttons.className = 'boot-buttons';
  // Already without the room, that way on leads straight back here.
  if (!new URLSearchParams(window.location.search).has('skip-intro')) {
    buttons.append(
      button('Skip the 3D room', false, () => {
        window.location.assign(withoutRoomUrl(window.location));
      }),
    );
  }
  buttons.append(button('Reload', true, () => window.location.reload()));
  panel.append(buttons);

  if (detail) {
    const details = document.createElement('details');
    details.className = 'boot-details';
    const summary = document.createElement('summary');
    summary.textContent = 'Details';
    const pre = document.createElement('pre');
    pre.textContent = detail;
    details.append(summary, pre);
    panel.append(details);
  }
  document.body.append(panel);
  return () => panel.remove();
}
