import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GraphSettings } from './GraphSettings';
import { DEFAULT_GRAPH_SETTINGS } from './settings';

afterEach(cleanup);

function Harness({ onChange }: { onChange?: (repel: number) => void }) {
  const [settings, setSettings] = useState(DEFAULT_GRAPH_SETTINGS);
  return (
    <div>
      <button type="button">elsewhere</button>
      <GraphSettings
        settings={settings}
        onChange={(next) => {
          setSettings(next);
          onChange?.(next.repel);
        }}
      />
    </div>
  );
}

const gear = () => screen.getByRole('button', { name: 'Graph settings' });
const panel = () => screen.queryByRole('dialog', { name: 'Graph settings' });

describe('GraphSettings', () => {
  it('stays shut until asked for', () => {
    render(<Harness />);
    expect(panel()).toBeNull();
    expect(gear().getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(gear());
    expect(panel()).not.toBeNull();
    expect(gear().getAttribute('aria-expanded')).toBe('true');
  });

  it('offers the four controls, each saying where it is', () => {
    render(<Harness />);
    fireEvent.click(gear());
    const sliders = screen.getAllByRole('slider');
    expect(sliders).toHaveLength(4);
    expect(screen.getByRole('slider', { name: /Note size/ })).toBeTruthy();
    expect(screen.getByRole('slider', { name: /Link length/ })).toBeTruthy();
    expect(screen.getByRole('slider', { name: /Names from zoom/ })).toBeTruthy();
    expect(screen.getByText('How far apart linked notes sit')).toBeTruthy();
    expect(screen.getByText('60%')).toBeTruthy();
  });

  it('passes a change on at once, and goes back to the usual values', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.click(gear());
    const reset = screen.getByRole<HTMLButtonElement>('button', { name: 'Back to usual' });
    expect(reset.disabled).toBe(true);
    fireEvent.change(screen.getByRole('slider', { name: /Push apart/ }), {
      target: { value: '3' },
    });
    expect(onChange).toHaveBeenLastCalledWith(3);
    expect(screen.getByText('3.0×')).toBeTruthy();
    expect(reset.disabled).toBe(false);
    fireEvent.click(reset);
    expect(onChange).toHaveBeenLastCalledWith(1);
  });

  it('closes on Escape, back on the gear, without the Escape going further', () => {
    const outer = vi.fn();
    render(
      <div onKeyDown={outer}>
        <Harness />
      </div>,
    );
    fireEvent.click(gear());
    fireEvent.keyDown(screen.getByRole('slider', { name: /Push apart/ }), { key: 'Escape' });
    expect(panel()).toBeNull();
    expect(document.activeElement).toBe(gear());
    expect(outer).not.toHaveBeenCalled();
  });

  it('closes when the pointer goes down anywhere else, but not inside', () => {
    render(<Harness />);
    fireEvent.click(gear());
    fireEvent.pointerDown(screen.getByRole('slider', { name: /Push apart/ }));
    expect(panel()).not.toBeNull();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'elsewhere' }));
    expect(panel()).toBeNull();
  });
});
