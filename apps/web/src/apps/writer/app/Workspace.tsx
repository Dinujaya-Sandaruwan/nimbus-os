import { useMemo } from 'react';

import { useEquationTab } from '../features/equation/useEquationTab';
import { PageStories } from '../features/headers/PageStories';
import { PrintLayout } from '../features/pages/PrintLayout';
import { StatusBar } from '../features/status/StatusBar';
import { useShapeFormat } from '../features/textbox/useShapeFormat';
import { PageWatermark } from '../features/watermark/PageWatermark';
import { useWriter } from '../shared/editor/store';

import { DialogHost } from './DialogHost';
import { PaneHost } from './PaneHost';
import { Ribbon } from './ribbon/Ribbon';
import { ribbonTabs } from './ribbon/tabs';
import { TitleBar } from './TitleBar';
import styles from './Workspace.module.css';

export function Workspace() {
  const storyOpen = useWriter((state) => state.storyName !== null);
  const boxOpen = useShapeFormat();
  const equationOpen = useEquationTab();
  const tabs = useMemo(
    () => ribbonTabs(storyOpen, boxOpen, equationOpen),
    [storyOpen, boxOpen, equationOpen],
  );
  return (
    <div className={styles.workspace}>
      <TitleBar />
      <Ribbon tabs={tabs} />
      <div className={styles.main}>
        <PrintLayout
          pageOverlay={(index, count) => (
            <>
              <PageWatermark />
              <PageStories index={index} count={count} />
            </>
          )}
        />
        <PaneHost />
      </div>
      <StatusBar />
      <DialogHost />
    </div>
  );
}
