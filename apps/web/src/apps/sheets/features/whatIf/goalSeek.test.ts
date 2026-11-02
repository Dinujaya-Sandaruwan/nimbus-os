import { describe, expect, it } from 'vitest';

import { setupEngine } from '../../shared/engine/engineTestUtils';
import { checkGoalSeek, GoalSeek, MUST_CONTAIN_FORMULA, MUST_CONTAIN_VALUE } from './goalSeek';
import { engineHost } from './host';

function seek(formula: string, target: number, start: number | null = 1) {
  const { engine, set, get, at } = setupEngine();
  set('A1', start);
  set('B1', formula);
  const host = engineHost(engine);
  const request = { setCell: at('B1'), target, changingCell: at('A1') };
  return { host, request, get, set, goal: new GoalSeek(host, request) };
}

describe('GoalSeek', () => {
  it('solves a straight line', () => {
    const { goal, get } = seek('=A1*3+2', 14);
    goal.run();
    expect(goal.found).toBe(true);
    expect(get('A1')).toBeCloseTo(4, 3);
    expect(goal.status).toBe('Goal Seeking with Cell B1\nfound a solution.');
  });

  it('solves a curve within Maximum Change', () => {
    const { goal, get } = seek('=A1^2', 25);
    goal.run();
    expect(goal.found).toBe(true);
    expect(Math.abs((get('B1') as number) - 25)).toBeLessThanOrEqual(0.001);
    expect(goal.iterations).toBeLessThan(20);
  });

  it('starts from an empty changing cell', () => {
    const { goal, get } = seek('=A1+10', 3, null);
    goal.run();
    expect(get('A1')).toBeCloseTo(-7, 3);
  });

  it('bisects across a jump', () => {
    const { goal, get } = seek('=IF(A1>3,10,0)+A1/1000', 10.004, 0);
    goal.run();
    expect(goal.found).toBe(true);
    expect(get('A1')).toBeCloseTo(4, 0);
  });

  it('steps back from errors', () => {
    const { goal, get } = seek('=SQRT(A1)', 3, 1);
    goal.run();
    expect(goal.found).toBe(true);
    expect(get('A1')).toBeCloseTo(9, 2);
  });

  it('gives up after Maximum Iterations, leaving the best trial', () => {
    const { goal, get } = seek('=A1^2+1', 0, 3);
    goal.run();
    expect(goal.found).toBe(false);
    expect(goal.iterations).toBe(100);
    expect(goal.status).toContain('may not have found a solution.');
    expect(Math.abs(get('A1') as number)).toBeLessThan(0.5);
  });

  it('puts the changing cell back on Cancel', () => {
    const { goal, get } = seek('=A1*2', 50, 7);
    goal.step();
    goal.cancel();
    expect(get('A1')).toBe(7);
    expect(get('B1')).toBe(14);
  });

  it('is done at once when the target already holds', () => {
    const { goal } = seek('=A1*2', 2);
    expect(goal.done).toBe(true);
    expect(goal.iterations).toBe(0);
  });

  it('works in Manual calculation', () => {
    const { engine, set, get, at } = setupEngine();
    engine.setCalcSettings({ mode: 'manual' });
    set('A1', 1);
    set('B1', '=A1*4');
    const goal = new GoalSeek(engineHost(engine), {
      setCell: at('B1'),
      target: 10,
      changingCell: at('A1'),
    }).run();
    expect(goal.found).toBe(true);
    expect(get('A1')).toBeCloseTo(2.5, 3);
  });
});

describe('checkGoalSeek', () => {
  it('needs a formula in the set cell and a constant in the changing cell', () => {
    const { host, request, set } = seek('=A1', 1);
    expect(checkGoalSeek(host, request)).toBeUndefined();
    expect(checkGoalSeek(host, { ...request, setCell: request.changingCell })).toBe(
      MUST_CONTAIN_FORMULA,
    );
    set('A1', '=5');
    expect(checkGoalSeek(host, request)).toBe(MUST_CONTAIN_VALUE);
  });
});
