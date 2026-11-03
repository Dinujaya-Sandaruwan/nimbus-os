/** The zoom between a book's cover on the shelf and the open book. */
export function reducedMotion(): boolean {
  return (
    document.documentElement.dataset.reduceMotion === 'true' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

const OPEN_MS = 340;
const CLOSE_MS = 280;
const EASE = 'cubic-bezier(0.22, 0.8, 0.28, 1)';

/** A clip of `element` down to the rectangle, in the terms `clip-path: inset()` wants. */
export function insetFor(box: DOMRect, cover: DOMRect): string {
  const round = (value: number) => `${String(Math.round(Math.max(0, value)))}px`;
  const top = round(cover.top - box.top);
  const right = round(box.right - cover.right);
  const bottom = round(box.bottom - cover.bottom);
  const left = round(cover.left - box.left);
  return `inset(${top} ${right} ${bottom} ${left} round 6px)`;
}

const WHOLE = 'inset(0px 0px 0px 0px round 0px)';

/** Grows the open book out of its cover, or just fades it in when the cover isn't known. */
export function zoomOpen(element: HTMLElement, cover: DOMRect | null): void {
  if (reducedMotion()) return;
  const box = element.getBoundingClientRect();
  if (!cover) {
    element.animate(
      [
        { opacity: 0, transform: 'scale(0.985)' },
        { opacity: 1, transform: 'scale(1)' },
      ],
      { duration: 200, easing: EASE },
    );
    return;
  }
  element.animate([{ clipPath: insetFor(box, cover) }, { clipPath: WHOLE }], {
    duration: OPEN_MS,
    easing: EASE,
  });
  element.animate([{ opacity: 0.2 }, { opacity: 1, offset: 0.35 }, { opacity: 1 }], {
    duration: OPEN_MS,
    easing: 'linear',
  });
}

/** Shrinks the open book back into its cover. Resolves when there's nothing left to see. */
export async function zoomClose(element: HTMLElement, cover: DOMRect | null): Promise<void> {
  if (reducedMotion()) return;
  const box = element.getBoundingClientRect();
  const animations = cover
    ? [
        element.animate([{ clipPath: WHOLE }, { clipPath: insetFor(box, cover) }], {
          duration: CLOSE_MS,
          easing: EASE,
          fill: 'forwards',
        }),
        element.animate([{ opacity: 1 }, { opacity: 1, offset: 0.55 }, { opacity: 0 }], {
          duration: CLOSE_MS,
          easing: 'linear',
          fill: 'forwards',
        }),
      ]
    : [
        element.animate(
          [
            { opacity: 1, transform: 'scale(1)' },
            { opacity: 0, transform: 'scale(0.985)' },
          ],
          { duration: 180, easing: EASE, fill: 'forwards' },
        ),
      ];
  await Promise.allSettled(animations.map((animation) => animation.finished));
}
