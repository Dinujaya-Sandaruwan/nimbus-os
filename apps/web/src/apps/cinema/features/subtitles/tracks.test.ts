import { describe, expect, it } from 'vitest';

import {
  delayLabel,
  describeName,
  secondSource,
  sortSources,
  sourceFromName,
  stemOf,
  withDistinctLabel,
} from './tracks';

const named = (name: string, film = 'Some Film (2016)') =>
  sourceFromName(name, `/x/${name}`, film)!;

describe('delayLabel', () => {
  it('says which way the lines moved', () => {
    expect(delayLabel(0)).toBe('In sync');
    expect(delayLabel(0.25)).toBe('0.25 s later');
    expect(delayLabel(-1.5)).toBe('1.50 s earlier');
  });
});

describe('describeName', () => {
  it('reads the language from the end of the name', () => {
    expect(describeName('Some Film.en.srt')).toEqual({
      label: 'English',
      language: 'en',
      machine: false,
    });
    expect(describeName('Some Film (2016).si.machine.srt')).toEqual({
      label: 'Sinhala (machine translation)',
      language: 'si',
      machine: true,
    });
  });

  it('keeps a name that says nothing about language', () => {
    expect(describeName('director commentary.vtt')).toEqual({
      label: 'director commentary',
      language: null,
      machine: false,
    });
  });
});

describe('sourceFromName', () => {
  it('names a language from the end of the file name', () => {
    expect(named('Some Film (2016).en.srt').label).toBe('English');
    expect(named('Some Film (2016).si.srt')).toMatchObject({ label: 'Sinhala', language: 'si' });
    expect(named('Some Film (2016)_sinhala.ass').language).toBe('si');
    expect(named('Some Film (2016).vtt').label).toBe('Subtitles');
    expect(named('Some Film (2016).fr-CA.srt')).toMatchObject({ label: 'fr-CA', language: null });
  });

  it("says when it's a machine's translation", () => {
    const source = named('Some Film (2016).si.machine.srt');
    expect(source.machine).toBe(true);
    expect(source.label).toBe('Sinhala (machine translation)');
    expect(source.language).toBe('si');
  });

  it("leaves out other films' files and other kinds of file", () => {
    expect(sourceFromName('Other.en.srt', '/x', 'Some Film')).toBeNull();
    expect(sourceFromName('Some Film 2.en.srt', '/x', 'Some Film 2 Part')).toBeNull();
    expect(sourceFromName('Some Filmic.en.srt', '/x', 'Some Film')).toBeNull();
    expect(sourceFromName('Some Film.mkv', '/x', 'Some Film')).toBeNull();
  });
});

describe('sortSources', () => {
  it('puts what a person wrote before what a machine did', () => {
    const sorted = sortSources([
      named('Some Film (2016).si.machine.srt'),
      named('Some Film (2016).si.srt'),
      named('Some Film (2016).en.srt'),
    ]);
    expect(sorted.map((source) => source.label)).toEqual([
      'English',
      'Sinhala',
      'Sinhala (machine translation)',
    ]);
  });
});

describe('stemOf', () => {
  it('takes off the last extension only', () => {
    expect(stemOf('a.b.mkv')).toBe('a.b');
    expect(stemOf('.hidden')).toBe('.hidden');
    expect(stemOf('plain')).toBe('plain');
  });
});

describe('secondSource', () => {
  const english = named('Some Film (2016).en.srt');
  const sinhala = named('Some Film (2016).si.machine.srt');

  it('finds the language wanted', () => {
    expect(secondSource([english, sinhala], 'si', english)).toBe(sinhala);
  });

  it('never picks what the first line already shows', () => {
    expect(secondSource([english, sinhala], 'si', sinhala)).toBeNull();
  });

  it('gives nothing when it is off or the film lacks that language', () => {
    expect(secondSource([english, sinhala], 'off', english)).toBeNull();
    expect(secondSource([english], 'si', english)).toBeNull();
  });
});

describe('withDistinctLabel', () => {
  const inFolder = {
    id: 'a',
    label: 'English',
    language: 'en',
    machine: false,
    path: '/a',
    cues: null,
  };
  const added = { ...inFolder, id: 'b', path: '/b', fileName: 'Some Film.en' };

  it('names a file after itself when the list already has its label', () => {
    expect(withDistinctLabel(added, [inFolder]).label).toBe('English (Some Film.en)');
  });

  it('leaves a label nothing else uses', () => {
    expect(withDistinctLabel(added, []).label).toBe('English');
    expect(withDistinctLabel({ ...added, label: 'Sinhala' }, [inFolder]).label).toBe('Sinhala');
  });

  it('leaves a track with no file name', () => {
    expect(withDistinctLabel({ ...inFolder, id: 'c' }, [inFolder]).label).toBe('English');
  });
});
