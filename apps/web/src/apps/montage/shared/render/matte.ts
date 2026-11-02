/**
 * Track Matte Key's cut: a placed layer keeps only as much of each pixel
 * as another track's picture has alpha (or brightness) there, or the
 * opposite when reversed.
 */
import type { TrackMatte } from './layers';
import { PASS_HEADER, type Compositor, type Target } from './compositor';

// The matte is premultiplied, so its luma already falls to 0 where it's see-through.
const MATTE_CUT = `${PASS_HEADER}
uniform sampler2D u_input1;
uniform bool u_luma;
uniform bool u_reverse;
void main() {
  vec4 m = texture(u_input1, v_uv);
  float k = u_luma ? dot(m.rgb, vec3(0.2126, 0.7152, 0.0722)) : m.a;
  if (u_reverse) k = 1.0 - k;
  outColor = texture(u_input, v_uv) * k;
}
`;

/** `layer` cut by `matte`, both the size of the sequence; the caller releases both. */
export function cutByMatte(
  compositor: Compositor,
  layer: Target,
  matte: Target,
  settings: TrackMatte,
): Target {
  const out = compositor.target(layer.width, layer.height);
  compositor.pass(
    MATTE_CUT,
    [layer, matte],
    { u_luma: settings.luma, u_reverse: settings.reverse },
    out,
  );
  return out;
}
