import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';

import { useWriter } from '../../shared/editor/store';

import { acceptAllChanges, changesIn, goToChange, rejectAllChanges } from './changes';
import './changes.css';

/** Review ▸ Changes: go through the tracked changes in a document, and settle them. */
export function ChangesGroup() {
  const run = useWriter((state) => state.runBody);
  const inStory = useWriter((state) => state.story !== null);
  const none = useWriter((state) => changesIn(state.editor.doc).length === 0) || inStory;
  return (
    <RibbonGroup label="Changes">
      <Rows>
        <Row>
          <RibbonButton
            label="Accept All"
            showLabel
            icon={<Check size={16} />}
            disabled={none}
            tip="Keep every tracked change in the document."
            onClick={() => run(acceptAllChanges)}
          />
        </Row>
        <Row>
          <RibbonButton
            label="Reject All"
            showLabel
            icon={<X size={16} />}
            disabled={none}
            tip="Undo every tracked change in the document."
            onClick={() => run(rejectAllChanges)}
          />
        </Row>
      </Rows>
      <Rows>
        <Row>
          <RibbonButton
            label="Previous"
            showLabel
            icon={<ChevronLeft size={16} />}
            disabled={none}
            tip="Go to the tracked change before this one."
            onClick={() => run(goToChange(-1))}
          />
        </Row>
        <Row>
          <RibbonButton
            label="Next"
            showLabel
            icon={<ChevronRight size={16} />}
            disabled={none}
            tip="Go to the next tracked change."
            onClick={() => run(goToChange(1))}
          />
        </Row>
      </Rows>
    </RibbonGroup>
  );
}
