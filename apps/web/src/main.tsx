import '@fontsource-variable/inter';
import './styles/global.css';

import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import { exposeDebugHandle } from './system/debug';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element #root is missing from index.html');
}

if (import.meta.env.DEV) exposeDebugHandle();

const IconGallery = lazy(() => import('./dev/IconGallery'));
const showIcons = import.meta.env.DEV && window.location.hash === '#icons';

createRoot(container).render(
  <StrictMode>
    {showIcons ? (
      <Suspense>
        <IconGallery />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
