import { describe, expect, it } from 'vitest';

import { bestSystemVoice, rankedSystemVoices } from './system';

const voice = (name: string, lang: string, localService = true) => ({ name, lang, localService });

describe('bestSystemVoice', () => {
  it('prefers the better voices in the book language', () => {
    const voices = [
      voice('Basic', 'en-US'),
      voice('Ava (Premium)', 'en-US'),
      voice('Thomas (Enhanced)', 'fr-FR'),
    ];
    expect(bestSystemVoice(voices, 'en-US')?.name).toBe('Ava (Premium)');
    expect(bestSystemVoice(voices, 'fr')?.name).toBe('Thomas (Enhanced)');
  });

  it('accepts another region of the language over a good voice in the wrong one', () => {
    const voices = [voice('Google Natural', 'de-DE'), voice('Daniel', 'en-GB')];
    expect(bestSystemVoice(voices, 'en-US')?.name).toBe('Daniel');
  });

  it('avoids the novelty voices', () => {
    const voices = [voice('Zarvox', 'en-US'), voice('Samantha', 'en-US')];
    expect(bestSystemVoice(voices, 'en-US')?.name).toBe('Samantha');
  });

  it('has nothing to offer without voices', () => {
    expect(bestSystemVoice([], 'en')).toBeNull();
  });
});

describe('rankedSystemVoices', () => {
  const voices = [
    { name: 'Plain', lang: 'en-US' },
    { name: 'Zarvox', lang: 'en-US' },
    { name: 'Fine Natural', lang: 'en-GB' },
    { name: 'Autre', lang: 'fr-FR' },
  ];

  it('keeps the language, drops novelties and puts the best first', () => {
    expect(rankedSystemVoices(voices, 'en-US').map((voice) => voice.name)).toEqual(['Fine Natural', 'Plain']);
  });

  it('stops at the limit', () => {
    expect(rankedSystemVoices(voices, 'en', 1)).toHaveLength(1);
  });
});
