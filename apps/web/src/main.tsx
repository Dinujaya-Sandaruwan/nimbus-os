import '@fontsource-variable/inter';
import './styles/global.css';

import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';

import type * as DesktopModule from './App';
import { exposeDebugHandle } from './system/debug';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element #root is missing from index.html');
}

if (import.meta.env.DEV) exposeDebugHandle();

const IconGallery = lazy(() => import('./dev/IconGallery'));
const GenieLab = lazy(() => import('./dev/GenieLab'));
const devPage = import.meta.env.DEV ? window.location.hash : '';

// The desktop's code loads when the PC is switched on (or while the room
// sits idle), so the room appears without waiting for it.
let desktop: Promise<typeof DesktopModule> | undefined;
function loadDesktop(): Promise<typeof DesktopModule> {
  desktop ??= import('./App');
  return desktop;
}

let mounted = false;
async function showDesktop(): Promise<void> {
  const { App } = await loadDesktop();
  if (mounted || !container) return;
  mounted = true;
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

/** Starts Linux as soon as the power button is pressed, during the fly-in. */
function powerOn(): void {
  void import('./system/startup').then(({ startSystem }) => startSystem());
  void loadDesktop();
}

const room = document.getElementById('intro');
// `?skip-intro` goes straight to the desktop, e.g. while working on the OS.
const skipRoom = new URLSearchParams(window.location.search).has('skip-intro');

if (devPage === '#icons' || devPage === '#genie') {
  room?.remove();
  createRoot(container).render(
    <StrictMode>
      <Suspense>{devPage === '#icons' ? <IconGallery /> : <GenieLab />}</Suspense>
    </StrictMode>,
  );
} else if (!room || skipRoom) {
  room?.remove();
  void showDesktop();
} else {
  void import('./intro/app/main').then(({ showRoom }) => {
    showRoom(room, { onPower: powerOn, onHandoff: showDesktop });
    // Safari has no requestIdleCallback.
    if ('requestIdleCallback' in window) {
      requestIdleCallback(() => void loadDesktop(), { timeout: 8000 });
    } else {
      setTimeout(() => void loadDesktop(), 3000);
    }
  });
}
