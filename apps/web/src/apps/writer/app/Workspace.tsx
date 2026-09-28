import { useMemo } from 'react';

import { PrintLayout } from '../features/pages/PrintLayout';
import { StatusBar } from '../features/status/StatusBar';

import { DialogHost } from './DialogHost';
import { PaneHost } from './PaneHost';
import { Ribbon } from './ribbon/Ribbon';
import { ribbonTabs } from './ribbon/tabs';
import { TitleBar } from './TitleBar';
import styles from './Workspace.module.css';

export function Workspace() {
  const tabs = useMemo(() => ribbonTabs(), []);
  return (
    <div className={styles.workspace}>
      <TitleBar />
      <Ribbon tabs={tabs} />
      <div className={styles.main}>
        <PrintLayout />
        <PaneHost />
      </div>
      <StatusBar />
      <DialogHost />
    </div>
  );
}
