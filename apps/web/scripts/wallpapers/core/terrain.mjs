// Renders a heightfield column by column.
//
// The camera has no pitch or roll and frames the shot with a lens shift, so each
// image column is a vertical plane through the camera. Going up a column, the
// ray's hit distance only ever grows, so a march can continue where the row
// below stopped. That makes full 4K supersampled terrain cost about as much as a
// single depth sweep per column. Steps are bounded by the terrain's maximum
// slope, so even a thin crest is hit exactly and silhouettes come out clean.

/**
 * @typedef {object} TerrainConfig
 * @property {number} W output width
 * @property {number} H output height
 * @property {number} ss supersampling per axis
 * @property {number} focal focal length in output pixels
 * @property {number} horizon row of the horizon in output pixels
 * @property {{x:number,y:number,z:number,yaw:number}} camera
 * @property {(x:number,z:number,t:number)=>number} height
 * @property {number} slope upper bound of the terrain's slope
 * @property {number} tNear
 * @property {number} tFar
 * @property {(out:Float64Array,t:number,x:number,y:number,z:number,dx:number,dy:number,dz:number,px:number,py:number)=>void} shade
 * @property {(out:Float64Array,dx:number,dy:number,dz:number,px:number,py:number)=>void} background
 */

/** Renders output column `col`, writing RGB and sky coverage into fb (RGBA floats). */
export function renderTerrainColumn(col, cfg, fb) {
  const { W, H, ss, focal, horizon, camera, height, slope, tNear, tFar, shade, background } = cfg;
  const out = new Float64Array(3);
  const cosY = Math.cos(camera.yaw);
  const sinY = Math.sin(camera.yaw);
  const weight = 1 / (ss * ss);
  const rows = H * ss;
  const minStep = 0.2 / (focal * ss * slope);
  const cx = camera.x;
  const cy = camera.y;
  const cz = camera.z;

  for (let sub = 0; sub < ss; sub++) {
    const px = col + (sub + 0.5) / ss;
    const vx = (px - W / 2) / focal;
    const hx = vx * cosY + sinY;
    const hz = -vx * sinY + cosY;
    let t = tNear;
    let done = false;

    for (let r = rows - 1; r >= 0; r--) {
      const py = (r + 0.5) / ss;
      const s = (horizon - py) / focal;
      const len = Math.sqrt(hx * hx + hz * hz + s * s);
      const row = Math.floor(py);
      const idx = (row * W + col) * 4;
      let hit = false;

      if (!done) {
        let prev = t;
        const rate = Math.max(0.05, slope - s);
        while (t < tFar) {
          const wx = cx + t * hx;
          const wz = cz + t * hz;
          const gap = cy + s * t - height(wx, wz, t);
          if (gap <= 0) {
            hit = true;
            break;
          }
          prev = t;
          t += Math.max(t * minStep, gap / rate);
        }
        if (hit) {
          let lo = prev;
          let hi = t;
          for (let i = 0; i < 7 && hi - lo > t * 2e-6; i++) {
            const mid = (lo + hi) * 0.5;
            if (cy + s * mid - height(cx + mid * hx, cz + mid * hz, mid) <= 0) hi = mid;
            else lo = mid;
          }
          t = hi;
        } else {
          done = true;
        }
      }

      if (hit) {
        const wx = cx + t * hx;
        const wz = cz + t * hz;
        const wy = cy + s * t;
        shade(out, t, wx, wy, wz, hx / len, s / len, hz / len, px, py);
      } else {
        background(out, hx / len, s / len, hz / len, px, py);
        fb[idx + 3] += weight;
      }
      fb[idx] += out[0] * weight;
      fb[idx + 1] += out[1] * weight;
      fb[idx + 2] += out[2] * weight;
    }
  }
}
