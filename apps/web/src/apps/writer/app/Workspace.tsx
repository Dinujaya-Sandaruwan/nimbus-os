import { PrintLayout } from '../features/pages/PrintLayout';

import { TitleBar } from './TitleBar';
import styles from './Workspace.module.css';

export function Workspace() {
  return (
    <div className={styles.workspace}>
      <TitleBar />
      <PrintLayout />
    </div>
  );
}
