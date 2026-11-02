import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { useDocumentTheme } from './useDocumentTheme';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Probe() {
  return <span>{useDocumentTheme()}</span>;
}

describe('useDocumentTheme', () => {
  afterEach(() => {
    delete document.documentElement.dataset.theme;
    document.body.innerHTML = '';
  });

  it('follows the theme written on the document root', async () => {
    document.documentElement.dataset.theme = 'dark';
    const host = document.body.appendChild(document.createElement('div'));
    act(() => {
      createRoot(host).render(<Probe />);
    });
    expect(host.textContent).toBe('dark');
    // eslint-disable-next-line @typescript-eslint/require-await -- lets the observer's microtask run inside act
    await act(async () => {
      document.documentElement.dataset.theme = 'light';
    });
    expect(host.textContent).toBe('light');
  });
});
