import { File, FileText, MoveHorizontal, Scaling, ZoomIn } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonCheck } from '@/components/office/RibbonFields';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';

import { openDialog, togglePane, useWriter, type ZoomFit } from '../../shared/editor/store';

import { ZOOM_DIALOG } from './ZoomDialog';

/**
 * View: how the document is shown, what's shown beside it and how near.
 * The Navigation Pane is the find feature's, named by the app.
 */
export function ViewTab({ navigationPane }: { navigationPane: string }) {
  const mode = useWriter((state) => state.mode);
  const zoom = useWriter((state) => state.zoom);
  const zoomFit = useWriter((state) => state.zoomFit);
  const ruler = useWriter((state) => state.ruler);
  const navigation = useWriter((state) => state.pane === navigationPane);
  const set = useWriter((state) => state.set);
  const run = useWriter((state) => state.runBody);
  const fit = (to: ZoomFit) => set({ zoomFit: to });

  return (
    <>
      <RibbonGroup label="Views">
        <RibbonButton
          label="Print Layout"
          icon={<FileText size={26} />}
          size="large"
          pressed={mode === 'print'}
          tip="See how the document will look when it's printed."
          onClick={() => set({ mode: 'print' })}
        />
      </RibbonGroup>
      <RibbonGroup label="Show">
        <Rows>
          <RibbonCheck label="Ruler" checked={ruler} onChange={() => set({ ruler: !ruler })} />
          <RibbonCheck
            label="Navigation Pane"
            checked={navigation}
            onChange={() => run(togglePane(navigationPane), false)}
          />
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Zoom">
        <RibbonButton
          label="Zoom"
          icon={<ZoomIn size={26} />}
          size="large"
          tip="Choose how near the document looks: a percentage, or to fit the window."
          onClick={() => run(openDialog(ZOOM_DIALOG), false)}
        />
        <RibbonButton
          label="100%"
          icon={<Scaling size={26} />}
          size="large"
          pressed={zoom === 1 && !zoomFit}
          tip="Zoom the document to 100% of its normal size."
          onClick={() => set({ zoom: 1, zoomFit: null })}
        />
        <Rows>
          <Row>
            <RibbonButton
              label="One Page"
              showLabel
              icon={<File size={15} />}
              pressed={zoomFit === 'page'}
              tip="Zoom so a whole page fits in the window."
              onClick={() => fit('page')}
            />
          </Row>
          <Row>
            <RibbonButton
              label="Page Width"
              showLabel
              icon={<MoveHorizontal size={15} />}
              pressed={zoomFit === 'width'}
              tip="Zoom so the width of the page matches the width of the window."
              onClick={() => fit('width')}
            />
          </Row>
        </Rows>
      </RibbonGroup>
    </>
  );
}
