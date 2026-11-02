import nspell from 'nspell';
import { describe, expect, it } from 'vitest';

import usAff from '../../../../../node_modules/dictionary-en/index.aff?raw';
import usDic from '../../../../../node_modules/dictionary-en/index.dic?raw';
import gbAff from '../../../../../node_modules/dictionary-en-gb/index.aff?raw';
import gbDic from '../../../../../node_modules/dictionary-en-gb/index.dic?raw';
import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { dictionaryFor } from './speller';
import { findWords, normalWord, wordsInText } from './words';

const texts = (line: string) => wordsInText(line).map((found) => found.word);

describe('finding words', () => {
  it('takes the words of a sentence, with their apostrophes', () => {
    expect(texts("It’s the dog's 'bone', isn't it?")).toEqual([
      'It’s',
      'the',
      "dog's",
      'bone',
      "isn't",
      'it',
    ]);
  });

  it('leaves what Word leaves unchecked', () => {
    expect(texts('NASA H2O a x_y iPhone JavaScript ok')).toEqual(['ok']);
  });

  it('leaves addresses alone', () => {
    expect(texts('see https://exmaple.com/pth or me@exmaple.com or www.exmaple.org ok')).toEqual([
      'see',
      'or',
      'or',
      'ok',
    ]);
  });

  it('splits hyphenated words', () => {
    expect(texts('well-known')).toEqual(['well', 'known']);
  });

  it('places words by document position, past tabs and across formatting', () => {
    const { paragraph } = schema.nodes;
    const bold = schema.marks.bold.create();
    const doc = createDocument();
    const filled = doc.copy(
      doc.content.replaceChild(
        0,
        paragraph.create(null, [
          schema.text('wor'),
          schema.text('ds', [bold]),
          schema.nodes.tab.create(),
          schema.text(' next'),
        ]),
      ),
    );
    const found = findWords(filled);
    expect(found.map((range) => range.word)).toEqual(['words', 'next']);
    expect(found.map((range) => filled.textBetween(range.from, range.to))).toEqual([
      'words',
      'next',
    ]);
  });
});

describe('choosing a dictionary', () => {
  it('goes by language and region', () => {
    expect(dictionaryFor('en-US')).toBe('en-US');
    expect(dictionaryFor('en-CA')).toBe('en-US');
    expect(dictionaryFor('en-GB')).toBe('en-GB');
    expect(dictionaryFor('en-AU')).toBe('en-GB');
    expect(dictionaryFor('fr-FR')).toBeNull();
  });
});

describe('the dictionaries themselves', () => {
  it('tells right from wrong and offers corrections', () => {
    const us = nspell({ aff: usAff, dic: usDic });
    for (const word of ['The', 'color', "dog's", normalWord('it’s')]) {
      expect(us.correct(word), word).toBe(true);
    }
    expect(us.correct('recieve')).toBe(false);
    expect(us.suggest('recieve')).toContain('receive');
  });

  it('spells British as British', () => {
    const gb = nspell({ aff: gbAff, dic: gbDic });
    expect(gb.correct('colour')).toBe(true);
    expect(gb.correct('recieve')).toBe(false);
  });
});
