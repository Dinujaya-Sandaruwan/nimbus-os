import '@fontsource-variable/inter';
import './styles/global.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import { exposeDebugHandle } from './system/debug';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element #root is missing from index.html');
}

if (import.meta.env.DEV) exposeDebugHandle();

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
