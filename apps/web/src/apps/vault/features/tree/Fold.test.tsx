import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Fold } from './Fold';

const rows = () => <span>A row</span>;

/** jsdom has no AnimationEvent, so React listens for the old prefixed name there instead. */
const finishAnimation = (element: Element) =>
  fireEvent(element, new Event('webkitAnimationEnd', { bubbles: true }));

describe('Fold', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('keeps the rows until the fold has finished closing, and only then drops them', () => {
    const { rerender } = render(<Fold open>{rows}</Fold>);
    rerender(<Fold open={false}>{rows}</Fold>);
    const group = screen.getByRole('group', { hidden: true });
    expect(group).toHaveAttribute('inert');

    // A row's own animation ending isn't the fold's.
    finishAnimation(screen.getByText('A row'));
    expect(screen.queryByText('A row')).toBeInTheDocument();

    finishAnimation(group);
    expect(screen.queryByText('A row')).not.toBeInTheDocument();
  });

  it('skips the slide when motion is turned down', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const { rerender } = render(<Fold open>{rows}</Fold>);
    rerender(<Fold open={false}>{rows}</Fold>);
    expect(screen.queryByText('A row')).not.toBeInTheDocument();
  });

  it('turns back part way, and is not left closing', () => {
    const { rerender } = render(<Fold open>{rows}</Fold>);
    rerender(<Fold open={false}>{rows}</Fold>);
    rerender(<Fold open>{rows}</Fold>);
    const group = screen.getByRole('group');
    expect(group).not.toHaveAttribute('inert');
    finishAnimation(group);
    expect(screen.getByText('A row')).toBeInTheDocument();
  });
});
