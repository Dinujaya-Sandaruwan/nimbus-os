import { beforeEach, describe, expect, it } from 'vitest';

import { useNotificationsStore } from './notifications';
import { useSettingsStore } from './settings';

const store = () => useNotificationsStore.getState();

beforeEach(() => {
  useNotificationsStore.setState({ items: [], banners: [] });
  useSettingsStore.setState({ doNotDisturb: false });
});

describe('notifications', () => {
  it('adds notifications newest first and queues a banner', () => {
    store().notify({ appId: 'a', title: 'one' });
    const id = store().notify({ appId: 'b', title: 'two' });
    expect(store().items.map((n) => n.title)).toEqual(['two', 'one']);
    expect(store().banners).toContain(id);
  });

  it('skips banners in Do Not Disturb', () => {
    useSettingsStore.setState({ doNotDisturb: true });
    store().notify({ appId: 'a', title: 'quiet' });
    expect(store().items).toHaveLength(1);
    expect(store().banners).toHaveLength(0);
  });

  it('clears one app or everything', () => {
    store().notify({ appId: 'a', title: '1' });
    store().notify({ appId: 'b', title: '2' });
    store().clear('a');
    expect(store().items.map((n) => n.appId)).toEqual(['b']);
    store().clear();
    expect(store().items).toHaveLength(0);
  });
});
