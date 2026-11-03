import { afterEach, describe, expect, it } from 'vitest';

import { arriveAt, forgetPlaces, leaveView } from './scrollMemory';

const AT_40 = { line: 40, offset: 120 };
const AT_90 = { line: 90, offset: 60 };

afterEach(forgetPlaces);

describe('scroll memory', () => {
  it('knows nothing of a note not yet left', () => {
    expect(arriveAt('n', 'read', 100, 800)).toBeNull();
  });

  it('hands the other view the line, and a view coming back its own pixel', () => {
    leaveView('n', 'read', 100, { anchor: AT_40, scrollTop: 6000, width: 800 }, true);
    expect(arriveAt('n', 'edit', 100, 800)).toEqual({ anchor: AT_40, exact: null });

    // The editor was only looked at, so the reader's place still stands.
    leaveView('n', 'edit', 100, { anchor: AT_90, scrollTop: 16590, width: 800 }, false);
    expect(arriveAt('n', 'read', 100, 800)).toEqual({ anchor: AT_40, exact: 6000 });

    leaveView('n', 'read', 100, { anchor: AT_40, scrollTop: 6000, width: 800 }, false);
    expect(arriveAt('n', 'edit', 100, 800)).toEqual({ anchor: AT_40, exact: 16590 });
  });

  it('forgets the other view’s pixel once the reader has moved', () => {
    leaveView('n', 'read', 100, { anchor: AT_40, scrollTop: 6000, width: 800 }, true);
    leaveView('n', 'edit', 100, { anchor: AT_90, scrollTop: 16590, width: 800 }, true);
    expect(arriveAt('n', 'read', 100, 800)).toEqual({ anchor: AT_90, exact: null });
  });

  it('goes by the line when the text or the width has changed', () => {
    leaveView('n', 'read', 100, { anchor: AT_40, scrollTop: 6000, width: 800 }, true);
    expect(arriveAt('n', 'read', 100, 500)).toEqual({ anchor: AT_40, exact: null });
    expect(arriveAt('n', 'read', 120, 800)).toEqual({ anchor: AT_40, exact: null });
  });

  it('takes the anchor afresh when the text changed, even without scrolling', () => {
    leaveView('n', 'edit', 100, { anchor: AT_40, scrollTop: 900, width: 800 }, true);
    leaveView('n', 'edit', 130, { anchor: AT_90, scrollTop: 900, width: 800 }, false);
    expect(arriveAt('n', 'read', 130, 800)).toEqual({ anchor: AT_90, exact: null });
  });
});
