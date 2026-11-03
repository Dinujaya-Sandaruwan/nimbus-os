import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';

import { keepSession, minimalChange, takeSession, type Session } from './sessions';

const session = (doc: string) =>
  ({ state: EditorState.create({ doc }), env: { current: null }, ratio: 0 }) as unknown as Session;

describe('sessions', () => {
  it('hands a kept session back once', () => {
    keepSession('a', session('kept'));
    expect(takeSession('a')?.state.doc.toString()).toBe('kept');
    expect(takeSession('a')).toBeUndefined();
  });

  it('forgets the longest unused first', () => {
    keepSession('first', session('1'));
    keepSession('second', session('2'));
    keepSession('first', session('1 again'));
    for (let i = 0; i < 23; i++) keepSession(`n${i}`, session(''));
    expect(takeSession('second')).toBeUndefined();
    expect(takeSession('first')?.state.doc.toString()).toBe('1 again');
  });
});

describe('minimalChange', () => {
  const apply = (before: string, after: string) => {
    const change = minimalChange(before, after);
    return change ? before.slice(0, change.from) + change.insert + before.slice(change.to) : before;
  };

  it('finds nothing between equal texts', () => {
    expect(minimalChange('same', 'same')).toBeNull();
  });

  it('touches only what differs', () => {
    expect(minimalChange('one two three', 'one 2 three')).toEqual({ from: 4, to: 7, insert: '2' });
    expect(minimalChange('ab', 'axb')).toEqual({ from: 1, to: 1, insert: 'x' });
    expect(minimalChange('axb', 'ab')).toEqual({ from: 1, to: 2, insert: '' });
  });

  it.each([
    ['aaa', 'aa'],
    ['aa', 'aaa'],
    ['', 'new'],
    ['old', ''],
    ['abab', 'ab'],
    ['සිංහල', 'සිංහල අකුරු'],
  ])('rebuilds %j into %j', (before, after) => {
    expect(apply(before, after)).toBe(after);
  });
});
