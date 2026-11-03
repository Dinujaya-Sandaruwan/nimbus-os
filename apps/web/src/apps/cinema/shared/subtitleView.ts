/** What else is on screen, which decides where a subtitle line can go. */
export interface SubtitleView {
  /** The controls are showing, so lines sit above them. */
  raised: boolean;
  /** A panel is open at the right, so lines keep to the space left of it. */
  beside: boolean;
  /** The timeline's preview picture is up, and lines step aside for it. */
  peeking: boolean;
  /** The subtitle settings are open: with nothing being said, show a line to judge them by. */
  sample: boolean;
}
