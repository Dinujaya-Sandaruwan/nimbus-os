/** A podcast as its RSS (or Atom) feed describes it. */
export interface Feed {
  /** The address the feed was read from. */
  url: string;
  title: string;
  author: string;
  /** Show notes as HTML from the feed; render with `notes.ts`, never directly. */
  description: string;
  link?: string;
  artwork?: string;
  categories: string[];
  language?: string;
  explicit: boolean;
  /** Serial shows are meant to be heard oldest first. */
  serial: boolean;
  /** Where the publisher says the feed has moved (`itunes:new-feed-url`). */
  newFeedUrl?: string;
  funding: Link[];
  episodes: Episode[];
}

export interface Link {
  url: string;
  label: string;
}

export type EpisodeType = 'full' | 'trailer' | 'bonus';

export interface Episode {
  /** The feed's own id for the episode (its guid), unique within the feed. */
  id: string;
  title: string;
  /** Show notes as HTML from the feed. */
  description: string;
  /** A line or two of plain text. */
  summary: string;
  /** Milliseconds since 1970, or 0 when the feed gives no date. */
  published: number;
  /** Seconds, when the feed says. */
  duration?: number;
  audio?: Enclosure;
  artwork?: string;
  link?: string;
  season?: number;
  number?: number;
  type: EpisodeType;
  explicit: boolean;
  /** JSON chapters (`podcast:chapters`). */
  chapters?: string;
  transcripts: Transcript[];
}

export interface Enclosure {
  url: string;
  type: string;
  /** Bytes, when the feed says (often wrong or 0). */
  length?: number;
}

export interface Transcript {
  url: string;
  type: string;
  language?: string;
}
