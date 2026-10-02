/** Steps `value` to the next multiple of `step` either way, as the Office apps' spin boxes do. */
export function spinStep(value: number, step: number, direction: 1 | -1): number {
  const steps = value / step;
  const next = direction > 0 ? Math.floor(steps + 1e-6) + 1 : Math.ceil(steps - 1e-6) - 1;
  return Math.round(next * step * 1e6) / 1e6;
}
