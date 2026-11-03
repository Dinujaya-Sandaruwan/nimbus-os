/** The zoom between a book's cover on the shelf and the open book. */
export function reducedMotion(): boolean {
  return (
    document.documentElement.dataset.reduceMotion === 'true' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

const OPEN_MS = 340;
const CLOSE_MS = 280;
const FLIGHT_MS = 460;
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

/**
 * A copy of the cover's picture above everything, and the two ends of its flight:
 * as it sits on the shelf, and swelled to nearly fill the window.
 */
function flyingCover(element: HTMLElement, cover: HTMLElement): { ghost: HTMLElement; shelf: string; full: string } | null {
  const image = cover.querySelector('img');
  const parent = element.parentElement;
  if (!image || !parent) return null;
  const within = parent.getBoundingClientRect();
  const from = image.getBoundingClientRect();
  if (from.width === 0 || from.height === 0) return null;
  const ghost = image.cloneNode() as HTMLImageElement;
  ghost.removeAttribute('class');
  Object.assign(ghost.style, {
    position: 'absolute',
    zIndex: '60',
    left: `${String(from.left - within.left)}px`,
    top: `${String(from.top - within.top)}px`,
    width: `${String(from.width)}px`,
    height: `${String(from.height)}px`,
    objectFit: 'cover',
    borderRadius: '4px',
    transformOrigin: '0 0',
    pointerEvents: 'none',
  });
  parent.appendChild(ghost);
  const scale = Math.min((within.width * 0.92) / from.width, (within.height * 0.92) / from.height);
  const x = within.left + (within.width - from.width * scale) / 2 - from.left;
  const y = within.top + (within.height - from.height * scale) / 2 - from.top;
  return {
    ghost,
    shelf: 'translate(0px, 0px) scale(1)',
    full: `translate(${String(x)}px, ${String(y)}px) scale(${String(scale)})`,
  };
}

/** Grows the open book out of its cover, or just fades it in when the cover isn't known. */
export function zoomOpen(element: HTMLElement, coverElement: HTMLElement | null): void {
  if (reducedMotion()) return;
  const box = element.getBoundingClientRect();
  const cover = coverElement?.getBoundingClientRect() ?? null;
  const flight = coverElement ? flyingCover(element, coverElement) : null;
  if (flight) {
    flight.ghost
      .animate(
        [
          { transform: flight.shelf, opacity: 1 },
          { transform: flight.full, opacity: 1, offset: 0.62 },
          { transform: flight.full, opacity: 0 },
        ],
        { duration: FLIGHT_MS, easing: EASE, fill: 'forwards' },
      )
      .finished.catch(() => undefined)
      .finally(() => {
        flight.ghost.remove();
      });
  }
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
export async function zoomClose(element: HTMLElement, coverElement: HTMLElement | null): Promise<void> {
  if (reducedMotion()) return;
  const box = element.getBoundingClientRect();
  const cover = coverElement?.getBoundingClientRect() ?? null;
  const flight = coverElement ? flyingCover(element, coverElement) : null;
  const animations = cover
    ? [
        ...(flight
          ? [
              flight.ghost.animate(
                [
                  { transform: flight.full, opacity: 0 },
                  { transform: flight.full, opacity: 1, offset: 0.3 },
                  { transform: flight.shelf, opacity: 1 },
                ],
                { duration: CLOSE_MS + 60, easing: EASE, fill: 'forwards' },
              ),
            ]
          : []),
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
  flight?.ghost.remove();
}
