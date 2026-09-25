import { create } from 'zustand';

import type { NetworkState } from '@/system/vm/worker/types';
import { machine } from '@/system/vm/machine';

export type { NetworkState };

/** The virtual machine's link to the network relay. */
export const useNetworkStore = create<{ state: NetworkState }>()(() => ({
  state: machine.network,
}));

machine.events.on('network', (state) => useNetworkStore.setState({ state }));

export function networkLabel(state: NetworkState): string {
  switch (state) {
    case 'online':
      return 'Connected';
    case 'connecting':
      return 'Connecting…';
    case 'offline':
      return 'Relay unreachable';
    case 'disabled':
      return 'Not configured';
  }
}
