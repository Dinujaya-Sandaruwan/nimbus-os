import { ArrowDownToLine, ArrowLeftToLine, ArrowRightToLine, ArrowUpToLine } from 'lucide-react';
import { useState } from 'react';

import { RibbonSpin } from '@/components/office/RibbonFields';
import { RibbonGroup, Rows } from '@/components/office/RibbonGroup';

import { selectionPara, setPara } from '../../shared/editor/paragraph';
import { activeEditor, useWriter } from '../../shared/editor/store';
import { defaultUnit, formatLength, LENGTH_STEP, parseLength } from '../../shared/model/units';

import { MAX_INDENT, MAX_SPACE, MIN_INDENT } from './dialog';
import styles from './ParagraphLayoutGroup.module.css';

const points = (value: number) => `${Number(value.toFixed(1))} pt`;

/**
 * Layout ▸ Paragraph: the selected paragraphs' indents and the space
 * around them, typed or stepped. A mixed selection shows nought.
 */
export function ParagraphLayoutGroup() {
  const run = useWriter((state) => state.run);
  const editor = useWriter(activeEditor);
  const para = selectionPara(editor, true);
  const [unit] = useState(() => defaultUnit());
  const indent = {
    format: (pt: number) => formatLength(pt, unit),
    parse: (text: string) => parseLength(text, unit),
    step: LENGTH_STEP[unit],
    min: MIN_INDENT,
    max: MAX_INDENT,
  };
  const space = {
    format: points,
    parse: (text: string) => parseLength(text, 'pt'),
    step: 6,
    min: 0,
    max: MAX_SPACE,
  };

  return (
    <RibbonGroup label="Paragraph">
      <div className={styles.column}>
        <Rows>
          <span className={styles.caption}>Indent</span>
          <RibbonSpin
            label="Left"
            icon={<ArrowRightToLine size={15} />}
            value={para.indentLeft ?? 0}
            {...indent}
            onChange={(indentLeft) => run(setPara({ indentLeft }), false)}
          />
          <RibbonSpin
            label="Right"
            icon={<ArrowLeftToLine size={15} />}
            value={para.indentRight ?? 0}
            {...indent}
            onChange={(indentRight) => run(setPara({ indentRight }), false)}
          />
        </Rows>
      </div>
      <div className={styles.column}>
        <Rows>
          <span className={styles.caption}>Spacing</span>
          <RibbonSpin
            label="Before"
            icon={<ArrowUpToLine size={15} />}
            value={para.spaceBefore ?? 0}
            {...space}
            onChange={(spaceBefore) => run(setPara({ spaceBefore }), false)}
          />
          <RibbonSpin
            label="After"
            icon={<ArrowDownToLine size={15} />}
            value={para.spaceAfter ?? 0}
            {...space}
            onChange={(spaceAfter) => run(setPara({ spaceAfter }), false)}
          />
        </Rows>
      </div>
    </RibbonGroup>
  );
}
