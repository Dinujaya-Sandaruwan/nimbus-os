/**
 * Klondike's rules, apart from how the table looks: the deck, the thirteen
 * piles, which moves are allowed, the scoring, and a search for a move
 * worth hinting at. Cards are numbers 0–51: suit × 13 + rank − 1.
 */

export type Suit = 0 | 1 | 2 | 3;
/** Spades, hearts, diamonds, clubs; hearts and diamonds are red. */
export const SUITS = ['♠', '♥', '♦', '♣'] as const;

export const suitOf = (card: number) => Math.floor(card / 13) as Suit;
/** 1 (ace) to 13 (king). */
export const rankOf = (card: number) => (card % 13) + 1;
export const isRed = (card: number) => {
  const suit = suitOf(card);
  return suit === 1 || suit === 2;
};

export const STOCK = 0;
export const WASTE = 1;
/** Foundations are piles 2–5, the tableau 6–12. */
export const FOUNDATION = 2;
export const TABLEAU = 6;
export const PILES = 13;

export const isFoundation = (pile: number) => pile >= FOUNDATION && pile < TABLEAU;
export const isTableau = (pile: number) => pile >= TABLEAU && pile < PILES;

/** Points, as the classic desktop version kept them. */
export const POINTS = {
  wasteToTableau: 5,
  toFoundation: 10,
  turnOver: 5,
  fromFoundation: -15,
  /** Turning the waste back over, by draw mode. */
  recycle: { 1: -100, 3: -20 },
  /** Lost every 10 seconds of play. */
  timePenalty: -2,
} as const;

export type DrawMode = 1 | 3;

/** Everything a move changes, so a move can be undone. */
export interface Deal {
  piles: number[][];
  /** Whether each card lies face up, by card. */
  up: boolean[];
  score: number;
  moves: number;
  /** Cards of the last draw still fanned out on the waste. */
  fan: number;
}

export function copyDeal(deal: Deal): Deal {
  return {
    piles: deal.piles.map((pile) => pile.slice()),
    up: deal.up.slice(),
    score: deal.score,
    moves: deal.moves,
    fan: deal.fan,
  };
}

/** A shuffled deck laid out: seven tableau piles, the rest in the stock. */
export function newDeal(): Deal {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = deck[i] ?? 0;
    deck[i] = deck[j] ?? 0;
    deck[j] = a;
  }
  const piles: number[][] = Array.from({ length: PILES }, () => []);
  const up = new Array<boolean>(52).fill(false);
  let next = 0;
  for (let row = 0; row < 7; row++) {
    for (let col = row; col < 7; col++) {
      const card = deck[next++] ?? 0;
      piles[TABLEAU + col]?.push(card);
      if (col === row) up[card] = true;
    }
  }
  piles[STOCK] = deck.slice(next).reverse();
  return { piles, up, score: 0, moves: 0, fan: 0 };
}

export const pileOf = (deal: Deal, pile: number): number[] => deal.piles[pile] ?? [];
export const topOf = (deal: Deal, pile: number): number | undefined => pileOf(deal, pile).at(-1);

/** Whether `card` may go on top of `pile` (as the lead of a run for the tableau). */
export function accepts(deal: Deal, pile: number, card: number, count = 1): boolean {
  const top = topOf(deal, pile);
  if (isFoundation(pile)) {
    if (count !== 1) return false;
    if (top === undefined) return rankOf(card) === 1;
    return suitOf(top) === suitOf(card) && rankOf(card) === rankOf(top) + 1;
  }
  if (isTableau(pile)) {
    if (top === undefined) return rankOf(card) === 13;
    return deal.up[top] === true && isRed(top) !== isRed(card) && rankOf(top) === rankOf(card) + 1;
  }
  return false;
}

/**
 * How many cards can be picked up from `index` in `pile`: the rest of a
 * face-up run in the tableau, or the top card elsewhere; 0 if none.
 */
export function movable(deal: Deal, pile: number, index: number): number {
  const cards = pileOf(deal, pile);
  const card = cards[index];
  if (card === undefined || !deal.up[card] || pile === STOCK) return 0;
  if (!isTableau(pile)) return index === cards.length - 1 ? 1 : 0;
  for (let i = index + 1; i < cards.length; i++) {
    const above = cards[i - 1] ?? 0;
    const below = cards[i] ?? 0;
    if (isRed(above) === isRed(below) || rankOf(above) !== rankOf(below) + 1) return 0;
  }
  return cards.length - index;
}

/** The first foundation that takes `card`, or -1. */
export function foundationFor(deal: Deal, card: number): number {
  for (let pile = FOUNDATION; pile < TABLEAU; pile++) if (accepts(deal, pile, card)) return pile;
  return -1;
}

/**
 * Moves the top `count` cards of `from` onto `to`, scoring it and turning
 * over the card it uncovers. The move is assumed to be allowed.
 */
export function applyMove(deal: Deal, from: number, to: number, count: number): void {
  const source = pileOf(deal, from);
  const moved = source.splice(source.length - count, count);
  pileOf(deal, to).push(...moved);
  if (from === WASTE) deal.fan = Math.max(1, deal.fan - 1);
  let points = 0;
  if (isFoundation(to) && !isFoundation(from)) points += POINTS.toFoundation;
  else if (isFoundation(from) && isTableau(to)) points += POINTS.fromFoundation;
  else if (from === WASTE && isTableau(to)) points += POINTS.wasteToTableau;
  const uncovered = source.at(-1);
  if (isTableau(from) && uncovered !== undefined && !deal.up[uncovered]) {
    deal.up[uncovered] = true;
    points += POINTS.turnOver;
  }
  deal.score = Math.max(0, deal.score + points);
  deal.moves++;
}

/**
 * Deals from the stock onto the waste, or turns the waste back over when
 * the stock is empty. Returns what happened, or null if both are empty.
 */
export function drawStock(deal: Deal, draw: DrawMode): 'draw' | 'recycle' | null {
  const stock = pileOf(deal, STOCK);
  const waste = pileOf(deal, WASTE);
  if (stock.length > 0) {
    const count = Math.min(draw, stock.length);
    for (let i = 0; i < count; i++) {
      const card = stock.pop() ?? 0;
      deal.up[card] = true;
      waste.push(card);
    }
    deal.fan = count;
    deal.moves++;
    return 'draw';
  }
  if (waste.length === 0) return null;
  while (waste.length > 0) {
    const card = waste.pop() ?? 0;
    deal.up[card] = false;
    stock.push(card);
  }
  deal.fan = 0;
  deal.score = Math.max(0, deal.score + POINTS.recycle[draw]);
  deal.moves++;
  return 'recycle';
}

export const isWon = (deal: Deal) =>
  deal.piles.slice(FOUNDATION, TABLEAU).every((pile) => pile.length === 13);

/** Nothing is left to turn up or draw: the rest can play itself out. */
export const canFinish = (deal: Deal) =>
  pileOf(deal, STOCK).length === 0 &&
  pileOf(deal, WASTE).length === 0 &&
  deal.piles.slice(TABLEAU).every((pile) => pile.every((card) => deal.up[card]));

export interface Move {
  from: number;
  /** Index in `from` of the lead card. */
  index: number;
  count: number;
  /** A pile, or STOCK for "draw a card". */
  to: number;
}

/** The lowest card that can go up to a foundation, for playing out. */
export function nextToFoundation(deal: Deal): Move | null {
  let best: Move | null = null;
  let bestRank = 99;
  for (const from of [WASTE, 6, 7, 8, 9, 10, 11, 12]) {
    const card = topOf(deal, from);
    if (card === undefined || !deal.up[card]) continue;
    const to = foundationFor(deal, card);
    if (to >= 0 && rankOf(card) < bestRank) {
      bestRank = rankOf(card);
      best = { from, index: pileOf(deal, from).length - 1, count: 1, to };
    }
  }
  return best;
}

/**
 * A move worth suggesting, best first: onto a foundation, a run that
 * uncovers a face-down card or frees a column for a king, the waste onto
 * the tableau, then drawing from the stock.
 */
export function findHint(deal: Deal): Move | null {
  const up = nextToFoundation(deal);
  if (up) return up;
  for (let from = TABLEAU; from < PILES; from++) {
    const cards = pileOf(deal, from);
    const first = cards.findIndex((card) => deal.up[card]);
    if (first < 0) continue;
    const lead = cards[first] ?? 0;
    // Moving a king that already fills its own column gains nothing.
    if (first === 0 && rankOf(lead) === 13) continue;
    for (let to = TABLEAU; to < PILES; to++) {
      if (to === from || !accepts(deal, to, lead, cards.length - first)) continue;
      // Shuffling a whole column to another empty one gains nothing.
      if (first === 0 && pileOf(deal, to).length === 0) continue;
      return { from, index: first, count: cards.length - first, to };
    }
  }
  const waste = topOf(deal, WASTE);
  if (waste !== undefined) {
    for (let to = TABLEAU; to < PILES; to++) {
      if (accepts(deal, to, waste)) {
        return { from: WASTE, index: pileOf(deal, WASTE).length - 1, count: 1, to };
      }
    }
  }
  if (pileOf(deal, STOCK).length > 0 || pileOf(deal, WASTE).length > 0) {
    return { from: STOCK, index: 0, count: 0, to: STOCK };
  }
  return null;
}
