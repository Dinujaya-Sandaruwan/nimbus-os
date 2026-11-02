/**
 * Mixes the two sides of a transition on the GPU, each already drawn the
 * size of the sequence. A missing side is transparent, so a one-sided
 * transition fades to whatever is on the tracks below.
 */
import type { Sequence } from '../model/types';
import { transitionDef, transitionValues } from '../transitions/registry';
import type { Compositor, Target } from './compositor';
import type { LayerPicture } from './layers';

type TransitionPicture = Extract<LayerPicture, { kind: 'transition' }>;

/** The mixed picture; `from` and `to` are released. */
export function transitionPass(
  compositor: Compositor,
  sequence: Sequence,
  picture: TransitionPicture,
  from: Target | null,
  to: Target | null,
  scale: number,
): Target {
  const width = sequence.width * scale;
  const height = sequence.height * scale;
  const a = from ?? compositor.target(width, height);
  const b = to ?? compositor.target(width, height);
  const { transition, progress } = picture;
  const def = transitionDef(transition.type);
  if (!def?.shader) {
    // An unknown transition cuts at its middle.
    const [kept, dropped] = progress < 0.5 ? [a, b] : [b, a];
    compositor.release(dropped);
    return kept;
  }
  const values = transitionValues(transition, {
    width: sequence.width,
    height: sequence.height,
    sequenceWidth: sequence.width,
    sequenceHeight: sequence.height,
  });
  // Reversed, it plays backwards with the sides swapped: an iris closes onto the picture coming in.
  const inputs = transition.reversed ? [b, a] : [a, b];
  const out = compositor.target(width, height);
  compositor.pass(
    def.shader,
    inputs,
    { u_progress: transition.reversed ? 1 - progress : progress, ...def.uniforms?.(values, scale) },
    out,
  );
  compositor.release(a);
  compositor.release(b);
  return out;
}
