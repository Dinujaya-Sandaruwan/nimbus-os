/**
 * A computer player for Klondike. It works the table with the pointer as
 * a person would: it drags cards and runs from pile to pile, or clicks a
 * card to send it where it obviously goes, and clicks the stock to draw.
 * It plays like a good player: cards up to the foundations once nothing
 * still needs them, face-down cards turned over from the deepest pile
 * first, kings into emptied columns, the stock cycled for the rest. Now
 * and then, more often as it tires, it fumbles a drag or overlooks a
 * move. When a whole pass through the stock gets nowhere, it gives up.
 */
import { Stamina, clamp, defineBot, rand } from '../engine';
import { CARD_H, CARD_W } from './cards';
import { SolitaireGame } from './model';
import {
  FOUNDATION,
  PILES,
  STOCK,
  TABLEAU,
  WASTE,
  accepts,
  canFinish,
  foundationFor,
  isRed,
  isTableau,
  pileOf,
  rankOf,
  suitOf,
  type Deal,
} from './rules';
import { slotX, slotY } from './table';

/** Seconds of play for slips to double in likelihood. */
const TIRE_AFTER = 150;
/** Seconds between remarks. */
const QUIET = 15;
/** A deal still going after this many moves or passes is going nowhere. */
const MAX_MOVES = 600;
const MAX_PASSES = 16;

/** A move worth making: cards from `index` in `from` onto `to`; `value` ranks it. */
interface Choice {
  from: number;
  index: number;
  to: number;
  value: number;
}

/** "Draw from the stock", or turn the waste back over. */
const DRAW: Choice = { from: STOCK, index: 0, to: STOCK, value: 0 };

const TABLEAU_PILES = Array.from({ length: PILES - TABLEAU }, (_, i) => TABLEAU + i);

const hidden = (deal: Deal, pile: number) =>
  pileOf(deal, pile).filter((card) => !deal.up[card]).length;

/** Index of the first face-up card in a pile, or -1. */
const firstUp = (deal: Deal, pile: number) => pileOf(deal, pile).findIndex((card) => deal.up[card]);

/** How far a suit has been built up on the foundations. */
function built(deal: Deal, suit: number): number {
  for (let pile = FOUNDATION; pile < TABLEAU; pile++) {
    const cards = pileOf(deal, pile);
    if (cards[0] !== undefined && suitOf(cards[0]) === suit) return cards.length;
  }
  return 0;
}

/** Whether no card still out could want to go on this one. */
function safeUp(deal: Deal, card: number): boolean {
  const rank = rankOf(card);
  if (rank <= 2) return true;
  const others = isRed(card) ? [0, 3] : [1, 2];
  return others.every((suit) => built(deal, suit) >= rank - 1);
}

/** Every move worth making, best first; drawing is left out. */
function choices(deal: Deal): Choice[] {
  const list: Choice[] = [];
  const add = (from: number, index: number, to: number, value: number) =>
    list.push({ from, index, to, value });
  const endgame = TABLEAU_PILES.every((pile) => hidden(deal, pile) === 0);
  const emptyColumn = TABLEAU_PILES.some((pile) => pileOf(deal, pile).length === 0);
  /** A king that would gladly take an emptied column, other than in `from`. */
  const kingWaiting = (from: number) => {
    const waste = pileOf(deal, WASTE).at(-1);
    if (waste !== undefined && rankOf(waste) === 13) return true;
    return TABLEAU_PILES.some((pile) => {
      const first = firstUp(deal, pile);
      const lead = pileOf(deal, pile)[first];
      return pile !== from && first > 0 && lead !== undefined && rankOf(lead) === 13;
    });
  };
  /** Whether a card would go up as soon as it is on top. */
  const goesUp = (pile: number, index: number) => {
    const card = pileOf(deal, pile)[index];
    if (card === undefined || foundationFor(deal, card) < 0) return false;
    return safeUp(deal, card) || endgame || (index === firstUp(deal, pile) && index > 0);
  };

  // Up to the foundations: safely, to turn a card over, or off the waste.
  for (const from of [WASTE, ...TABLEAU_PILES]) {
    const cards = pileOf(deal, from);
    const card = cards.at(-1);
    if (card === undefined || !deal.up[card]) continue;
    const to = foundationFor(deal, card);
    if (to < 0) continue;
    const under = cards.at(-2);
    const reveals = isTableau(from) && under !== undefined && !deal.up[under];
    if (safeUp(deal, card) || endgame) add(from, cards.length - 1, to, 100 + hidden(deal, from));
    else if (reveals) add(from, cards.length - 1, to, 80 + hidden(deal, from));
    else if (from === WASTE) add(from, cards.length - 1, to, 50);
  }

  for (const from of TABLEAU_PILES) {
    const cards = pileOf(deal, from);
    const first = firstUp(deal, from);
    const lead = cards[first];
    if (lead === undefined) continue;
    const down = hidden(deal, from);
    for (const to of TABLEAU_PILES) {
      if (to === from || !accepts(deal, to, lead, cards.length - first)) continue;
      const empty = pileOf(deal, to).length === 0;
      // A whole run moved off face-down cards turns one over.
      if (first > 0) add(from, first, to, (empty ? 78 : 80) + down);
      // Emptying a column is worth it with a king to put there.
      else if (!empty && !emptyColumn && kingWaiting(from)) add(from, 0, to, 40);
    }
    // Part of a run moved aside so the card under it can go up.
    for (let i = first + 1; i < cards.length; i++) {
      const card = cards[i];
      if (card === undefined || !goesUp(from, i - 1)) continue;
      for (const to of TABLEAU_PILES) {
        if (to === from || pileOf(deal, to).length === 0) continue;
        if (accepts(deal, to, card, cards.length - i)) add(from, i, to, 70);
      }
    }
  }

  const waste = pileOf(deal, WASTE);
  const card = waste.at(-1);
  if (card !== undefined) {
    for (const to of TABLEAU_PILES) {
      if (!accepts(deal, to, card)) continue;
      add(WASTE, waste.length - 1, to, pileOf(deal, to).length === 0 ? 55 : 60);
    }
  }
  return list.sort((a, b) => b.value - a.value);
}

/** Where a click on a card sends it, as the table decides; -1 for nowhere. */
function clickTarget(deal: Deal, pile: number, index: number): number {
  const cards = pileOf(deal, pile);
  const card = cards[index];
  if (card === undefined) return -1;
  const count = cards.length - index;
  if (count === 1) {
    const to = foundationFor(deal, card);
    if (to >= 0) return to;
  }
  const empty = isTableau(pile) && index === 0;
  let spare = -1;
  for (const to of TABLEAU_PILES) {
    if (to === pile || !accepts(deal, to, card, count)) continue;
    if (pileOf(deal, to).length > 0) return to;
    if (spare < 0 && !empty) spare = to;
  }
  return spare;
}

/** How far the deal has got: cards up, cards still face down, cards in hand. */
function progress(deal: Deal): string {
  let up = 0;
  for (let pile = FOUNDATION; pile < TABLEAU; pile++) up += pileOf(deal, pile).length;
  const down = TABLEAU_PILES.reduce((sum, pile) => sum + hidden(deal, pile), 0);
  const hand = pileOf(deal, STOCK).length + pileOf(deal, WASTE).length;
  return `${up}/${down}/${hand}`;
}

/** A pointer action at a moment of the bot's clock. */
interface Cue {
  at: number;
  run: () => void;
}

export const bot = defineBot(SolitaireGame, (game, input, context) => {
  const stamina = new Stamina(TIRE_AFTER);
  let clock = 0;
  let lastSaid = -QUIET;
  /** The pointer, where the hand last left it. */
  let hand = { x: game.width / 2, y: game.height - 40 };
  let pressed = false;
  let script: Cue[] = [];
  /** The move decided on, and when the hand sets off to make it. */
  let pending: { choice: Choice; at: number } | null = null;
  /** Progress when the waste was last turned over, and whether a move was missed since. */
  let passMark = '';
  let overlooked = false;
  let passes = 0;
  let resigned = false;
  let finishing = false;
  let downBefore = TABLEAU_PILES.map((pile) => hidden(game.table, pile));

  const say = (event: string, details?: Record<string, string | number>, force = false) => {
    if (!force && clock - lastSaid < QUIET) return;
    lastSaid = clock;
    context.say(event, details);
  };

  const resign = () => {
    resigned = true;
    context.resign();
  };

  const cue = (delay: number, run: () => void) => {
    const last = script.at(-1)?.at ?? clock;
    script.push({ at: last + delay, run });
  };

  /** Glides the pointer to a point over `time` seconds, in a few moves. */
  const glide = (to: { x: number; y: number }, time: number, moves: number) => {
    const from = hand;
    for (let i = 1; i <= moves; i++) {
      const t = 1 - (1 - i / moves) ** 2;
      cue(time / moves, () => {
        hand = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
        input.pointerMove(hand.x, hand.y);
      });
    }
    hand = to;
  };

  const press = (at: { x: number; y: number }, delay: number) =>
    cue(delay, () => {
      pressed = true;
      input.pointerDown(at.x, at.y);
    });

  const lift = (at: { x: number; y: number }, delay: number) =>
    cue(delay, () => {
      pressed = false;
      input.pointerUp(at.x, at.y);
    });

  /** A point on the visible part of a card, to take hold of it. */
  const grabPoint = (pile: number, index: number) => {
    const cards = pileOf(game.table, pile);
    const at = game.cardAt(cards[index] ?? -1) ?? { x: slotX(pile), y: slotY(pile) };
    const next = isTableau(pile) ? game.cardAt(cards[index + 1] ?? -1) : null;
    const visible = next ? clamp(next.y - at.y, 4, CARD_H) : CARD_H * 0.6;
    return { x: at.x + CARD_W * rand(0.3, 0.7), y: at.y + visible * rand(0.25, 0.75) };
  };

  /** Where to put the lead card down on a pile. */
  const dropSpot = (pile: number) => {
    const top = game.cardAt(pileOf(game.table, pile).at(-1) ?? -1);
    const x = (top?.x ?? slotX(pile)) + rand(-4, 4);
    const y = (top?.y ?? slotY(pile)) + (top && isTableau(pile) ? rand(10, 22) : rand(-3, 3));
    return { x, y };
  };

  /** Lays out the pointer actions that make a move. */
  const perform = (choice: Choice) => {
    if (choice.from === STOCK) {
      const at = { x: slotX(STOCK) + CARD_W * rand(0.25, 0.75), y: slotY(STOCK) + rand(25, 85) };
      glide(at, rand(0.12, 0.2), 3);
      press(at, 0.03);
      lift(at, rand(0.07, 0.13));
      return;
    }
    const grab = grabPoint(choice.from, choice.index);
    glide(grab, rand(0.15, 0.25), 3);
    const target = clickTarget(game.table, choice.from, choice.index);
    if (target === choice.to && Math.random() < 0.4) {
      press(grab, 0.03);
      lift(grab, rand(0.08, 0.14));
      return;
    }
    const lead = game.cardAt(pileOf(game.table, choice.from)[choice.index] ?? -1);
    const spot = dropSpot(choice.to);
    const drop = lead ? { x: spot.x + grab.x - lead.x, y: spot.y + grab.y - lead.y } : spot;
    press(grab, 0.03);
    // A fumbled drag lets go too soon and the cards slide back.
    const fumble = stamina.slip(0.02);
    const reach = fumble ? rand(0.3, 0.45) : 1;
    const end = { x: grab.x + (drop.x - grab.x) * reach, y: grab.y + (drop.y - grab.y) * reach };
    glide(end, rand(0.25, 0.4) * reach, fumble ? 3 : 6);
    lift(end, rand(0.04, 0.09));
    if (fumble) cue(0.3, () => say('slip'));
  };

  /** Decides what to do with a settled table, or that nothing is left to do. */
  const decide = (): Choice | null => {
    const deal = game.table;
    const list = choices(deal);
    const best = list[0];
    const stock = pileOf(deal, STOCK).length;
    const waste = pileOf(deal, WASTE).length;
    if (best) {
      // The odd move gets missed, by drawing on instead.
      if (best.value < 100 && stock > 0 && stamina.slip(0.015)) {
        overlooked = true;
        return DRAW;
      }
      return best;
    }
    if (stock > 0) return DRAW;
    if (waste === 0) return null;
    // About to turn the waste over: a pass that got nowhere means a lost deal.
    const now = progress(deal);
    if ((now === passMark && !overlooked) || ++passes > MAX_PASSES) return null;
    passMark = now;
    overlooked = false;
    return DRAW;
  };

  /** Remarks on the table after a move: a deep column all turned over. */
  const notice = () => {
    const down = TABLEAU_PILES.map((pile) => hidden(game.table, pile));
    down.forEach((count, column) => {
      // The deep columns on the right are the ones worth crowing about.
      if (count === 0 && (downBefore[column] ?? 0) > 0 && column >= 4) {
        say('big-play', { what: 'a whole column turned over' });
      }
    });
    downBefore = down;
  };

  return {
    tick(dt) {
      clock += dt;
      while (script[0] && script[0].at <= clock) script.shift()?.run();
      if (script.length > 0) return;
      const status = game.status.value;
      if (status === 'playing') stamina.update(dt);
      // The last card turned up: the rest goes up by itself.
      if (status === 'playing' && !finishing && canFinish(game.table)) {
        finishing = true;
        say('big-play', { what: 'the whole deal playing out' }, true);
      }
      if (status === 'won' || resigned || game.busy.value) return;

      if (!pending) {
        notice();
        if (passMark === '') passMark = progress(game.table);
        if (game.table.moves >= MAX_MOVES) {
          resign();
          return;
        }
        const choice = decide();
        if (!choice) {
          resign();
          return;
        }
        let wait =
          status === 'ready'
            ? rand(0.6, 1.2)
            : choice === DRAW
              ? stamina.delay(0.2, 0.45)
              : stamina.delay(0.3, 0.75);
        // Two good moves from different piles deserve a moment's thought.
        const list = choices(game.table);
        const rival = list.find((c) => c.from !== choice.from && c.value >= 70);
        if (choice.value >= 70 && choice.value < 100 && rival && clock - lastSaid >= 2 * QUIET) {
          say('thinking');
          wait += rand(1, 2);
        }
        pending = { choice, at: clock + wait };
        return;
      }
      if (clock < pending.at) return;
      const { choice } = pending;
      pending = null;
      perform(choice);
    },
    dispose() {
      script = [];
      if (pressed) input.pointerUp(hand.x, hand.y);
      pressed = false;
    },
  };
});
