import { useMemo } from 'react';

import { useEquationTab } from '../features/equation/useEquationTab';
import { PageStories } from '../features/headers/PageStories';
import { parseStoryName } from '../features/headers/stories';
import { noteLayout } from '../features/notes/noteDom';
import { PageNotes } from '../features/notes/PageNotes';
import { WORD_COUNT_DIALOG } from '../features/proofing/wordCount';
import { PrintLayout } from '../features/pages/PrintLayout';
import { StatusBar } from '../features/status/StatusBar';
import { ZOOM_DIALOG } from '../features/view/ZoomDialog';
import { useShapeFormat } from '../features/textbox/useShapeFormat';
import { PageWatermark } from '../features/watermark/PageWatermark';
import { openDialog, useWriter } from '../shared/editor/store';

import { DialogHost } from './DialogHost';
import { PaneHost } from './PaneHost';
import { Ribbon } from './ribbon/Ribbon';
import { ribbonTabs } from './ribbon/tabs';
import { TitleBar } from './TitleBar';
import styles from './Workspace.module.css';

export function Workspace() {
  const headerOpen = useWriter((state) => parseStoryName(state.storyName) !== null);
  const boxOpen = useShapeFormat();
  const equationOpen = useEquationTab();
  const run = useWriter((state) => state.runBody);
  const tabs = useMemo(
    () => ribbonTabs(headerOpen, boxOpen, equationOpen),
    [headerOpen, boxOpen, equationOpen],
  );
  return (
    <div className={styles.workspace}>
      <TitleBar />
      <Ribbon tabs={tabs} />
      <div className={styles.main}>
        <PrintLayout
          notes={noteLayout}
          pageOverlay={(index, count) => (
            <>
              <PageWatermark />
              <PageStories index={index} count={count} />
              <PageNotes index={index} count={count} />
            </>
          )}
        />
        <PaneHost />
      </div>
      <StatusBar
        onWordCount={() => run(openDialog(WORD_COUNT_DIALOG), false)}
        onZoom={() => run(openDialog(ZOOM_DIALOG), false)}
      />
      <DialogHost />
    </div>
  );
}
