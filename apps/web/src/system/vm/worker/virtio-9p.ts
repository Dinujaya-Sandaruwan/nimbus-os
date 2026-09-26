/**
 * Keeps saved machines consistent with the 9p root filesystem.
 *
 * v86's 9p device takes a request off the guest's queue as soon as it
 * arrives, but the reply can wait for file contents to load from the
 * network. The request lives only in that pending promise, so a machine
 * saved in between comes back with the request taken and never answered,
 * and the Linux process that made it waits forever (state D). Saves
 * therefore wait until every request has its reply. Replaying such a request
 * on restore is not safe: the guest may already have freed its buffers.
 */
import type { V86Emulator, V86VirtQueue } from './v86-internals';

/** How often to check whether outstanding requests have been answered. */
const POLL_MS = 10;

function queueOf(machine: V86Emulator): V86VirtQueue | null {
  const queue = machine.v86?.cpu.devices.virtio_9p?.virtqueue;
  return queue?.enabled && queue.used_addr ? queue : null;
}

/**
 * Requests the device has taken from the guest's queue and not yet answered.
 * Right after a restore, before the machine runs, these are the requests lost
 * by a save made while they were outstanding: they are never answered.
 */
export function pendingRequests(machine: V86Emulator): number {
  const queue = queueOf(machine);
  if (!queue) return 0;
  return (queue.avail_last_idx - queue.used_get_idx() - queue.num_staged_replies) & 0xffff;
}

/**
 * Resolves once no request is outstanding apart from the `lost` ones, or
 * rejects after `timeoutMs`. The caller must save without awaiting anything
 * in between, so that no new request can start first.
 */
export async function whenRequestsAnswered(
  machine: V86Emulator,
  lost: number,
  timeoutMs: number,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (pendingRequests(machine) > lost) {
    if (Date.now() > deadline) throw new Error('Linux is still waiting for files to load');
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}
