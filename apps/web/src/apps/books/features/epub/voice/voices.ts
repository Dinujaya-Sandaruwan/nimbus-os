/** The natural voices on offer, chosen from the model's better-graded ones. */
export interface NaturalVoiceInfo {
  id: 'af_heart' | 'af_bella' | 'bf_emma' | 'am_michael' | 'bm_george';
  name: string;
  accent: string;
}

const HEART: NaturalVoiceInfo = { id: 'af_heart', name: 'Heart', accent: 'American' };

export const NATURAL_VOICES: NaturalVoiceInfo[] = [
  HEART,
  { id: 'af_bella', name: 'Bella', accent: 'American' },
  { id: 'am_michael', name: 'Michael', accent: 'American' },
  { id: 'bf_emma', name: 'Emma', accent: 'British' },
  { id: 'bm_george', name: 'George', accent: 'British' },
];

export function naturalVoice(id: string): NaturalVoiceInfo {
  return NATURAL_VOICES.find((voice) => voice.id === id) ?? HEART;
}

/** The model only speaks English. */
export function naturalVoiceSpeaks(language: string): boolean {
  return language === '' || /^en\b/i.test(language);
}
