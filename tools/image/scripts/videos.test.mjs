import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  chaptersFrom,
  cleanTitle,
  filmFacts,
  pictureBox,
  posterFrom,
  posterFromWikipedia,
  previewSheets,
  splitTitle,
  VIDEO_FILE,
  wikipediaPages,
} from './videos.mjs';

test('takes a release name down to a title and year', () => {
  assert.equal(cleanTitle('Some.Film.2016.1080p.BluRay.x264.GRP.mkv'), 'Some Film (2016)');
  assert.equal(
    cleanTitle('Other Film (2015 REPACK (1080p x265 - X [Y].mkv-xpost.mkv'),
    'Other Film (2015)',
  );
  assert.equal(cleanTitle('A.Third.One.2017.720p.HDRip (site.net).mkv'), 'A Third One (2017)');
  assert.equal(cleanTitle('Video.mp4'), 'Video');
  assert.equal(cleanTitle('home_movie.webm'), 'home movie');
});

test('does not mistake a film named for a year', () => {
  assert.equal(cleanTitle('1917.2019.1080p.mkv'), '1917 (2019)');
  assert.equal(cleanTitle('2012.mkv'), '2012');
});

test('splits a title for looking it up', () => {
  assert.deepEqual(splitTitle('Some Film (2016)'), { name: 'Some Film', year: 2016 });
  assert.deepEqual(splitTitle('Video'), { name: 'Video', year: null });
});

test('knows the types it stores as they are', () => {
  for (const name of ['a.mkv', 'b.MP4', 'c.webm', 'd.mov', 'e.m4v']) assert.match(name, VIDEO_FILE);
  assert.doesNotMatch('a.avi', VIDEO_FILE);
});

test('counts the sheets of small pictures', () => {
  assert.equal(previewSheets(90), 1);
  assert.equal(previewSheets(1000), 1);
  assert.equal(previewSheets(1001), 2);
  assert.equal(previewSheets(7091.394), 8);
});

test('reads chapters and picture facts from ffprobe', () => {
  const probe = {
    format: { duration: '90.5' },
    streams: [
      { codec_type: 'audio' },
      { codec_type: 'video', width: 1280, height: 536, codec_name: 'h264' },
    ],
    chapters: [{ start_time: '0.000', tags: { title: ' Opening ' } }, { start_time: '60.5' }],
  };
  assert.deepEqual(chaptersFrom(probe), [
    { title: 'Opening', start: 0 },
    { title: 'Chapter 2', start: 60.5 },
  ]);
  assert.deepEqual(filmFacts(probe), { duration: 90.5, width: 1280, height: 536, codec: 'h264' });
  assert.deepEqual(chaptersFrom({}), []);
});

test('takes a poster only for the same title around the same year', () => {
  const results = [
    {
      trackName: 'Some Film: The Sequel',
      releaseDate: '2016-01-01',
      artworkUrl100: 'x/100x100bb.jpg',
    },
    { trackName: 'Some Film', releaseDate: '1980-01-01', artworkUrl100: 'y/100x100bb.jpg' },
    { trackName: 'Some-Film', releaseDate: '2017-01-01', artworkUrl100: 'z/100x100bb.jpg' },
  ];
  assert.equal(posterFrom(results, 'Some Film (2016)'), 'z/600x600bb.jpg');
  assert.equal(posterFrom(results, 'Nothing Like It (2016)'), null);
});

test('finds the picture between bars baked into a film', () => {
  const log = 'x crop=1920:400:0:340 y\nx crop=1918:800:2:140 y\nx crop=1920:804:0:138 y';
  assert.deepEqual(pictureBox(log, 1920, 1080), { width: 1920, height: 804, x: 0, y: 138 });
});

test('leaves a film alone when it has no bars or only dark scenes', () => {
  assert.equal(pictureBox('crop=1920:1080:0:0', 1920, 1080), null);
  assert.equal(pictureBox('crop=1920:64:0:508', 1920, 1080), null);
  assert.equal(pictureBox('crop=300:800:800:140', 1920, 1080), null);
  assert.equal(pictureBox('nothing here', 1920, 1080), null);
});

test('tries the most exact Wikipedia page first', () => {
  assert.deepEqual(wikipediaPages('Some Film (2016)'), [
    'Some_Film_(2016_film)',
    'Some_Film_(film)',
    'Some_Film',
  ]);
});

test('takes a Wikipedia picture only from a page about the film', () => {
  const page = (description, width = 300, height = 450) => ({
    description,
    originalimage: { source: 'z.jpg', width, height },
  });
  assert.equal(posterFromWikipedia(page('2016 film by Someone'), 'Some Film (2016)'), 'z.jpg');
  assert.equal(posterFromWikipedia(page('2017 American film'), 'Some Film (2016)'), 'z.jpg');
  assert.equal(posterFromWikipedia(page('1950 film'), 'Some Film (2016)'), null);
  assert.equal(posterFromWikipedia(page('Town in Ohio'), 'Some Film (2016)'), null);
  assert.equal(posterFromWikipedia({ description: 'A 2016 film' }, 'Some Film (2016)'), null);
  assert.equal(posterFromWikipedia(page('2016 film', 420, 236), 'Some Film (2016)'), null);
});
