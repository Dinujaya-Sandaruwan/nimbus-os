import { describe, expect, it } from 'vitest';

import { FeedError, parseDate, parseDuration, parseFeed, plainText } from './parse';

const RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"
  xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"
  xmlns:content="http://purl.org/rss/1.0/modules/content/"
  xmlns:podcast="https://podcastindex.org/namespace/1.0"
  xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Night Signals</title>
    <link>https://nightsignals.example</link>
    <atom:link href="https://anchor.fm/s/abc/podcast/rss" rel="self"/>
    <description><![CDATA[<p>Stories from the <b>radio</b> dark.</p>]]></description>
    <language>en-us</language>
    <itunes:author>Ada Wave</itunes:author>
    <itunes:image href="https://cdn.example/show.jpg"/>
    <itunes:category text="Society &amp; Culture"><itunes:category text="Documentary"/></itunes:category>
    <itunes:explicit>false</itunes:explicit>
    <itunes:type>serial</itunes:type>
    <itunes:new-feed-url>https://feeds.example/night</itunes:new-feed-url>
    <podcast:funding url="https://support.example">Buy us a coffee</podcast:funding>
    <item>
      <title>Episode 1: Static</title>
      <guid isPermaLink="false">ep-1</guid>
      <pubDate>Mon, 01 Jan 2024 08:00:00 GMT</pubDate>
      <description>Plain description</description>
      <content:encoded><![CDATA[<p>Richer <a href="https://x.example">notes</a></p>]]></content:encoded>
      <enclosure url="https://cdn.example/1.mp3" length="12345" type="audio/mpeg"/>
      <itunes:duration>1:02:03</itunes:duration>
      <itunes:season>1</itunes:season>
      <itunes:episode>1</itunes:episode>
      <itunes:episodeType>full</itunes:episodeType>
      <itunes:explicit>yes</itunes:explicit>
      <podcast:chapters url="/chapters/1.json" type="application/json+chapters"/>
      <podcast:transcript url="https://cdn.example/1.vtt" type="text/vtt" language="en"/>
    </item>
    <item>
      <title>Trailer</title>
      <pubDate>Sun, 31 Dec 2023 08:00:00 GMT</pubDate>
      <enclosure url="trailer.m4a" type="audio/x-m4a"/>
      <itunes:episodeType>trailer</itunes:episodeType>
      <itunes:duration>95</itunes:duration>
      <itunes:image href="https://cdn.example/trailer.jpg"/>
    </item>
    <item>
      <title>Episode 2: Noise</title>
      <guid>ep-2</guid>
      <pubDate>Mon, 08 Jan 2024 08:00:00 GMT</pubDate>
      <enclosure url="https://cdn.example/2.mp3" type="audio/mpeg"/>
    </item>
    <item><title>Duplicate</title><guid>ep-2</guid></item>
  </channel>
</rss>`;

describe('parseFeed', () => {
  const feed = parseFeed(RSS, 'https://anchor.fm/s/abc/podcast/rss');

  it('reads the show', () => {
    expect(feed).toMatchObject({
      title: 'Night Signals',
      author: 'Ada Wave',
      link: 'https://nightsignals.example/',
      artwork: 'https://cdn.example/show.jpg',
      categories: ['Society & Culture', 'Documentary'],
      language: 'en-us',
      explicit: false,
      serial: true,
      newFeedUrl: 'https://feeds.example/night',
      funding: [{ url: 'https://support.example/', label: 'Buy us a coffee' }],
    });
    expect(feed.description).toContain('<b>radio</b>');
  });

  it('lists episodes newest first, once each', () => {
    expect(feed.episodes.map((e) => e.title)).toEqual([
      'Episode 2: Noise',
      'Episode 1: Static',
      'Trailer',
    ]);
  });

  it('reads an episode', () => {
    const episode = feed.episodes.find((e) => e.id === 'ep-1');
    expect(episode).toMatchObject({
      published: Date.UTC(2024, 0, 1, 8),
      duration: 3723,
      audio: { url: 'https://cdn.example/1.mp3', type: 'audio/mpeg', length: 12345 },
      season: 1,
      number: 1,
      type: 'full',
      explicit: true,
      chapters: 'https://anchor.fm/chapters/1.json',
      transcripts: [{ url: 'https://cdn.example/1.vtt', type: 'text/vtt', language: 'en' }],
    });
    expect(episode?.description).toContain('Richer');
    expect(episode?.summary).toBe('Richer notes');
  });

  it('resolves relative addresses and falls back to the audio as the id', () => {
    const trailer = feed.episodes.find((e) => e.title === 'Trailer');
    expect(trailer).toMatchObject({
      id: 'https://anchor.fm/s/abc/podcast/trailer.m4a',
      type: 'trailer',
      duration: 95,
      artwork: 'https://cdn.example/trailer.jpg',
    });
  });

  it('forgives bare ampersands', () => {
    const loose = parseFeed(
      '<rss><channel><title>Tom & Jerry</title><item><title>A & B</title><enclosure url="https://a.example/x.mp3?a=1&b=2" type="audio/mpeg"/></item></channel></rss>',
      'https://a.example/feed',
    );
    expect(loose.title).toBe('Tom & Jerry');
    expect(loose.episodes[0]?.audio?.url).toBe('https://a.example/x.mp3?a=1&b=2');
  });

  it('reads Atom feeds', () => {
    const atom = parseFeed(
      `<feed xmlns="http://www.w3.org/2005/Atom">
        <title>Atom Show</title><author><name>Kim</name></author>
        <logo>https://a.example/logo.png</logo>
        <entry>
          <id>urn:1</id><title>First</title><updated>2024-02-01T10:00:00Z</updated>
          <summary>Hello</summary>
          <link rel="enclosure" href="/1.ogg" type="audio/ogg" length="99"/>
          <link href="https://a.example/1"/>
        </entry>
      </feed>`,
      'https://a.example/atom.xml',
    );
    expect(atom).toMatchObject({ title: 'Atom Show', author: 'Kim' });
    expect(atom.episodes[0]).toMatchObject({
      id: 'urn:1',
      audio: { url: 'https://a.example/1.ogg', type: 'audio/ogg', length: 99 },
      link: 'https://a.example/1',
      published: Date.UTC(2024, 1, 1, 10),
    });
  });

  it('refuses what is not a feed', () => {
    expect(() => parseFeed('<html><body>Hi</body></html>', 'https://a.example')).toThrow(FeedError);
    expect(() => parseFeed('not xml at all <', 'https://a.example')).toThrow(FeedError);
  });
});

describe('parseDuration', () => {
  it.each([
    ['1:02:03', 3723],
    ['62:03', 3723],
    ['3723', 3723],
    ['3723.4', 3723],
    ['00:45:00.000', 2700],
    ['', undefined],
    ['soon', undefined],
    ['0', undefined],
  ])('%s → %s', (value, seconds) => {
    expect(parseDuration(value)).toBe(seconds);
  });
});

describe('parseDate', () => {
  it('reads RSS and ISO dates', () => {
    expect(parseDate('Mon, 01 Jan 2024 08:00:00 GMT')).toBe(Date.UTC(2024, 0, 1, 8));
    expect(parseDate('2024-01-01T08:00:00Z')).toBe(Date.UTC(2024, 0, 1, 8));
    expect(parseDate('Monday, 01 Jan 2024 08:00:00 +0000')).toBe(Date.UTC(2024, 0, 1, 8));
    expect(parseDate('whenever')).toBe(0);
  });
});

describe('plainText', () => {
  it('flattens HTML and shortens it', () => {
    expect(plainText('<p>One</p><p>Two<br>Three</p>')).toBe('One Two Three');
    expect(plainText('a'.repeat(20), 10)).toBe(`${'a'.repeat(9)}…`);
  });
});
