/** What else is on screen, which decides where a subtitle line can go. */
export interface SubtitleView {
  /** What the player's controls need at the bottom, whether they're showing or not. */
  clearance: number;
  /** How tall the picture is in the space given, for finding the black bars around it. */
  pictureHeight: (box: { width: number; height: number }) => number;
  /** A panel is open at the right, so lines keep to the space left of it. */
  beside: boolean;
  /** The timeline's preview picture is up, and lines step aside for it. */
  peeking: boolean;
  /** The subtitle settings are open: with nothing being said, show a line to judge them by. */
  sample: boolean;
}
