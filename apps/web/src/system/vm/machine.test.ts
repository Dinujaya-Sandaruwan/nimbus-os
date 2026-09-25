import { describe, expect, it } from 'vitest';

import { overallProgress } from './machine';

describe('overallProgress', () => {
  it('spends most of a snapshot boot on downloading', () => {
    expect(
      overallProgress({ mode: 'snapshot', stage: 'download', fraction: 0.5, message: '' }),
    ).toBeCloseTo(0.425);
    expect(
      overallProgress({ mode: 'snapshot', stage: 'restore', fraction: 1, message: '' }),
    ).toBeCloseTo(0.92);
  });

  it('follows kernel milestones during a cold boot', () => {
    expect(
      overallProgress({ mode: 'cold', stage: 'download', fraction: 1, message: '' }),
    ).toBeCloseTo(0.25);
    expect(
      overallProgress({ mode: 'cold', stage: 'kernel', fraction: 0.5, message: '' }),
    ).toBeCloseTo(0.6);
    expect(
      overallProgress({ mode: 'cold', stage: 'userspace', fraction: 1, message: '' }),
    ).toBeCloseTo(0.95);
  });
});
