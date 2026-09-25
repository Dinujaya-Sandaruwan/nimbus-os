import { useNotificationsStore } from '@/stores/notifications';
import { useSettingsStore } from '@/stores/settings';

import { Button, Group, Row, Switch } from '../controls';

export function NotificationsPane() {
  const doNotDisturb = useSettingsStore((s) => s.doNotDisturb);
  const update = useSettingsStore((s) => s.update);
  const count = useNotificationsStore((s) => s.items.length);
  const clear = useNotificationsStore((s) => s.clear);
  return (
    <>
      <Group footer="Notifications still collect in Notification Center while this is on.">
        <Row label="Do Not Disturb" description="Hide banners and silence alert sounds.">
          <Switch
            label="Do Not Disturb"
            checked={doNotDisturb}
            onChange={(value) => update({ doNotDisturb: value })}
          />
        </Row>
      </Group>
      <Group>
        <Row
          label="Notification Center"
          description={`${count} ${count === 1 ? 'notification' : 'notifications'}`}
        >
          <Button disabled={count === 0} onClick={() => clear()}>
            Clear All
          </Button>
        </Row>
      </Group>
    </>
  );
}
