/**
 * After Print Layout has paginated again, as it does over the next few
 * frames, so page numbers worked out then are the pages' new ones.
 */
export function afterLayout(then: () => void) {
  let frames = 4;
  const tick = () => (--frames ? requestAnimationFrame(tick) : then());
  requestAnimationFrame(tick);
}
