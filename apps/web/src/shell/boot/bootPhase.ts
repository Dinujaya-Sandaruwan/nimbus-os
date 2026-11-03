/** The length of the boot screen's animation cycle in index.html, in ms. */
const BOOT_CYCLE_MS = 4800;

/** A screen taking over from another sets this as `--boot-phase`, to carry on in step with it. */
export const bootPhase = (): string => `${String(-(performance.now() % BOOT_CYCLE_MS))}ms`;
