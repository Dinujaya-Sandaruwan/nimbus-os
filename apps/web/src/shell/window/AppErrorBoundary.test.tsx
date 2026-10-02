import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement, Suspense, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getAppComponent, setDynamicApps } from '@/apps/registry';
import type { AppManifest } from '@/apps/types';

import { AppErrorBoundary } from './AppErrorBoundary';

function Broken(): never {
  throw new Error('Out of cheese');
}

/** Hosts app `id` the way a window does, reopening it on Reopen. */
function Host({ id }: { id: string }) {
  const [attempt, setAttempt] = useState(0);
  const App = getAppComponent(id);
  return (
    App && (
      <AppErrorBoundary
        key={attempt}
        name="Flaky"
        onRetry={() => setAttempt((n) => n + 1)}
        onClose={vi.fn()}
      >
        <Suspense fallback={null}>{createElement(App, { windowId: 'w' })}</Suspense>
      </AppErrorBoundary>
    )
  );
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  setDynamicApps('test', []);
  vi.restoreAllMocks();
});

describe('AppErrorBoundary', () => {
  it('shows a crash in place of the app, leaving everything around it', () => {
    const onClose = vi.fn();
    const onRetry = vi.fn();
    render(
      <>
        <p>Desktop</p>
        <AppErrorBoundary name="Writer" onRetry={onRetry} onClose={onClose}>
          <Broken />
        </AppErrorBoundary>
      </>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Writer quit unexpectedly');
    expect(screen.getByText('Out of cheese')).toBeInTheDocument();
    expect(screen.getByText('Desktop')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reopen' }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('loads an app again on Reopen after it failed to load', async () => {
    const load = vi
      .fn<AppManifest['load']>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch module'))
      .mockResolvedValue({ default: () => <p>Loaded</p> });
    setDynamicApps('test', [
      {
        id: 'flaky',
        name: 'Flaky',
        icon: () => null,
        description: '',
        load,
        window: { width: 400, height: 300 },
      },
    ]);
    render(<Host id="flaky" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to fetch module');
    fireEvent.click(screen.getByRole('button', { name: 'Reopen' }));
    expect(await screen.findByText('Loaded')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
