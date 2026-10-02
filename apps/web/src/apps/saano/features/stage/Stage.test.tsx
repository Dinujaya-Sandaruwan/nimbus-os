import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useSaano } from '@/apps/saano/shared/store';
import { useSettingsStore } from '@/stores/settings';

import { Stage } from './Stage';

afterEach(() => {
  cleanup();
  useSaano.setState({ phase: 'away', speech: null, pose: 'base' });
  vi.useRealTimers();
});

describe('Stage', () => {
  it('shows nothing while Saano is away', () => {
    const { container } = render(<Stage onPoke={vi.fn()} onDismiss={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('types out what he says in a bubble', () => {
    vi.useFakeTimers();
    useSaano.setState({ phase: 'playing', speech: { id: 1, text: 'Hold my juice.' } });
    render(<Stage onPoke={vi.fn()} onDismiss={vi.fn()} />);
    const said = screen.getByRole('status');
    expect(said).toHaveAccessibleName('Hold my juice.');
    expect(said).toHaveTextContent(/^$/);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(said).toHaveTextContent('Hold my juice.');
  });

  it('says it all at once when motion is reduced', () => {
    useSettingsStore.setState({ reduceMotion: true });
    useSaano.setState({ phase: 'playing', speech: { id: 2, text: 'Too easy!' } });
    render(<Stage onPoke={vi.fn()} onDismiss={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Too easy!');
    useSettingsStore.setState({ reduceMotion: false });
  });

  it('shows the pose he is in, and can be poked or sent home', () => {
    const onPoke = vi.fn();
    const onDismiss = vi.fn();
    useSaano.setState({ phase: 'picking', pose: 'wave' });
    const { container } = render(<Stage onPoke={onPoke} onDismiss={onDismiss} />);
    const shown = container.querySelectorAll('img[data-on]');
    expect(shown).toHaveLength(1);
    expect(shown[0]?.getAttribute('src')).toContain('wave');
    fireEvent.click(screen.getByRole('button', { name: 'Saano' }));
    fireEvent.click(screen.getByRole('button', { name: 'Send Saano home' }));
    expect(onPoke).toHaveBeenCalledOnce();
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
