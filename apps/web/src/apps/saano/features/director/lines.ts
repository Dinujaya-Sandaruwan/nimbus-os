/**
 * What Saano says. He is a big friendly show-off who loves food, his
 * beard and his own thumbs. He jokes about himself, never about whoever
 * is watching. `{game}`, `{what}` and `{level}` are filled in when said.
 */
export const LINES = {
  hello: [
    'Saano is here! Did somebody say snacks? No? Games, then!',
    'Hello hello! Your favourite gamer has arrived. Well, the roundest one.',
    'Ayyo, finally! My thumbs were getting bored.',
    'Saano reporting for duty! I brought my controller and zero shame.',
  ],
  pick: [
    'Pick a game, any game. I am warmed up. Well, my thumbs are.',
    "Which one? Choose wisely. I'm good at all of them. Mostly.",
    'Go on, pick one. I promise to only show off a little.',
  ],
  again: [
    "Another one? I'm just getting started!",
    'Again! Pick one more. Then snacks. Then one more.',
    'Rematch? New game? Saano is ready either way.',
    'Okay, that one was practice. Pick the real one!',
  ],
  start: [
    '{game}? Easy. Watch and learn, boss.',
    '{game}! Hold my juice.',
    'Ooh, {game}. I was born for this. Literally, it was on my birth certificate.',
  ],
  brag: [
    'Look at that score! Somebody call my mum.',
    "I'm not saying I'm a pro, but... I'm a pro.",
    'This is going better than my diet!',
    'Smooth like butter. Garlic butter.',
    'Are you taking notes? You should be taking notes.',
    'My beard gives me +10 concentration. Science.',
  ],
  lifeLost: [
    "Ayyo! That one doesn't count, my elbow slipped.",
    'Who put that there?! Very rude of that thing.',
    'My thumb sneezed. It happens to the best of us.',
    "Okay, okay. Warm-up's over now.",
    'That was a tactical sacrifice. Very advanced, you would not understand. I also do not.',
  ],
  levelUp: [
    'Level {level}! Saano levels up, the waistline levels up.',
    'Level {level}! Now it gets serious. Someone bring me a short eats plate.',
    'Next level! Did you see that? Tell your friends.',
  ],
  slip: [
    'Oops. My finger had a mind of its own.',
    'That was... on purpose. Strategy. Big strategy.',
    'I blinked. Never blink, kids.',
    'The controller lagged. Yes. Definitely the controller.',
  ],
  closeCall: [
    'WHOA! Did you see that? Because I did not!',
    'Too close! My beard felt that one.',
    'Phew! My heart is beating like a wedding drum.',
    'Ha! Missed me! Hard to miss me usually, too.',
  ],
  bigPlay: [
    '{what}! Yes, Saano! YES!',
    '{what}! Put that on the poster!',
    'Did you see that? {what}!',
  ],
  thinking: [
    'Hmm... let me think. Thinking burns calories, right?',
    'Wait wait wait. Big brain moment.',
    'Shh. Genius at work.',
  ],
  guess: [
    'No clues left. Time for a lucky guess!',
    'Eeny, meeny, miny... this one!',
    'Pure guess. Hold my snack.',
  ],
  chatter: [
    'Fun fact: I play better after rice and curry.',
    'Is anyone else hungry, or just me? Just me? Okay.',
    "My mum says I play too many games. She's right, but don't tell her.",
    "If I win, we're getting kottu. If I lose... also kottu.",
    'These thumbs trained for years. Mostly on the TV remote.',
    'I could do this with my eyes closed. I will not, but I could.',
  ],
  poke: [
    'Hehe, that tickles!',
    "Hey! I'm working here.",
    'Careful, the belly is sensitive.',
    'Yes? You want some pro tips?',
    'Poke me again and I will eat your snacks. Gently.',
  ],
  won: [
    'WINNER! Thank you, thank you. Autographs later.',
    'Victory! I would like to thank my thumbs and my lunch.',
    'Too easy! Okay, a little bit hard. But mostly easy!',
  ],
  lost: [
    'Game over?! The game was clearly cheating.',
    'Okay, that was a warm-up. A very long warm-up.',
    'Noooo! I was just getting comfortable.',
    'Good game! Well, okay game. Fine, game.',
  ],
  resign: [
    "No moves left. I'm not losing, I'm choosing peace.",
    'The cards are against me today. I forgive them.',
  ],
  closed: [
    'Hey! I was winning! ...probably.',
    'Rude! Okay, fine, you win the window. Pick another?',
  ],
  broken: ['Hmm, my controller is not working for that one. Try another?'],
  bye: [
    'Bye bye! Saano out. Going to find some food.',
    'Okay, I am off. Call me when you need a pro!',
    'See you! Keep my seat warm. Not too warm.',
  ],
} satisfies Record<string, string[]>;

export type LineKind = keyof typeof LINES;

/** A game's own opening lines, by game id. */
export const GAME_STARTS: Record<string, string[]> = {
  snake: ['A snake that eats and keeps growing? Finally, a game about me.'],
  minesweeper: ['Minesweeper. Stay calm, Saano. Big man, small clicks.'],
  blockdrop: ['Blocks falling from the sky. Like snacks, but square.'],
  asteroids: ["Space rocks! Don't worry, I'm the biggest thing in this galaxy."],
  solitaire: ['Solitaire! My uncle has been on his first game since 2009.'],
  invaders: ["Aliens! Relax, I've watched every movie about this."],
  brickbreaker: ['Brick Breaker! My diet also breaks easily. Let us go!'],
  mazechase: ['Eat the dots, run from the ghosts. Basically my evening routine.'],
  platformer: ['Jumping? Me? ...Okay, the little guy jumps. I supervise.'],
  pinball: ['Pinball! Flippers ready. My belly is the tilt sensor.'],
};

/** Fills `{name}` placeholders in a line. */
export function fill(line: string, details: Record<string, string | number> = {}): string {
  return line.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in details ? String(details[name]) : match,
  );
}

/**
 * Picks lines at random without saying the same one twice in a row: each
 * kind goes through all its lines in a shuffled order before repeating.
 */
export class LineBag {
  private readonly left = new Map<string, string[]>();
  private readonly last = new Map<string, string>();

  constructor(private readonly random: () => number = Math.random) {}

  pick(kind: string, lines: readonly string[]): string {
    let bag = this.left.get(kind);
    if (!bag?.length) {
      bag = lines
        .map((text) => ({ text, order: this.random() }))
        .sort((a, b) => a.order - b.order)
        .map(({ text }) => text);
      // A fresh shuffle mustn't start with the line just said (lines are taken from the end).
      if (bag.length > 1 && bag.at(-1) === this.last.get(kind)) bag.reverse();
      this.left.set(kind, bag);
    }
    const line = bag.pop() ?? '';
    this.last.set(kind, line);
    return line;
  }
}
