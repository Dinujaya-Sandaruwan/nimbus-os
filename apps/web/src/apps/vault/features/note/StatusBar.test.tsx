import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { StatusBar } from './StatusBar';

afterEach(cleanup);

describe('StatusBar', () => {
  it('offers Source while editing, says which way it is, and hides it while reading', () => {
    const onToggleSource = vi.fn();
    const { rerender } = render(
      <StatusBar
        text=""
        backlinks={0}
        save="saved"
        onShowBacklinks={vi.fn()}
        source={false}
        onToggleSource={onToggleSource}
      />,
    );
    const button = screen.getByRole('button', { name: 'Source' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(button);
    expect(onToggleSource).toHaveBeenCalledTimes(1);

    rerender(
      <StatusBar text="" backlinks={0} save="saved" onShowBacklinks={vi.fn()} source={true} />,
    );
    expect(screen.getByRole('button', { name: 'Source' })).toHaveAttribute('aria-pressed', 'true');

    rerender(
      <StatusBar text="" backlinks={0} save="saved" onShowBacklinks={vi.fn()} source={null} />,
    );
    expect(screen.queryByRole('button', { name: 'Source' })).toBeNull();
  });

  it('gives the counts for the text it is shown', () => {
    render(<StatusBar text="One two" backlinks={1} save="saved" onShowBacklinks={vi.fn()} />);
    expect(screen.getByRole('button', { name: '1 backlink' })).toBeInTheDocument();
    expect(screen.getByText('2 words')).toBeInTheDocument();
    expect(screen.getByText('7 characters')).toBeInTheDocument();
    expect(screen.getByText('1 min read')).toBeInTheDocument();
  });

  it('says how saving is going', () => {
    const { rerender } = render(
      <StatusBar text="" backlinks={0} save="saved" onShowBacklinks={vi.fn()} />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
    rerender(<StatusBar text="" backlinks={0} save="saving" onShowBacklinks={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Saving');
    rerender(<StatusBar text="" backlinks={0} save="unsaved" onShowBacklinks={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Unsaved');
    rerender(<StatusBar text="" backlinks={0} save="failed" onShowBacklinks={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Not saved');
  });

  it('leaves out the counts until the text is here, and reading time for an empty note', () => {
    const { rerender } = render(
      <StatusBar text={null} backlinks={0} save="saved" onShowBacklinks={vi.fn()} />,
    );
    expect(screen.queryByText(/words?$/)).not.toBeInTheDocument();
    rerender(<StatusBar text="" backlinks={0} save="saved" onShowBacklinks={vi.fn()} />);
    expect(screen.getByText('0 words')).toBeInTheDocument();
    expect(screen.queryByText(/min read/)).not.toBeInTheDocument();
  });

  it('takes the backlink count to the backlinks', () => {
    const onShowBacklinks = vi.fn();
    render(<StatusBar text="" backlinks={3} save="saved" onShowBacklinks={onShowBacklinks} />);
    fireEvent.click(screen.getByRole('button', { name: '3 backlinks' }));
    expect(onShowBacklinks).toHaveBeenCalledOnce();
  });
});
