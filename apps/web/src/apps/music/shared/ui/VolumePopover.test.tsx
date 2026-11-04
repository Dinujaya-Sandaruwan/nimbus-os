// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { VolumePopover } from './VolumePopover';

const button = () => screen.getByRole('button', { name: 'Volume' });
const popover = () => screen.queryByRole('dialog', { name: 'Volume' });

afterEach(cleanup);

describe('VolumePopover', () => {
  it('opens with the slider ready for the keyboard', () => {
    render(<VolumePopover />);
    expect(popover()).toBeNull();
    fireEvent.click(button());
    expect(popover()).not.toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('slider', { name: 'Volume' }));
  });

  it('closes on a second click, and on a press anywhere else', () => {
    render(<VolumePopover />);
    fireEvent.click(button());
    fireEvent.click(button());
    expect(popover()).toBeNull();
    fireEvent.click(button());
    fireEvent.pointerDown(document.body);
    expect(popover()).toBeNull();
  });

  it('stays open while the slider is used', () => {
    render(<VolumePopover />);
    fireEvent.click(button());
    const inside = popover();
    if (inside) fireEvent.pointerDown(inside);
    expect(popover()).not.toBeNull();
  });

  it('keeps Esc to itself and hands focus back to the button', () => {
    let reached = false;
    const listener = () => {
      reached = true;
    };
    window.addEventListener('keydown', listener);
    render(<VolumePopover />);
    fireEvent.click(button());
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Volume' }), { key: 'Escape' });
    window.removeEventListener('keydown', listener);
    expect(popover()).toBeNull();
    expect(reached).toBe(false);
    expect(document.activeElement).toBe(button());
  });
});
