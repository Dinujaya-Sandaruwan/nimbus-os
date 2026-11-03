import { useEffect, useState } from 'react';

import { PRODUCT_NAME, TAGLINE } from '@/components/brand/brand';
import { PepolLogo } from '@/components/brand/PepolLogo';
import { formatBytes } from '@/lib/format';
import { useWindow } from '@/shell/window/WindowContext';
import { showDialog } from '@/stores/dialogs';
import { fs } from '@/system/fs';
import { lastSavedState, saveMachine, stopAutosave } from '@/system/persistence';
import { machine } from '@/system/vm/machine';

import { Button, Group, Row } from '../controls';
import styles from '../Settings.module.css';

export function GeneralPane() {
  const window = useWindow();
  const info = machine.info;
  const [usage, setUsage] = useState<number | null>(null);
  const [saved, setSaved] = useState(lastSavedState());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fs.usage().then((bytes) => !cancelled && setUsage(bytes));
    return () => {
      cancelled = true;
    };
  }, []);

  const reset = async () => {
    const ok = await showDialog({
      title: 'Reset Nimbus to its original state?',
      message:
        'Your files, installed packages and settings in Linux will be erased, and Nimbus will restart from a fresh system. You can’t undo this.',
      windowId: window.id,
      buttons: [
        { label: 'Cancel', value: false, role: 'cancel' },
        { label: 'Erase and Restart', value: true, role: 'destructive' },
      ],
    });
    if (!ok) return;
    // Stop saving first: leaving the page would otherwise save the running
    // machine again and undo the reset.
    stopAutosave();
    machine.shutdown();
    await machine.clearSavedState();
    location.reload();
  };

  return (
    <>
      <div className={styles.about}>
        <PepolLogo size={72} />
        <div>
          <strong>{PRODUCT_NAME}</strong>
          <small lang="si">{TAGLINE}</small>
          <small>Version {__APP_VERSION__}</small>
        </div>
      </div>
      <Group title="About">
        <Row label="Linux">Alpine {info?.alpine ?? '—'}</Row>
        <Row label="Kernel">{info?.kernel ?? '—'}</Row>
        <Row label="Memory">{info ? formatBytes(info.memorySize) : '—'}</Row>
        <Row label="Files">{usage === null ? '…' : formatBytes(usage)}</Row>
      </Group>
      <Group
        title="Session"
        footer="Nimbus also saves automatically every few minutes and when you leave the page."
      >
        <Row
          label="Saved session"
          description={
            saved
              ? `Last saved ${new Date(saved.savedAt).toLocaleString()} (${formatBytes(saved.size)})`
              : 'Not saved yet'
          }
        >
          <Button
            disabled={saving}
            onClick={() => {
              setSaving(true);
              void saveMachine().then((result) => {
                setSaved(result ?? lastSavedState());
                setSaving(false);
              });
            }}
          >
            {saving ? 'Saving…' : 'Save Now'}
          </Button>
        </Row>
        <Row
          label="Reset Nimbus"
          description={
            info?.outdated
              ? 'Start again from a fresh system. A newer system is available, and resetting installs it.'
              : 'Start again from a fresh system.'
          }
        >
          <Button kind="danger" onClick={() => void reset()}>
            Reset…
          </Button>
        </Row>
      </Group>
    </>
  );
}
