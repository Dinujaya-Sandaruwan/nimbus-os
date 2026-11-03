import '@fontsource-variable/inter';
import '@fontsource/noto-sans-sinhala/sinhala-400.css';
import './styles/global.css';

import { lazy, StrictMode, Suspense, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';

import type * as DesktopModule from './App';
import {
  clearReloadFlag,
  dismissPreboot,
  reloadOnce,
  showBootFailure,
} from './shell/recovery/bootFailure';
import { RootBoundary } from './shell/recovery/RootBoundary';
import { exposeDebugHandle } from './system/debug';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element #root is missing from index.html');
}

if (import.meta.env.DEV) exposeDebugHandle();

const IconGallery = lazy(() => import('./dev/IconGallery'));
const GenieLab = lazy(() => import('./dev/GenieLab'));
const devPage = import.meta.env.DEV ? window.location.hash : '';

/** How long the desktop's code may take before the visitor is told, in ms. It may still arrive. */
const DESKTOP_PATIENCE_MS = 30_000;

// The desktop's code loads when the PC is switched on (or while the room
// sits idle), so the room appears without waiting for it.
let desktop: Promise<typeof DesktopModule> | undefined;
function loadDesktop(): Promise<typeof DesktopModule> {
  desktop ??= import('./App');
  return desktop;
}

/** A file that won't load: try a fresh page once, then say so rather than show nothing. */
function failedToLoad(error: unknown): void {
  console.error(error);
  if (reloadOnce()) return;
  showBootFailure({
    title: "Pepol OS couldn't load",
    message: 'Part of it failed to download. Check that the server is still running, then reload.',
    detail: String(error),
  });
}

/** Takes the splash down in the same frame as the boot screen first paints, with no gap between. */
function DismissPreboot() {
  useLayoutEffect(dismissPreboot, []);
  return null;
}

let mounted = false;
/** Never rejects: whatever goes wrong ends in a message on the screen. */
async function showDesktop(carried = false): Promise<void> {
  let hideSlowNotice = (): void => undefined;
  const slow = setTimeout(() => {
    hideSlowNotice = showBootFailure({
      title: 'Pepol OS is taking a long time',
      message: "It's still loading and may yet get there. Reloading can help if it seems stuck.",
    });
  }, DESKTOP_PATIENCE_MS);
  try {
    const { App } = await loadDesktop();
    if (mounted || !container) return;
    mounted = true;
    createRoot(container).render(
      <StrictMode>
        <DismissPreboot />
        <RootBoundary>
          <App continuesBoot={carried} />
        </RootBoundary>
      </StrictMode>,
    );
    clearReloadFlag();
  } catch (error) {
    failedToLoad(error);
  } finally {
    clearTimeout(slow);
    hideSlowNotice();
  }
}

/** The desktop loaded ahead of time: `showDesktop` reports it if that failed. */
function preloadDesktop(): void {
  loadDesktop().catch(() => undefined);
}

/** Starts Linux as soon as the power button is pressed, during the fly-in. */
function powerOn(): void {
  // A failure here shows up again when the desktop mounts and starts the system itself.
  import('./system/startup').then(({ startSystem }) => startSystem()).catch(console.error);
  preloadDesktop();
}

const room = document.getElementById('intro');
// `?skip-intro` goes straight to the desktop, e.g. while working on the OS.
const skipRoom = new URLSearchParams(window.location.search).has('skip-intro');

if (devPage === '#icons' || devPage === '#genie') {
  room?.remove();
  dismissPreboot();
  createRoot(container).render(
    <StrictMode>
      <Suspense>{devPage === '#icons' ? <IconGallery /> : <GenieLab />}</Suspense>
    </StrictMode>,
  );
} else if (!room || skipRoom) {
  room?.remove();
  void showDesktop();
} else {
  import('./intro/app/main')
    .then(({ showRoom }) => {
      showRoom(room, { onPower: powerOn, onHandoff: showDesktop });
      // The room's own loader is up by now.
      dismissPreboot();
      clearReloadFlag();
      // Safari has no requestIdleCallback.
      if ('requestIdleCallback' in window) {
        requestIdleCallback(preloadDesktop, { timeout: 8000 });
      } else {
        setTimeout(preloadDesktop, 3000);
      }
    })
    .catch(failedToLoad);
}
