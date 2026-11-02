import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ICON_SET_NAMES, iconCount } from '../../../shared/model/conditionalFormat';

import { CfIconGlyph } from './CfIconGlyph';
import { ICON_SET_GROUPS, ICONS } from './iconCatalog';

afterEach(cleanup);

describe('CfIconGlyph', () => {
  it('has a named icon for every place in every set, and the gallery shows each set once', () => {
    for (const name of ICON_SET_NAMES) expect(ICONS[name]).toHaveLength(iconCount(name));
    const shown = ICON_SET_GROUPS.flatMap((group) => group.sets.map(([set]) => set));
    expect([...shown].sort()).toEqual([...ICON_SET_NAMES].sort());
  });

  it('draws an icon labelled with its name, and nothing for one a set lacks', () => {
    render(<CfIconGlyph icon={{ set: '3Arrows', index: 2 }} />);
    expect(
      screen.getByRole('img', { name: 'Green Up Arrow' }).querySelector('path'),
    ).not.toBeNull();
    cleanup();
    render(<CfIconGlyph icon={{ set: '3Arrows', index: 7 }} />);
    expect(screen.getByRole('img', { name: 'No Cell Icon' }).children).toHaveLength(0);
  });
});
