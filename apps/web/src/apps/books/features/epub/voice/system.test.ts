import { describe, expect, it } from 'vitest';

import { bestSystemVoice } from './system';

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
