/** App Center's Education category. */
import {
  Atom,
  CaseSensitive,
  Divide,
  Earth,
  GraduationCap,
  Keyboard,
  Languages,
  Layers,
  Lightbulb,
  MapIcon,
  Mic,
  Music2,
  Orbit,
  Paintbrush,
  Shuffle,
  SpellCheck,
  Triangle,
  Turtle,
  Workflow,
} from 'lucide-react';

import { entriesIn, type CatalogEntry } from './types';

const app = entriesIn('education');

export const EDUCATION: CatalogEntry[] = [
  app('tuxpaint', 'Tux Paint', 'Drawing for young artists', Paintbrush),
  app('gcompris-qt', 'GCompris', 'Over a hundred activities for children', GraduationCap),
  app('kturtle', 'KTurtle', 'Learn to program by steering a turtle', Turtle),
  app('ktouch', 'KTouch', 'Learn to type with ten fingers', Keyboard),
  app('marble', 'Marble', 'A virtual globe and world atlas', Earth),
  app('kgeography', 'KGeography', 'Learn countries, capitals and flags', MapIcon),
  app('kalzium', 'Kalzium', 'The periodic table, explained', Atom),
  app('kig', 'Kig', 'Interactive geometry constructions', Triangle),
  app('kbruch', 'KBruch', 'Practise working with fractions', Divide),
  app('klettres', 'KLettres', 'Learn the alphabet and its sounds', CaseSensitive),
  app('kwordquiz', 'KWordQuiz', 'Flash cards for learning words', Layers),
  app('parley', 'Parley', 'Vocabulary trainer with spaced repetition', Languages),
  app('kanagram', 'Kanagram', 'Unscramble the letters to find the word', Shuffle),
  app('khangman', 'KHangMan', 'Guess the word one letter at a time', SpellCheck),
  app('blinken', 'Blinken', 'Remember the sequence of lights', Lightbulb),
  app('artikulate', 'Artikulate', 'Improve your pronunciation', Mic),
  app('kiten', 'Kiten', 'Japanese reference and study tool', Languages),
  app('minuet', 'Minuet', 'Ear training for musicians', Music2),
  app('step', 'Step', 'Play with a physics simulator', Orbit),
  app('rocs', 'Rocs', 'Explore graph theory', Workflow),
];
