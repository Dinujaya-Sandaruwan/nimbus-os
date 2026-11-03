import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { PanelSlider } from './PanelSlider';

afterEach(cleanup);

it('names the slider without its changing value', () => {
  render(
    <PanelSlider
      label="Zoom"
      shown="150%"
      value={1.5}
      min={1}
      max={3}
      step={0.1}
      onChange={vi.fn()}
    />,
  );
  expect(screen.getByRole('slider', { name: 'Zoom' })).toBeTruthy();
});
