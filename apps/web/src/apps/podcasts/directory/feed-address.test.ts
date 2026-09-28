import { describe, expect, it } from 'vitest';

import { feedAddress } from './feed-address';

describe('feedAddress', () => {
  it('takes web addresses as they are', () => {
    expect(feedAddress(' https://anchor.fm/s/abc/podcast/rss ')).toBe(
      'https://anchor.fm/s/abc/podcast/rss',
    );
    expect(feedAddress('http://example.com/feed.xml')).toBe('http://example.com/feed.xml');
  });

  it('turns podcast app schemes into https', () => {
    expect(feedAddress('feed://example.com/rss')).toBe('https://example.com/rss');
    expect(feedAddress('itpc://example.com/rss')).toBe('https://example.com/rss');
    expect(feedAddress('podcast://example.com/rss')).toBe('https://example.com/rss');
  });

  it('adds https to a bare domain with a path', () => {
    expect(feedAddress('feeds.example.com/show')).toBe('https://feeds.example.com/show');
  });

  it('leaves searches alone', () => {
    expect(feedAddress('history podcast')).toBeNull();
    expect(feedAddress('serial')).toBeNull();
    expect(feedAddress('example.com')).toBeNull();
    expect(feedAddress('ftp://example.com/rss')).toBeNull();
  });
});
