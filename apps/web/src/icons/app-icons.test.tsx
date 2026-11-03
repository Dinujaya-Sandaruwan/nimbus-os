import type { ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { IconProps } from './AppIcon';
import { Monogram } from './Monogram';

const modules = import.meta.glob<Record<string, ComponentType<IconProps>>>('./apps/*.tsx', {
  eager: true,
});
const ICONS = Object.values(modules).flatMap((module) => Object.entries(module));

describe('the app icons', () => {
  it.each(ICONS)('%s is a labelled square on the shared grid', (_name, Icon) => {
    const svg = renderToStaticMarkup(<Icon size={32} />);
    expect(svg).toContain('viewBox="0 0 100 100"');
    expect(svg).toContain('width="32"');
    expect(svg).toMatch(/aria-label="[^"]+"/);
  });

  it.each(['Writer', 'Sheets', 'Slides', 'Studio', 'Montage'])(
    '%s draws its letters as shapes, so they never wait for a web font',
    (name) => {
      const entry = ICONS.find(([key]) => key === `${name}Icon`);
      expect(entry).toBeDefined();
      const Icon = entry![1];
      expect(renderToStaticMarkup(<Icon />)).not.toContain('<text');
    },
  );
});

describe('Monogram', () => {
  it('centres the letters on the point it is given', () => {
    const svg = renderToStaticMarkup(
      <Monogram letters="St" cx={50} cy={50} capHeight={50} fill="#fff" />,
    );
    const match = /translate\(([\d.]+) ([\d.]+)\) scale\(0\.5\)/.exec(svg);
    expect(match).not.toBeNull();
    const [, x, y] = match!;
    // "St" is 129.1 by 102.9 units, half that here.
    expect(Number(x)).toBeCloseTo(50 - 129.1 / 4, 1);
    expect(Number(y)).toBeCloseTo(50 - 102.9 / 4, 1);
  });
});
