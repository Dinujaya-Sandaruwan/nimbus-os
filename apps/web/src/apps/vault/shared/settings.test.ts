import { describe, expect, it } from 'vitest';

import { FakeIo } from './data/fake-io';
import { DEFAULT_SETTINGS, readVaultSettings } from './settings';

const read = (tree: Record<string, string>) => readVaultSettings(new FakeIo(tree), '/v');

describe('readVaultSettings', () => {
  it('falls back to what Obsidian would do with nothing set', async () => {
    expect(await read({ '/v/a.md': '' })).toEqual(DEFAULT_SETTINGS);
  });

  it('shrugs off damaged files', async () => {
    expect(await read({ '/v/.obsidian/app.json': '{ not json' })).toEqual(DEFAULT_SETTINGS);
    expect(await read({ '/v/.obsidian/graph.json': '{"colorGroups":[3,{"query":""}]}' })).toEqual(
      DEFAULT_SETTINGS,
    );
  });

  it('reads the template folder and whether links are kept up to date', async () => {
    const settings = await read({
      '/v/.obsidian/app.json': '{"alwaysUpdateLinks":false}',
      '/v/.obsidian/templates.json': '{"folder":"/Stencils/"}',
    });
    expect(settings.alwaysUpdateLinks).toBe(false);
    expect(settings.templatesFolder).toBe('Stencils');
  });

  it('reads core daily notes', async () => {
    const settings = await read({
      '/v/.obsidian/daily-notes.json':
        '{"folder":"Days/","format":"YYYY/MM-DD","template":"T/Day"}',
    });
    expect(settings.daily).toEqual({ folder: 'Days', format: 'YYYY/MM-DD', template: 'T/Day' });
  });

  it('prefers Periodic Notes when it handles daily notes', async () => {
    const periodic = JSON.stringify({
      daily: { format: '', folder: 'Log/Days', template: 'T/Log.md', enabled: true },
    });
    const tree = {
      '/v/.obsidian/daily-notes.json': '{"folder":"Days"}',
      '/v/.obsidian/plugins/periodic-notes/data.json': periodic,
    };
    expect((await read(tree)).daily).toEqual({
      folder: 'Log/Days',
      format: 'YYYY-MM-DD',
      template: 'T/Log.md',
    });
    expect(
      (await read({ ...tree, '/v/.obsidian/community-plugins.json': '["calendar"]' })).daily.folder,
    ).toBe('Days');
  });

  it('ignores Periodic Notes with its daily notes off', async () => {
    const settings = await read({
      '/v/.obsidian/plugins/periodic-notes/data.json': '{"daily":{"folder":"X","enabled":false}}',
    });
    expect(settings.daily.folder).toBe('');
  });

  it('reads graph colour groups', async () => {
    const settings = await read({
      '/v/.obsidian/graph.json': JSON.stringify({
        colorGroups: [
          { query: 'path:Work', color: { a: 1, rgb: 0xff0080 } },
          { query: 'tag:#x', color: { a: 0.5, rgb: 255 } },
        ],
      }),
    });
    expect(settings.graphGroups).toEqual([
      { query: 'path:Work', color: '#ff0080' },
      { query: 'tag:#x', color: 'rgb(0 0 255 / 0.5)' },
    ]);
  });
});

describe('template date formats', () => {
  it('follow templates.json, and stay Obsidian’s own when it says nothing', async () => {
    const custom = await read({
      '/v/.obsidian/templates.json': '{"folder":"T","dateFormat":"DD/MM","timeFormat":"h:mm"}',
    });
    expect(custom.templateDateFormat).toBe('DD/MM');
    expect(custom.templateTimeFormat).toBe('h:mm');
    const plain = await read({ '/v/.obsidian/templates.json': '{"folder":"T"}' });
    expect(plain.templateDateFormat).toBe('YYYY-MM-DD');
    expect(plain.templateTimeFormat).toBe('HH:mm');
  });
});
