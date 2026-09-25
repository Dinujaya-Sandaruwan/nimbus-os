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
const GenieLab = lazy(() => import('./dev/GenieLab'));
const devPage = import.meta.env.DEV ? window.location.hash : '';

createRoot(container).render(
  <StrictMode>
    {devPage === '#icons' || devPage === '#genie' ? (
      <Suspense>{devPage === '#icons' ? <IconGallery /> : <GenieLab />}</Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
