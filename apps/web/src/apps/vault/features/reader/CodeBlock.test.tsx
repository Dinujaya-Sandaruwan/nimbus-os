import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import highlight from '../../shared/highlight/highlight.module.css';

import { CodeBlock } from './CodeBlock';
import { ReaderContext, type ReaderEnv } from './env';

let lastObserved: ((near: boolean) => void) | null = null;
class ControlledObserver {
  constructor(private readonly report: (entries: { isIntersecting: boolean }[]) => void) {
    lastObserved = (near) => this.report([{ isIntersecting: near }]);
  }
  observe = () => undefined;
  disconnect = () => undefined;
}
vi.stubGlobal('IntersectionObserver', ControlledObserver);

const scroller = document.createElement('div');

function show(language: string, text: string, scrollerElement: HTMLElement | null = scroller) {
  const env = { scroller: scrollerElement } as ReaderEnv;
  return render(
    <ReaderContext.Provider value={env}>
      <CodeBlock language={language} text={text} line={3} />
    </ReaderContext.Provider>,
  );
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('CodeBlock', () => {
  it('shows the plain text straight away, with its language and line', () => {
    const { container } = show('js', 'const plain = 1;');
    expect(screen.getByText('js')).toBeInTheDocument();
    expect(container.querySelector('code')?.textContent).toBe('const plain = 1;');
    expect(container.querySelector('[data-line="3"]')).not.toBeNull();
    expect(container.querySelector('code span')).toBeNull();
  });

  it('leaves far-off blocks alone until they come near', async () => {
    const { container } = show('js', 'const later = 1;');
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(container.querySelector('code span')).toBeNull();

    act(() => lastObserved?.(true));
    await waitFor(() =>
      expect(container.querySelector(`code .${highlight.keyword}`)?.textContent).toBe('const'),
    );
    expect(container.querySelector('code')?.textContent).toBe('const later = 1;');
  });

  it('colours a block with no scroller to watch, as in a preview', async () => {
    const { container } = show('js', 'const preview = 1;', null);
    await waitFor(() => expect(container.querySelector('code span')).not.toBeNull());
  });

  it('never tries to colour an unknown language', async () => {
    const { container } = show('klingon', 'qapla');
    act(() => lastObserved?.(true));
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(container.querySelector('code')?.textContent).toBe('qapla');
    expect(container.querySelector('code span')).toBeNull();
  });

  it('says it copied, then goes back', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    vi.useFakeTimers();
    show('text', 'to copy');

    fireEvent.click(screen.getByRole('button', { name: 'Copy code' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(writeText).toHaveBeenCalledWith('to copy');
    expect(screen.getByText('Copied')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.queryByText('Copied')).toBeNull();
  });
});
