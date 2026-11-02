/**
 * Klondike patience on a felt table. Cards are picked up and dragged with
 * the pointer (or clicked to send them where they obviously go), glide
 * into place and turn over with a flip. The table only animates while
 * something moves: between moves it costs nothing.
 */
import { Input, Layer, Signal, clamp, type CanvasGame, type GameSound } from '../engine';
import { CARD_H, CARD_W, CardArt, RADIUS, roundRect } from './cards';
import { Cascade } from './cascade';
import {
  FOUNDATION,
  PILES,
  STOCK,
  TABLEAU,
  WASTE,
  POINTS,
  accepts,
  applyMove,
  canFinish,
  copyDeal,
  drawStock,
  findHint,
  foundationFor,
  isFoundation,
  isTableau,
  isWon,
  movable,
  newDeal,
  nextToFoundation,
  pileOf,
  rankOf,
  type Deal,
  type DrawMode,
  type Move,
} from './rules';
import {
  FAN_DOWN,
  FAN_UP,
  FAN_WASTE,
  HEIGHT,
  TABLEAU_BOTTOM,
  TABLEAU_Y,
  TableSounds,
  WIDTH,
  paintFelt,
  slotX,
  slotY,
} from './table';

/** Ready: dealt, clock not started. Playing: the clock runs. */
export type Status = 'ready' | 'playing' | 'won';

/** Where a card is drawn, and where it is headed. */
interface Sprite {
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  /** Seconds into the glide; negative while waiting to start. */
  t: number;
  /** Seconds the glide lasts; 0 when resting. */
  dur: number;
  /** The side the rules say is up, and the side showing now. */
  up: boolean;
  face: boolean;
  /** Progress of turning over, 0–1; 1 when not turning. */
  flip: number;
  flipDelay: number;
  /** Stacking order among moving cards. */
  z: number;
  dragged: boolean;
}

interface Press {
  pile: number;
  index: number;
  count: number;
  x: number;
  y: number;
  /** Pointer offset from the lead card. */
  offX: number;
  offY: number;
  dragging: boolean;
}

const FLIP_TIME = 0.24;
/** Pointer travel (units) that turns a press into a drag. */
const DRAG_START = 4;
const HINT_TIME = 1.6;
/** Seconds between cards when playing out to the foundations. */
const PLAY_OUT_EVERY = 0.09;
const UNDO_LIMIT = 200;

const ease = (t: number) => 1 - (1 - t) ** 3;

/**
 * Pointer and key events reach the table as they happen, so the loop can
 * stay stopped until something needs animating.
 */
class TableInput extends Input {
  constructor(private readonly table: SolitaireGame) {
    super();
  }

  override pointerDown(x: number, y: number, button = 0): void {
    super.pointerDown(x, y, button);
    this.table.press(x, y, button);
  }

  override pointerMove(x: number, y: number, inside = true): void {
    super.pointerMove(x, y, inside);
    this.table.drag(x, y);
  }

  override pointerUp(x: number, y: number): void {
    super.pointerUp(x, y);
    this.table.release();
  }

  override keyDown(code: string): void {
    const fresh = !this.held(code);
    super.keyDown(code);
    if (fresh) this.table.key(code);
  }
}

export class SolitaireGame implements CanvasGame {
  readonly width = WIDTH;
  readonly height = HEIGHT;
  readonly step = 1 / 120;
  readonly input: Input = new TableInput(this);

  readonly status = new Signal<Status>('ready');
  readonly score = new Signal(0);
  readonly moves = new Signal(0);
  /** Seconds on the clock. */
  readonly time = new Signal(0);
  /** Something is moving, so the loop should run. */
  readonly busy = new Signal(false);
  readonly canUndo = new Signal(false);
  /** The win's cascade is playing. */
  readonly celebrating = new Signal(false);
  /** Bumped whenever a stopped table should be drawn again. */
  readonly frame = new Signal(0);

  private deal: Deal = newDeal();
  private undos: Deal[] = [];
  private readonly sprites: Sprite[] = [];
  private zCounter = 0;
  private grip: Press | null = null;
  private hint: { move: Move; left: number } | null = null;
  /** Cards going up to the foundations by themselves. */
  private playOut: { timer: number } | null = null;
  private dealing = 0;
  private cascade: Cascade | null = null;
  private clock = 0;

  private readonly art = new CardArt();
  private readonly felt = new Layer(WIDTH, HEIGHT, paintFelt);
  private readonly sounds: TableSounds;
  /** Moving cards in drawing order, reused each frame. */
  private readonly above: number[] = [];
  private readonly byZ = (a: number, b: number) =>
    (this.sprites[a]?.z ?? 0) - (this.sprites[b]?.z ?? 0);

  constructor(
    private readonly draw: DrawMode,
    sound: GameSound,
  ) {
    this.sounds = new TableSounds(sound);
    for (let card = 0; card < 52; card++) {
      this.sprites.push({
        x: slotX(STOCK),
        y: slotY(STOCK),
        fromX: 0,
        fromY: 0,
        toX: slotX(STOCK),
        toY: slotY(STOCK),
        t: 0,
        dur: 0,
        up: false,
        face: false,
        flip: 1,
        flipDelay: 0,
        z: 0,
        dragged: false,
      });
    }
    this.newGame(false);
  }

  /** Shuffles and deals a new game, the cards flying out from the stock. */
  newGame(sound = true): void {
    this.deal = newDeal();
    this.undos = [];
    this.grip = null;
    this.hint = null;
    this.playOut = null;
    this.cascade = null;
    this.clock = 0;
    for (const sprite of this.sprites) {
      sprite.x = sprite.toX = slotX(STOCK);
      sprite.y = sprite.toY = slotY(STOCK);
      sprite.dur = 0;
      sprite.up = sprite.face = false;
      sprite.flip = 1;
      sprite.dragged = false;
    }
    // Dealt row by row, left to right, as by hand.
    const every = 0.045;
    const start = 0.25;
    this.settle((pile, index) => {
      if (!isTableau(pile)) return 0;
      const column = pile - TABLEAU;
      let order = column - index;
      for (let row = 0; row < index; row++) order += 7 - row;
      return start + order * every;
    });
    this.dealing = start + 28 * every + 0.3;
    if (sound) this.sounds.deal(28, every, start);
    this.status.set('ready');
    this.celebrating.set(false);
    this.time.set(0);
    this.publish();
    this.wake();
  }

  /** The cards as they lie, to read (e.g. for a computer player). */
  get table(): Readonly<Deal> {
    return this.deal;
  }

  /** Where a card is drawn now: its top left corner. */
  cardAt(card: number): { x: number; y: number } | null {
    const sprite = this.sprites[card];
    return sprite ? { x: sprite.x, y: sprite.y } : null;
  }

  /** One second of play; the clock costs points every ten. */
  tick(): void {
    if (this.status.value !== 'playing') return;
    this.clock++;
    if (this.clock % 10 === 0) this.deal.score = Math.max(0, this.deal.score + POINTS.timePenalty);
    this.time.set(this.clock);
    this.score.set(this.deal.score);
  }

  // ─── Actions ───────────────────────────────────────────────────────────

  private get locked(): boolean {
    return this.dealing > 0 || this.playOut !== null || this.status.value === 'won';
  }

  undo(): void {
    if (this.locked) return;
    const previous = this.undos.pop();
    if (!previous) return;
    this.cancelPress();
    const moves = this.deal.moves + 1;
    this.deal = previous;
    this.deal.moves = moves;
    this.hint = null;
    this.settle();
    this.sounds.place(WIDTH / 2);
    this.publish();
  }

  /** Points out a good move for a moment. */
  showHint(): void {
    if (this.locked) return;
    const move = findHint(this.deal);
    if (!move) {
      this.sounds.invalid();
      return;
    }
    this.hint = { move, left: HINT_TIME };
    this.wake();
  }

  /** Sends every card that can go up to the foundations. */
  playOutNow(): void {
    if (this.locked || !nextToFoundation(this.deal)) return;
    this.remember();
    this.playOut = { timer: 0 };
    this.wake();
  }

  /** Deals from the stock, or turns the waste back over. */
  drawCard(): void {
    if (this.locked) return;
    const before = copyDeal(this.deal);
    const drawn = drawStock(this.deal, this.draw);
    if (!drawn) return;
    this.remember(before);
    this.hint = null;
    if (drawn === 'draw') {
      const count = Math.min(this.draw, pileOf(this.deal, WASTE).length);
      this.settle((pile, index) =>
        pile === WASTE ? Math.max(0, index - (pileOf(this.deal, WASTE).length - count)) * 0.07 : 0,
      );
      for (let i = 0; i < count; i++) this.sounds.flip(slotX(WASTE), i * 0.07);
    } else {
      this.settle((pile, index) => (pile === STOCK ? index * 0.008 : 0));
      this.sounds.deal(0, 0, 0);
    }
    this.moved();
  }

  /** Moves cards between piles if the rules allow it. */
  private tryMove(from: number, index: number, to: number): boolean {
    const count = pileOf(this.deal, from).length - index;
    const lead = pileOf(this.deal, from)[index];
    if (lead === undefined || !accepts(this.deal, to, lead, count)) return false;
    this.remember();
    this.hint = null;
    const hidden = pileOf(this.deal, from).at(-count - 1);
    const turns = hidden !== undefined && !this.deal.up[hidden];
    applyMove(this.deal, from, to, count);
    this.settle();
    const x = slotX(to);
    if (isFoundation(to)) this.sounds.foundation(rankOf(lead), x);
    else this.sounds.place(x);
    if (turns) this.sounds.flip(slotX(from), 0.12);
    this.moved();
    return true;
  }

  /** Where a clicked card obviously goes: up to a foundation, else onto the tableau. */
  private autoMove(pile: number, index: number, count: number): boolean {
    const card = pileOf(this.deal, pile)[index];
    // Cards come back down from a foundation only when dragged.
    if (card === undefined || isFoundation(pile)) return false;
    if (count === 1) {
      const to = foundationFor(this.deal, card);
      if (to >= 0) return this.tryMove(pile, index, to);
    }
    // A king already heading its column has nowhere better to go.
    const empty = isTableau(pile) && index === 0;
    let spare = -1;
    for (let to = TABLEAU; to < PILES; to++) {
      if (to === pile || !accepts(this.deal, to, card, count)) continue;
      if (pileOf(this.deal, to).length > 0) return this.tryMove(pile, index, to);
      if (spare < 0 && !empty) spare = to;
    }
    return spare >= 0 && this.tryMove(pile, index, spare);
  }

  /** Saves the table before a move, for Undo. */
  private remember(deal = copyDeal(this.deal)): void {
    this.undos.push(deal);
    if (this.undos.length > UNDO_LIMIT) this.undos.shift();
  }

  /** After a move: start the clock, and see whether the game is won or can finish itself. */
  private moved(): void {
    if (this.status.value === 'ready') this.status.set('playing');
    if (isWon(this.deal)) this.win();
    else if (canFinish(this.deal) && !this.playOut) this.playOut = { timer: 0.25 };
    this.publish();
    this.wake();
  }

  private win(): void {
    this.playOut = null;
    this.hint = null;
    // Quick games earn a bonus, as on the classic desktop.
    if (this.clock >= 30) this.deal.score += Math.round(700000 / this.clock);
    // The final score is in place before the win is announced and recorded.
    this.score.set(this.deal.score);
    this.moves.set(this.deal.moves);
    this.status.set('won');
    this.celebrating.set(true);
    this.cascade = new Cascade(
      this.deal.piles.slice(FOUNDATION, TABLEAU),
      this.art,
      this.felt,
      this.sounds,
    );
    this.sounds.win();
  }

  private publish(): void {
    this.score.set(this.deal.score);
    this.moves.set(this.deal.moves);
    this.canUndo.set(this.undos.length > 0 && this.status.value !== 'won');
    this.frame.set(this.frame.value + 1);
  }

  private wake(): void {
    this.busy.set(true);
  }

  // ─── Pointer and keys ──────────────────────────────────────────────────

  key(code: string): void {
    if (code === 'KeyU' || code === 'Backspace') this.undo();
    else if (code === 'KeyH') this.showHint();
    else if (code === 'KeyD') this.drawCard();
    else if (code === 'KeyA') this.playOutNow();
  }

  press(x: number, y: number, button: number): void {
    if (this.cascade && !this.cascade.done) {
      this.cascade.stop();
      return;
    }
    if (this.locked) return;
    if (button === 2) {
      this.playOutNow();
      return;
    }
    if (button !== 0) return;
    const hit = this.hitTest(x, y);
    if (!hit) return;
    if (hit.pile === STOCK) {
      this.drawCard();
      return;
    }
    const count = movable(this.deal, hit.pile, hit.index);
    const lead = this.sprite(pileOf(this.deal, hit.pile)[hit.index]);
    if (count === 0 || !lead) return;
    this.hint = null;
    this.grip = {
      pile: hit.pile,
      index: hit.index,
      count,
      x,
      y,
      offX: x - lead.x,
      offY: y - lead.y,
      dragging: false,
    };
  }

  drag(x: number, y: number): void {
    const press = this.grip;
    if (!press) return;
    if (!press.dragging) {
      if (Math.hypot(x - press.x, y - press.y) < DRAG_START) return;
      press.dragging = true;
      const cards = pileOf(this.deal, press.pile);
      for (let i = press.index; i < cards.length; i++) {
        const sprite = this.sprite(cards[i]);
        if (!sprite) continue;
        sprite.dragged = true;
        sprite.dur = 0;
        sprite.z = ++this.zCounter;
      }
      this.wake();
    }
    // The run hangs from the lead card as it was fanned.
    const cards = pileOf(this.deal, press.pile);
    const lead = this.sprite(cards[press.index]);
    if (!lead) return;
    const dx = x - press.offX - lead.x;
    const dy = y - press.offY - lead.y;
    for (let i = press.index; i < cards.length; i++) {
      const sprite = this.sprite(cards[i]);
      if (!sprite) continue;
      sprite.x += dx;
      sprite.y += dy;
    }
  }

  release(): void {
    const press = this.grip;
    this.grip = null;
    if (!press) return;
    if (!press.dragging) {
      if (!this.autoMove(press.pile, press.index, press.count)) this.sounds.invalid();
      return;
    }
    this.letGo(press);
    const to = this.dropTarget(press);
    if (to < 0 || !this.tryMove(press.pile, press.index, to)) {
      // Back where it came from.
      this.settle();
      this.sounds.place(slotX(press.pile));
    }
  }

  private cancelPress(): void {
    const press = this.grip;
    this.grip = null;
    if (press?.dragging) {
      this.letGo(press);
      this.settle();
    }
  }

  private letGo(press: Press): void {
    const cards = pileOf(this.deal, press.pile);
    for (let i = press.index; i < cards.length; i++) {
      const sprite = this.sprite(cards[i]);
      if (sprite) sprite.dragged = false;
    }
    this.wake();
  }

  /** The allowed pile the dragged cards overlap most, or -1. */
  private dropTarget(press: Press): number {
    const lead = this.sprite(pileOf(this.deal, press.pile)[press.index]);
    const card = pileOf(this.deal, press.pile)[press.index];
    if (!lead || card === undefined) return -1;
    let best = -1;
    let most = 0;
    for (let to = FOUNDATION; to < PILES; to++) {
      if (to === press.pile || !accepts(this.deal, to, card, press.count)) continue;
      const top = this.sprite(pileOf(this.deal, to).at(-1));
      const x = top ? top.toX : slotX(to);
      const y = top ? top.toY : slotY(to);
      const w = Math.min(lead.x + CARD_W, x + CARD_W) - Math.max(lead.x, x);
      const h = Math.min(lead.y + CARD_H, y + CARD_H) - Math.max(lead.y, y);
      if (w > 0 && h > 0 && w * h > most) {
        most = w * h;
        best = to;
      }
    }
    return best;
  }

  /** The pile and card under a point: the topmost card, or an empty stock. */
  private hitTest(x: number, y: number): { pile: number; index: number } | null {
    for (let pile = 0; pile < PILES; pile++) {
      const cards = pileOf(this.deal, pile);
      if (pile === STOCK) {
        const sx = slotX(STOCK);
        const sy = slotY(STOCK);
        if (x >= sx && x < sx + CARD_W && y >= sy && y < sy + CARD_H) {
          return { pile, index: cards.length - 1 };
        }
        continue;
      }
      for (let i = cards.length - 1; i >= 0; i--) {
        const sprite = this.sprite(cards[i]);
        if (!sprite) continue;
        if (x >= sprite.x && x < sprite.x + CARD_W && y >= sprite.y && y < sprite.y + CARD_H) {
          return { pile, index: i };
        }
        // Only the top card of a stack can be picked up.
        if (!isTableau(pile)) break;
      }
    }
    return null;
  }

  private sprite(card: number | undefined): Sprite | undefined {
    return card === undefined ? undefined : this.sprites[card];
  }

  // ─── Layout and animation ──────────────────────────────────────────────

  /**
   * Sends every card toward where the rules now put it, gliding from where
   * it is drawn and turning over if its side changed. `delay` staggers the
   * starts, e.g. for dealing.
   */
  private settle(delay?: (pile: number, index: number) => number): void {
    for (let pile = 0; pile < PILES; pile++) {
      const cards = pileOf(this.deal, pile);
      let y = slotY(pile);
      let gapUp = FAN_UP;
      if (isTableau(pile)) {
        let down = 0;
        for (const card of cards) if (!this.deal.up[card]) down++;
        const up = cards.length - down;
        if (up > 1) {
          const room = TABLEAU_BOTTOM - TABLEAU_Y - CARD_H - down * FAN_DOWN;
          gapUp = clamp(room / (up - 1), 8, FAN_UP);
        }
      }
      const fanned = pile === WASTE ? Math.min(3, this.deal.fan, cards.length) : 0;
      cards.forEach((card, index) => {
        const sprite = this.sprites[card];
        if (!sprite) return;
        let x = slotX(pile);
        let ty = slotY(pile);
        if (isTableau(pile)) {
          ty = y;
          y += this.deal.up[card] ? gapUp : FAN_DOWN;
        } else {
          // Stacks show their depth.
          const depth = Math.floor(index / 8) * 0.8;
          x -= depth;
          ty -= depth;
          const fan = index - (cards.length - fanned);
          if (fan > 0) x += fan * FAN_WASTE;
        }
        const wait = delay?.(pile, index) ?? 0;
        let travel = 0;
        const moved = Math.abs(sprite.toX - x) > 0.1 || Math.abs(sprite.toY - ty) > 0.1;
        const away = Math.abs(sprite.x - x) > 0.1 || Math.abs(sprite.y - ty) > 0.1;
        if (!sprite.dragged && (moved || (away && sprite.dur === 0))) {
          sprite.fromX = sprite.x;
          sprite.fromY = sprite.y;
          sprite.toX = x;
          sprite.toY = ty;
          const distance = Math.hypot(x - sprite.x, ty - sprite.y);
          sprite.dur = travel = clamp(0.12 + distance / 2400, 0.12, 0.36);
          sprite.t = -wait;
          sprite.z = ++this.zCounter + wait * 1000;
        }
        // A card turns over on its way, or where it lies.
        const up = this.deal.up[card] === true;
        if (up !== sprite.up) {
          sprite.up = up;
          sprite.flip = 0;
          sprite.flipDelay = wait + (travel > 0 ? travel * 0.4 : 0.05);
        }
      });
    }
    this.frame.set(this.frame.value + 1);
    this.wake();
  }

  update(dt: number): void {
    let active = this.grip?.dragging === true;
    for (const sprite of this.sprites) {
      if (sprite.dur > 0 && !sprite.dragged) {
        sprite.t += dt;
        const t = ease(clamp(sprite.t / sprite.dur, 0, 1));
        sprite.x = sprite.fromX + (sprite.toX - sprite.fromX) * t;
        sprite.y = sprite.fromY + (sprite.toY - sprite.fromY) * t;
        if (sprite.t >= sprite.dur) sprite.dur = 0;
        else active = true;
      }
      if (sprite.flip < 1) {
        if (sprite.flipDelay > 0) sprite.flipDelay -= dt;
        else sprite.flip = Math.min(1, sprite.flip + dt / FLIP_TIME);
        if (sprite.flip >= 0.5) sprite.face = sprite.up;
        active = true;
      }
    }

    if (this.dealing > 0) {
      this.dealing = Math.max(0, this.dealing - dt);
      active = true;
    }
    if (this.hint) {
      this.hint.left -= dt;
      if (this.hint.left <= 0) this.hint = null;
      active = true;
    }
    if (this.playOut) {
      active = true;
      this.playOut.timer -= dt;
      if (this.playOut.timer <= 0) this.playOutStep();
    }
    if (this.cascade) {
      this.cascade.update(dt);
      if (this.cascade.done) this.celebrating.set(false);
      else active = true;
    }
    this.busy.set(active);
  }

  private playOutStep(): void {
    const move = nextToFoundation(this.deal);
    if (!move) {
      this.playOut = null;
      this.publish();
      return;
    }
    const card = pileOf(this.deal, move.from)[move.index] ?? 0;
    applyMove(this.deal, move.from, move.to, 1);
    this.settle();
    this.sounds.foundation(rankOf(card), slotX(move.to));
    if (this.playOut) this.playOut.timer = PLAY_OUT_EVERY;
    if (isWon(this.deal)) this.win();
    this.publish();
  }

  // ─── Drawing ───────────────────────────────────────────────────────────

  render(ctx: CanvasRenderingContext2D): void {
    this.art.prepare(ctx);
    if (this.cascade) {
      this.cascade.render(ctx);
      return;
    }
    this.felt.draw(ctx);

    const above = this.above;
    above.length = 0;
    for (let pile = 0; pile < PILES; pile++) {
      const cards = pileOf(this.deal, pile);
      // A stack casts one shadow; fanned cards each cast their own.
      const fanFrom = isTableau(pile) ? 0 : pile === WASTE ? cards.length - 3 : cards.length;
      for (let index = 0; index < cards.length; index++) {
        const card = cards[index] ?? 0;
        const sprite = this.sprites[card];
        if (!sprite) continue;
        if (sprite.dur > 0 || sprite.dragged || sprite.flip < 1) {
          above.push(card);
          continue;
        }
        if (index === 0 || index >= fanFrom) this.art.shadow(ctx, sprite.x, sprite.y, 0);
        this.art.draw(ctx, card, sprite.face, sprite.x, sprite.y);
      }
    }

    if (this.hint) this.drawHint(ctx, this.hint.move, this.hint.left);

    above.sort(this.byZ);
    for (const card of above) {
      const sprite = this.sprites[card];
      if (!sprite) continue;
      const squash = sprite.flip < 1 ? Math.abs(Math.cos(sprite.flip * Math.PI)) : 1;
      const lifted = sprite.dragged || sprite.dur > 0 ? 1 : 0;
      this.art.shadow(ctx, sprite.x, sprite.y, lifted, squash);
      this.art.draw(ctx, card, sprite.face, sprite.x, sprite.y, squash);
    }
  }

  /** A pulsing gold outline around the cards to move and where they go. */
  private drawHint(ctx: CanvasRenderingContext2D, move: Move, left: number): void {
    const pulse = 0.55 + 0.45 * Math.sin((HINT_TIME - left) * 9);
    const fade = Math.min(1, left / 0.3);
    ctx.save();
    ctx.globalAlpha = pulse * fade;
    const box = (x: number, y: number, height: number) => {
      roundRect(ctx, x - 3, y - 3, CARD_W + 6, height + 6, RADIUS + 3);
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgb(255 214 90 / 0.3)';
      ctx.stroke();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#ffd65a';
      ctx.stroke();
    };
    if (move.from === STOCK) {
      box(slotX(STOCK), slotY(STOCK), CARD_H);
    } else {
      const cards = pileOf(this.deal, move.from);
      const first = this.sprite(cards[move.index]);
      const last = this.sprite(cards.at(-1));
      if (first && last) box(first.x, first.y, last.y + CARD_H - first.y);
      const top = this.sprite(pileOf(this.deal, move.to).at(-1));
      box(top ? top.x : slotX(move.to), top ? top.y : slotY(move.to), CARD_H);
    }
    ctx.restore();
  }
}
