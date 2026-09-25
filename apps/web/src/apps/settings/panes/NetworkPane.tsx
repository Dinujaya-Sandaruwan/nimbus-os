import { useEffect, useState } from 'react';

import { networkLabel, useNetworkStore } from '@/stores/network';
import { currentRelay } from '@/system/network/endpoints';
import { machine } from '@/system/vm/machine';

import { Button, Group, Row } from '../controls';
import styles from '../Settings.module.css';

interface GuestAddress {
  address: string | null;
  gateway: string | null;
  dns: string | null;
}

async function readGuestAddress(): Promise<GuestAddress> {
  const { stdout } = await machine.agent.exec(
    "ip -4 -o addr show eth0 2>/dev/null | awk '{print $4}'; ip route 2>/dev/null | awk '/^default/ {print $3}'; awk '/^nameserver/ {print $2; exit}' /etc/resolv.conf 2>/dev/null",
  );
  const [address = '', gateway = '', dns = ''] = stdout.split('\n');
  return { address: address || null, gateway: gateway || null, dns: dns || null };
}

export function NetworkPane() {
  const state = useNetworkStore((s) => s.state);
  const relay = currentRelay();
  const [guest, setGuest] = useState<GuestAddress | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void readGuestAddress()
      .catch(() => ({ address: null, gateway: null, dns: null }))
      .then((result) => !cancelled && setGuest(result));
    return () => {
      cancelled = true;
    };
  }, [state, version]);

  return (
    <>
      <Group>
        <Row
          label={
            <span className={styles.status}>
              <span className={styles.statusDot} data-state={state} />
              {networkLabel(state)}
            </span>
          }
          description={
            state === 'online'
              ? 'Linux reaches the internet through the Nimbus relay.'
              : state === 'disabled'
                ? 'This copy of Nimbus was built without a network relay.'
                : 'The relay could not be reached. Nimbus keeps trying in the background.'
          }
        >
          <Button onClick={() => setVersion((v) => v + 1)}>Refresh</Button>
        </Row>
      </Group>
      <Group title="Details">
        <Row label="Relay">{relay ? <code>{relay.base}</code> : 'None'}</Row>
        <Row label="IP address">{guest?.address ?? '—'}</Row>
        <Row label="Router">{guest?.gateway ?? '—'}</Row>
        <Row label="DNS server">{guest?.dns ?? '—'}</Row>
      </Group>
    </>
  );
}
