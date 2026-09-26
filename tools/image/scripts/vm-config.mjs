// Emulator settings shared by the snapshot builder and the web client.
//
// A v86 snapshot can only be restored into a machine with the same devices
// and memory size, so these options are written into the image manifest
// and the browser passes them to v86 verbatim.

/** Kernel command line: 9p root with mmap caching keeps the guest coherent
 * with files the desktop writes directly into the shared filesystem. */
export const CMDLINE = [
  'rw',
  'root=host9p',
  'rootfstype=9p',
  'rootflags=trans=virtio,cache=mmap,msize=512000',
  'console=ttyS0',
  'tsc=reliable',
  'mitigations=off',
  'random.trust_cpu=on',
].join(' ');

export function vmOptions({ memoryMiB = 256 } = {}) {
  return {
    memory_size: memoryMiB * 1024 * 1024,
    // Room for the largest screen the emulator draws, 2560x1600: bochs-drm
    // only offers modes that fit twice into video memory (the old and new
    // screen during a resize).
    vga_memory_size: 32 * 1024 * 1024,
    cmdline: CMDLINE,
    uart1: true,
    net_device: { type: 'virtio' },
    // These only turn off v86's DOM input listeners; the PS/2 keyboard and
    // mouse stay, and the Display app feeds them from the worker.
    disable_keyboard: true,
    disable_mouse: true,
    disable_speaker: true,
  };
}

/** @param {{ v86: Record<string, unknown> }} manifest */
export function bootOptions(manifest) {
  return { ...manifest.v86 };
}
