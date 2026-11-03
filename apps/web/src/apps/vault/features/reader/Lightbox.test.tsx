import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ZoomableImage } from './Lightbox';

afterEach(cleanup);

const picture = () => screen.getByRole('img', { name: 'A hill' });

describe('ZoomableImage', () => {
  it('opens the picture inside the app window and closes on a click', () => {
    render(
      <div data-vault-shell data-testid="shell">
        <ZoomableImage src="blob:hill" alt="A hill" />
      </div>,
    );
    fireEvent.click(picture());
    const dialog = screen.getByRole('dialog', { name: 'A hill' });
    expect(screen.getByTestId('shell').contains(dialog)).toBe(true);
    expect(dialog.querySelector('figcaption')?.textContent).toBe('A hill');
    fireEvent.click(dialog);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('closes on Esc without letting the app see the key, and hands focus back', () => {
    const appKey = vi.fn();
    document.addEventListener('keydown', appKey);
    render(<ZoomableImage src="blob:hill" alt="A hill" />);
    fireEvent.click(picture());
    expect(document.activeElement).toBe(screen.getByRole('dialog'));
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(appKey).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(picture());
    document.removeEventListener('keydown', appKey);
  });

  it('opens from the keyboard', () => {
    render(<ZoomableImage src="blob:hill" alt="A hill" />);
    fireEvent.keyDown(picture(), { key: 'Enter' });
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('leaves a picture inside a link to the link', () => {
    render(
      <a href="#elsewhere">
        <ZoomableImage src="blob:hill" alt="A hill" />
      </a>,
    );
    fireEvent.click(picture());
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps clicks in the lightbox from reaching the note', () => {
    const noteClick = vi.fn();
    render(
      <div onClick={noteClick}>
        <ZoomableImage src="blob:hill" alt="A hill" />
      </div>,
    );
    fireEvent.click(picture());
    noteClick.mockClear();
    fireEvent.click(screen.getByRole('dialog'));
    expect(noteClick).not.toHaveBeenCalled();
  });
});
