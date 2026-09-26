import { describe, expect, it } from 'vitest';

import { machineFingerprint, savedMachineOptions, type SavedStateMeta } from './state-store';

const OLD = {
  memory_size: 256 * 1024 * 1024,
  vga_memory_size: 2 * 1024 * 1024,
  cmdline: 'rw root=host9p',
  net_device: { type: 'virtio' },
  disable_mouse: true,
};

const CURRENT = { ...OLD, vga_memory_size: 16 * 1024 * 1024 };

function meta(fields: Partial<SavedStateMeta>): SavedStateMeta {
  return { savedAt: 0, size: 0, rawSize: 0, machine: '', backend: 'idb', ...fields };
}

describe('savedMachineOptions', () => {
  it('returns the recorded options', () => {
    const saved = meta({ machine: machineFingerprint(OLD), options: OLD });
    expect(savedMachineOptions(saved, CURRENT)).toEqual(OLD);
  });

  it('recovers the options of machines saved before they were recorded', () => {
    // The fingerprint keeps top-level values but empties nested objects.
    const saved = meta({ machine: machineFingerprint(OLD) });
    expect(JSON.parse(saved.machine)).toMatchObject({ net_device: {} });
    expect(savedMachineOptions(saved, CURRENT)).toEqual(OLD);
  });

  it('gives up when a nested option is unknown to the current image', () => {
    const saved = meta({ machine: machineFingerprint({ ...OLD, screen: { scale: 1 } }) });
    expect(savedMachineOptions(saved, CURRENT)).toBeNull();
  });

  it('gives up on fingerprints it cannot read', () => {
    expect(savedMachineOptions(meta({ machine: 'nonsense' }), CURRENT)).toBeNull();
    expect(savedMachineOptions(meta({ machine: '{}' }), CURRENT)).toBeNull();
  });
});
