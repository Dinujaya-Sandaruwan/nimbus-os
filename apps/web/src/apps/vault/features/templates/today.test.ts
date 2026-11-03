import { describe, expect, it } from 'vitest';

import { FakeIo } from '../../shared/data/fake-io';

import { dailyPath, prepareToday } from './today';

const now = new Date(2026, 2, 4, 9, 30);
const daily = { folder: 'Log', format: 'YYYY-MM-DD', template: '' };

describe('dailyPath', () => {
  it('puts the note in the folder', () => {
    expect(dailyPath(daily, now)).toBe('Log/2026-03-04.md');
    expect(dailyPath({ ...daily, folder: '' }, now)).toBe('2026-03-04.md');
  });

  it('lets the format make folders', () => {
    expect(dailyPath({ ...daily, format: 'YYYY/MM/D' }, now)).toBe('Log/2026/03/4.md');
  });
});

describe('prepareToday', () => {
  it('finds the note if it exists', async () => {
    const io = new FakeIo({ '/v/Log/2026-03-04.md': 'written' });
    expect(await prepareToday(io, '/v', daily, now)).toEqual({
      rel: 'Log/2026-03-04.md',
      create: null,
    });
  });

  it('starts it empty without a template', async () => {
    const io = new FakeIo({ '/v/a.md': '' });
    expect((await prepareToday(io, '/v', daily, now)).create).toBe('');
  });

  it('fills in the template, with or without its extension in the setting', async () => {
    const io = new FakeIo({ '/v/T/Day.md': '# {{title}} {{date:MMM}}' });
    for (const template of ['T/Day', 'T/Day.md']) {
      expect((await prepareToday(io, '/v', { ...daily, template }, now)).create).toBe(
        '# 2026-03-04 Mar',
      );
    }
  });

  it('still makes the note when the template has gone', async () => {
    const io = new FakeIo({ '/v/a.md': '' });
    const made = await prepareToday(io, '/v', { ...daily, template: 'Gone' }, now);
    expect(made.create).toBe('');
  });
});
