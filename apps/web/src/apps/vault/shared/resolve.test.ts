import { describe, expect, it } from 'vitest';

import { folderOf, noteTitle, Resolver } from './resolve';

const vault = new Resolver([
  'Home.md',
  'Daily/2026-01-01.md',
  'Projects/Plan.md',
  'Projects/Sub/Plan.md',
  'Archive/Plan.md',
  'Archive/Deep/Only Here.md',
  'Attachments/pic.png',
  'Attachments/pic two.PNG',
  'Other/pic.png',
]);

describe('Resolver', () => {
  it('finds a note by its bare name, whatever the case', () => {
    expect(vault.resolve('Home', 'Daily/2026-01-01.md')).toBe('Home.md');
    expect(vault.resolve('home.md', 'Projects/Plan.md')).toBe('Home.md');
    expect(vault.resolve('only here', 'Home.md')).toBe('Archive/Deep/Only Here.md');
  });

  it('settles a shared name in favour of the linking note’s folder', () => {
    expect(vault.resolve('Plan', 'Projects/Sub/Plan.md')).toBe('Projects/Sub/Plan.md');
    expect(vault.resolve('Plan', 'Archive/Deep/Only Here.md')).toBe('Archive/Plan.md');
  });

  it('otherwise takes the one nearest the root', () => {
    expect(vault.resolve('Plan', 'Home.md')).toBe('Archive/Plan.md');
    expect(vault.resolve('pic.png', 'Home.md')).toBe('Other/pic.png');
  });

  it('follows paths from the root, partial paths and relative paths', () => {
    expect(vault.resolve('Projects/Sub/Plan', 'Home.md')).toBe('Projects/Sub/Plan.md');
    expect(vault.resolve('/Projects/Plan', 'Home.md')).toBe('Projects/Plan.md');
    expect(vault.resolve('Sub/Plan', 'Home.md')).toBe('Projects/Sub/Plan.md');
    expect(vault.resolve('./Sub/Plan', 'Projects/Plan.md')).toBe('Projects/Sub/Plan.md');
    expect(vault.resolve('../Home', 'Projects/Plan.md')).toBe('Home.md');
    expect(vault.resolve('../../../Home', 'Projects/Plan.md')).toBeNull();
  });

  it('needs an attachment’s extension, and accepts any case', () => {
    expect(vault.resolve('Attachments/pic.png', 'Home.md')).toBe('Attachments/pic.png');
    expect(vault.resolve('pic two.png', 'Home.md')).toBe('Attachments/pic two.PNG');
    expect(vault.resolve('pic', 'Home.md')).toBeNull();
  });

  it('takes an empty target to mean the same note, for [[#heading]]', () => {
    expect(vault.resolve('', 'Projects/Plan.md')).toBe('Projects/Plan.md');
  });

  it('says so when nothing matches', () => {
    expect(vault.resolve('Nope', 'Home.md')).toBeNull();
    expect(vault.resolve('Nope/Plan', 'Home.md')).toBeNull();
  });
});

describe('path helpers', () => {
  it('split vault paths', () => {
    expect(folderOf('a/b/c.md')).toBe('a/b');
    expect(folderOf('c.md')).toBe('');
    expect(noteTitle('a/b/c.d.md')).toBe('c.d');
  });
});
