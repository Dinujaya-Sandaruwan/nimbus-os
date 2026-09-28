import { beforeEach, describe, expect, it } from 'vitest';

import type { Episode, Feed } from '../feeds/types';

import {
  addToHistory,
  clearHistory,
  dequeue,
  enqueue,
  episodeKey,
  forgetDownload,
  markPlayed,
  markSeen,
  moveFeed,
  moveInQueue,
  refOf,
  resetLibrary,
  resumeAt,
  setDownload,
  setProgress,
  subscribe,
  toggleSaved,
  unsubscribe,
  useLibrary,
} from './store';

const episode = (id: string, published: number): Episode => ({
  id,
  title: `Episode ${id}`,
  description: '',
  summary: '',
  published,
  type: 'full',
  explicit: false,
  transcripts: [],
});

const FEED: Feed = {
  url: 'https://feeds.example/show',
  title: 'Show',
  author: 'Host',
  description: '',
  categories: [],
  explicit: false,
  serial: false,
  funding: [],
  episodes: [episode('b', 2000), episode('a', 1000)],
};

const [B, A] = FEED.episodes.map((e) => refOf(FEED, e)) as [
  ReturnType<typeof refOf>,
  ReturnType<typeof refOf>,
];

beforeEach(() => resetLibrary());

describe('subscriptions', () => {
  it('follows and unfollows a show', () => {
    subscribe(FEED);
    expect(useLibrary.getState().subscriptions[FEED.url]).toMatchObject({
      title: 'Show',
      newest: 2000,
      seen: 2000,
      unseen: 0,
    });
    unsubscribe(FEED.url);
    expect(useLibrary.getState().subscriptions).toEqual({});
  });

  it('clears the new-episode count once the show is opened', () => {
    subscribe(FEED);
    useLibrary.setState((s) => ({
      subscriptions: { [FEED.url]: { ...s.subscriptions[FEED.url]!, unseen: 3 } },
    }));
    markSeen({ ...FEED, episodes: [episode('c', 3000), ...FEED.episodes] });
    expect(useLibrary.getState().subscriptions[FEED.url]).toMatchObject({ unseen: 0, seen: 3000 });
  });

  it('carries everything along when a feed moves', () => {
    subscribe(FEED);
    enqueue(A);
    setProgress(A.key, 60);
    moveFeed(FEED.url, 'https://new.example/feed');
    const state = useLibrary.getState();
    const moved = episodeKey('https://new.example/feed', 'a');
    expect(Object.keys(state.subscriptions)).toEqual(['https://new.example/feed']);
    expect(state.queue).toEqual([moved]);
    expect(state.progress[moved]?.position).toBe(60);
    expect(state.snapshots[moved]?.show.feedUrl).toBe('https://new.example/feed');
  });
});

describe('progress', () => {
  it('remembers where the listener got to', () => {
    setProgress(A.key, 120, 3600);
    expect(resumeAt(A.key)).toBe(120);
  });

  it('counts an episode as played near its end', () => {
    setProgress(A.key, 3590, 3600);
    expect(useLibrary.getState().progress[A.key]).toMatchObject({ played: true, position: 0 });
    expect(resumeAt(A.key)).toBe(0);
  });

  it('marks episodes played and unplayed', () => {
    setProgress(A.key, 300, 3600);
    markPlayed([A.key, B.key]);
    expect(useLibrary.getState().progress[A.key]).toMatchObject({ played: true, duration: 3600 });
    markPlayed([A.key], false);
    expect(useLibrary.getState().progress[A.key]?.played).toBe(false);
  });
});

describe('Up Next', () => {
  it('adds to the end or right after what is playing', () => {
    enqueue(A);
    enqueue(B, 'next');
    expect(useLibrary.getState().queue).toEqual([B.key, A.key]);
    const c = refOf(FEED, episode('c', 3000));
    enqueue(c, 'next', B.key);
    expect(useLibrary.getState().queue).toEqual([B.key, c.key, A.key]);
  });

  it('reorders and removes, forgetting snapshots nothing uses', () => {
    enqueue(A);
    enqueue(B);
    moveInQueue(B.key, 0);
    expect(useLibrary.getState().queue).toEqual([B.key, A.key]);
    dequeue(A.key);
    expect(Object.keys(useLibrary.getState().snapshots)).toEqual([B.key]);
  });
});

describe('history, saved and downloads', () => {
  it('keeps the most recent first, once each', () => {
    addToHistory(A);
    addToHistory(B);
    addToHistory(A);
    expect(useLibrary.getState().history).toEqual([A.key, B.key]);
    clearHistory();
    expect(useLibrary.getState().snapshots).toEqual({});
  });

  it('saves and unsaves', () => {
    toggleSaved(A);
    expect(useLibrary.getState().saved).toEqual([A.key]);
    toggleSaved(A);
    expect(useLibrary.getState().saved).toEqual([]);
  });

  it('keeps a snapshot while anything refers to the episode', () => {
    setDownload(A, { path: '/home/user/Podcasts/Show/a.mp3', size: 10, added: 1 });
    addToHistory(A);
    forgetDownload(A.key);
    expect(useLibrary.getState().snapshots[A.key]).toBeDefined();
  });
});
