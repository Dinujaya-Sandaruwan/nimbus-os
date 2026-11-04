/** The boot screen's parts, styled by the inline rules in index.html. `shell/boot/BootArt.tsx` draws the same. */
export const BOOT_MARK = `<div class="boot-mark" role="img" aria-label="Pepol OS">
  <div class="boot-piece boot-piece-fruit"></div>
  <div class="boot-piece boot-piece-name"></div>
  <div class="boot-piece boot-piece-sinhala"></div>
</div>`;

export const BOOT_CHASE = `<div class="boot-chase" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>`;

/** The length of the boot screen's animation cycle in index.html, in ms. */
const BOOT_CYCLE_MS = 4800;

/** A screen taking over from another sets this as `--boot-phase`, to carry on in step with it. */
export const bootPhase = (): string => `${String(-(performance.now() % BOOT_CYCLE_MS))}ms`;
