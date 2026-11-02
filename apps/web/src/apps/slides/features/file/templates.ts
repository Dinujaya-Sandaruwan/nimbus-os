/** What a new presentation can start from: a blank deck or a few worked examples. */
import { blankDeck, para, slideFromLayout } from '../../shared/model/defaults';
import { applyThemeDef, themeById } from '../../shared/model/themes';
import type { Deck, Layout, Para, Slide } from '../../shared/model/types';

export interface Template {
  id: string;
  name: string;
  build: () => Deck;
}

type Text = string | (string | [string, number])[];

function paras(text: Text): Para[] {
  if (typeof text === 'string') return [para(text)];
  return text.map((line) => (typeof line === 'string' ? para(line) : para(line[0], line[1])));
}

/** A slide on a layout with text in its placeholders, in the order they're laid out. */
function slide(deck: Deck, type: NonNullable<Layout['type']>, ...texts: Text[]): Slide {
  const layout = deck.layouts.find((each) => each.type === type) ?? deck.layouts[0];
  if (!layout) throw new Error('A deck needs a layout.');
  const made = slideFromLayout(layout);
  const remaining = [...texts];
  return {
    ...made,
    elements: made.elements.map((element) => {
      const text = remaining.shift();
      return text === undefined || element.kind !== 'shape'
        ? element
        : { ...element, text: { body: {}, paras: paras(text) } };
    }),
  };
}

function deckOf(themeId: string, title: string, slides: (deck: Deck) => Slide[]): Deck {
  const deck = applyThemeDef(blankDeck(), themeById(themeId));
  return { ...deck, slides: slides(deck), props: { title } };
}

export const TEMPLATES: Template[] = [
  {
    id: 'blank',
    name: 'Blank Presentation',
    build: () => blankDeck(),
  },
  {
    id: 'pitch',
    name: 'Pitch Deck',
    build: () =>
      deckOf('midnight', 'Pitch Deck', (deck) => [
        slide(deck, 'title', 'Company Name', 'One line on what you do and who it’s for'),
        slide(deck, 'obj', 'The problem', [
          'Who feels it, and how often',
          'What they do about it today',
          'Why that isn’t good enough',
        ]),
        slide(deck, 'obj', 'Our solution', [
          'What the product does, in one sentence',
          'Why it works better',
          'A number that proves it',
        ]),
        slide(
          deck,
          'twoObj',
          'The market',
          ['Total market', 'How it’s growing'],
          ['Who we sell to first', 'Where we go next'],
        ),
        slide(deck, 'obj', 'The ask', [
          'How much you’re raising',
          'What it pays for',
          'What you’ll have done by the next round',
        ]),
      ]),
  },
  {
    id: 'report',
    name: 'Quarterly Report',
    build: () =>
      deckOf('slate', 'Quarterly Report', (deck) => [
        slide(deck, 'title', 'Quarterly Report', 'Team name · Quarter and year'),
        slide(deck, 'obj', 'Highlights', [
          'The result you’re proudest of',
          'What changed since last quarter',
          'What needs attention',
        ]),
        slide(
          deck,
          'twoObj',
          'Results against plan',
          ['Planned', ['Goal one', 1], ['Goal two', 1]],
          ['Delivered', ['Outcome one', 1], ['Outcome two', 1]],
        ),
        slide(deck, 'obj', 'Next quarter', [
          'Top three priorities',
          'People and budget needed',
          'Risks to watch',
        ]),
      ]),
  },
  {
    id: 'lesson',
    name: 'Lesson',
    build: () =>
      deckOf('paper', 'Lesson', (deck) => [
        slide(deck, 'title', 'Lesson Title', 'Subject · Class · Date'),
        slide(deck, 'obj', 'What we’ll learn', [
          'First learning goal',
          'Second learning goal',
          'How you’ll know you’ve got it',
        ]),
        slide(deck, 'secHead', 'Key idea', 'The thing to remember from this part'),
        slide(deck, 'obj', 'Try it yourself', [
          'A short task',
          'Work in pairs',
          'Share what you found',
        ]),
      ]),
  },
  {
    id: 'status',
    name: 'Project Status',
    build: () =>
      deckOf('forest', 'Project Status', (deck) => [
        slide(deck, 'title', 'Project Status', 'Project name · Date'),
        slide(
          deck,
          'twoObj',
          'Where we are',
          ['Done', ['Milestone reached', 1], ['Milestone reached', 1]],
          ['In progress', ['Work under way', 1], ['Work under way', 1]],
        ),
        slide(deck, 'obj', 'Risks and decisions', [
          'What could slip, and what we’re doing about it',
          'Decisions needed from this group',
        ]),
      ]),
  },
  {
    id: 'bold',
    name: 'Bold Keynote',
    build: () =>
      deckOf('charcoal', 'Keynote', (deck) => [
        slide(deck, 'title', 'A big idea', 'Speaker name · Event'),
        slide(deck, 'secHead', 'Start with why', 'One sentence the room will remember'),
        slide(deck, 'obj', 'Three things to take away', [
          'The first thing',
          'The second thing',
          'The third thing',
        ]),
      ]),
  },
  {
    id: 'warm',
    name: 'Warm Proposal',
    build: () =>
      deckOf('ember', 'Proposal', (deck) => [
        slide(deck, 'title', 'Proposal', 'Prepared for · Prepared by'),
        slide(deck, 'obj', 'What we propose', [
          'The outcome you’ll get',
          'How we’ll get there',
          'When it will be done',
        ]),
        slide(
          deck,
          'twoObj',
          'Cost and timing',
          ['Cost', ['First phase', 1], ['Second phase', 1]],
          ['Timing', ['Start date', 1], ['End date', 1]],
        ),
      ]),
  },
];

export const templateById = (id: string): Template | undefined =>
  TEMPLATES.find((each) => each.id === id);
