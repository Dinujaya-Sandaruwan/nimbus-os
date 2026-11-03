import { describe, expect, it } from 'vitest';

import { modifiedText } from './modified';

describe('modifiedText', () => {
  const format = (date: Date) => date.toISOString().slice(0, 10);

  it('formats a real time', () => {
    expect(modifiedText(Date.UTC(2026, 10, 4), format)).toBe('2026-11-04');
  });

  it('shows a dash rather than 1970 when there is no time', () => {
    expect(modifiedText(0, format)).toBe('—');
  });
});
