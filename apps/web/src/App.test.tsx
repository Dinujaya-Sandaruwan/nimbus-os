import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('./system/startup', () => ({ startSystem: vi.fn(), retryStartup: vi.fn() }));

const { App } = await import('./App');

describe('App', () => {
  it('starts on the boot screen', () => {
    render(<App />);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Pepol OS' })).toBeInTheDocument();
  });
});
