/** The moves transitions and entrance animations make, as Web Animations keyframes. */
import type { AnimationEffect, Direction, TransitionType } from '../../shared/model/types';

export interface TransitionMoves {
  incoming?: Keyframe[];
  outgoing?: Keyframe[];
  /** Whether the old slide stays over the new one as it moves away. */
  outgoingOnTop?: boolean;
}

/** `dir` is the way the slide travels, as in the file format. */
const AWAY: Record<Direction, string> = {
  l: 'translateX(-100%)',
  r: 'translateX(100%)',
  u: 'translateY(-100%)',
  d: 'translateY(100%)',
};

const FROM: Record<Direction, string> = {
  l: 'translateX(100%)',
  r: 'translateX(-100%)',
  u: 'translateY(100%)',
  d: 'translateY(-100%)',
};

/** The clip that leaves nothing showing, opening from the side the wipe starts at. */
const WIPE_FROM: Record<Direction, string> = {
  l: 'inset(0 0 0 100%)',
  r: 'inset(0 100% 0 0)',
  u: 'inset(100% 0 0 0)',
  d: 'inset(0 0 100% 0)',
};

const OPEN = 'inset(0 0 0 0)';
const still = 'translate(0, 0)';

export function transitionMoves(type: TransitionType, dir: Direction = 'l'): TransitionMoves {
  switch (type) {
    case 'none':
    case 'cut':
      return {};
    case 'fade':
      return { incoming: [{ opacity: 0 }, { opacity: 1 }] };
    case 'push':
      return {
        incoming: [{ transform: FROM[dir] }, { transform: still }],
        outgoing: [{ transform: still }, { transform: AWAY[dir] }],
      };
    case 'wipe':
      return { incoming: [{ clipPath: WIPE_FROM[dir] }, { clipPath: OPEN }] };
    case 'split':
      return {
        incoming: [
          {
            clipPath: dir === 'u' || dir === 'd' ? 'inset(50% 0 50% 0)' : 'inset(0 50% 0 50%)',
          },
          { clipPath: OPEN },
        ],
      };
    case 'cover':
      return { incoming: [{ transform: FROM[dir] }, { transform: still }] };
    case 'uncover':
      return {
        outgoing: [{ transform: still }, { transform: AWAY[dir] }],
        outgoingOnTop: true,
      };
    case 'zoom':
      return {
        incoming: [
          { opacity: 0, transform: 'scale(0.6)' },
          { opacity: 1, transform: 'scale(1)' },
        ],
      };
  }
}

export interface EntranceBox {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Its own turn, which every frame has to keep. */
  rot: number;
}

export interface Entrance {
  frames: Keyframe[];
  easing: string;
}

const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';

export function entrance(
  effect: AnimationEffect,
  dir: Direction | undefined,
  box: EntranceBox,
  slide: { w: number; h: number },
): Entrance {
  const turn = box.rot ? ` rotate(${String(box.rot)}deg)` : '';
  const placed = (move: string) => ({ transform: `${move}${turn}` });
  const home = placed('translate(0px, 0px)');
  switch (effect) {
    case 'appear':
      return { frames: [{ opacity: 1 }, { opacity: 1 }], easing: 'linear' };
    case 'fade':
      return { frames: [{ opacity: 0 }, { opacity: 1 }], easing: 'linear' };
    case 'flyIn': {
      // From just off the slide, on the side it's coming in from.
      const way = dir ?? 'u';
      const from =
        way === 'r'
          ? `translate(${String(-(box.x + box.w))}px, 0px)`
          : way === 'l'
            ? `translate(${String(slide.w - box.x)}px, 0px)`
            : way === 'd'
              ? `translate(0px, ${String(-(box.y + box.h))}px)`
              : `translate(0px, ${String(slide.h - box.y)}px)`;
      return { frames: [placed(from), home], easing: EASE_OUT };
    }
    case 'floatIn': {
      const distance = dir === 'd' ? -36 : 36;
      return {
        frames: [
          { opacity: 0, ...placed(`translate(0px, ${String(distance)}px)`) },
          { opacity: 1, ...home },
        ],
        easing: EASE_OUT,
      };
    }
    case 'wipe': {
      const way = dir ?? 'r';
      return {
        frames: [{ clipPath: WIPE_FROM[way] }, { clipPath: OPEN }],
        easing: 'ease-in-out',
      };
    }
    case 'zoom':
      return {
        frames: [
          { opacity: 0, transform: `scale(0.3)${turn}` },
          { opacity: 1, transform: `scale(1)${turn}` },
        ],
        easing: EASE_OUT,
      };
    case 'bounce':
      return {
        frames: [
          { opacity: 0, offset: 0, ...placed('translate(0px, -80px)') },
          { opacity: 1, offset: 0.5, ...home },
          { offset: 0.68, ...placed('translate(0px, -22px)') },
          { offset: 0.84, ...home },
          { offset: 0.92, ...placed('translate(0px, -6px)') },
          { opacity: 1, offset: 1, ...home },
        ],
        easing: 'ease-in',
      };
    case 'split':
      return {
        frames: [{ clipPath: 'inset(0 50% 0 50%)' }, { clipPath: OPEN }],
        easing: 'ease-out',
      };
  }
}
