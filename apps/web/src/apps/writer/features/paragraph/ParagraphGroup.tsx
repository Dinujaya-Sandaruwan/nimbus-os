import {
  ListIndentDecrease,
  ListIndentIncrease,
  Pilcrow,
  TextAlignCenter,
  TextAlignEnd,
  TextAlignJustify,
  TextAlignStart,
} from 'lucide-react';
import { useMemo, type ReactNode } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';
import type { MenuEntry } from '@/shell/menu/types';

import { selectionPara, setPara } from '../../shared/editor/paragraph';
import { activeEditor, openDialog, useWriter } from '../../shared/editor/store';
import type { Align } from '../../shared/model/types';

import { BordersButton } from './BordersButton';
import { isLineSpacing, LINE_SPACINGS, setLineSpacing, stepIndent, toggleSpace } from './commands';
import { PARAGRAPH_DIALOG } from './dialog';
import { marksShown, toggleMarks } from './formattingMarks';
import { PARA_KEYS } from './keymap';
import { ShadingButton } from './ShadingButton';

const ALIGNS: {
  align: Align;
  label: string;
  keys: string;
  icon: typeof TextAlignStart;
  tip: string;
}[] = [
  {
    align: 'left',
    label: 'Align Left',
    keys: PARA_KEYS.alignLeft,
    icon: TextAlignStart,
    tip: 'Align your content with the left margin.',
  },
  {
    align: 'center',
    label: 'Center',
    keys: PARA_KEYS.center,
    icon: TextAlignCenter,
    tip: 'Center your content on the page.',
  },
  {
    align: 'right',
    label: 'Align Right',
    keys: PARA_KEYS.alignRight,
    icon: TextAlignEnd,
    tip: 'Align your content with the right margin.',
  },
  {
    align: 'justify',
    label: 'Justify',
    keys: PARA_KEYS.justify,
    icon: TextAlignJustify,
    tip: 'Distribute your text evenly between the margins, for clean edges on both sides.',
  },
];

/** Word's line spacing icon: lines of text beside an up-and-down arrow. */
function LineSpacingIcon() {
  return (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M11 5h10M11 12h10M11 19h10" />
      <path d="M5 4v16M2 7l3-3 3 3M2 17l3 3 3-3" />
    </svg>
  );
}

const spacingLabel = (line: number) => (Number.isInteger(line) ? line.toFixed(1) : String(line));

/**
 * Home ▸ Paragraph: alignment, indents and spacing of the selected
 * paragraphs. `lists` is the list buttons that lead its first row, and
 * `sort` the Sort button after the indents.
 */
export function ParagraphGroup({ lists, sort }: { lists?: ReactNode; sort?: ReactNode }) {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const current = useMemo(() => selectionPara(editor), [editor]);
  // A paragraph no style aligns is aligned left.
  const align = 'align' in current ? (current.align ?? 'left') : undefined;
  const openSettings = () => run(openDialog(PARAGRAPH_DIALOG), false);

  const spacingMenu = (): MenuEntry[] => [
    ...LINE_SPACINGS.map((line) => ({
      label: spacingLabel(line),
      checked: isLineSpacing(current, line),
      onSelect: () => run(setLineSpacing(line)),
    })),
    { type: 'separator' },
    { label: 'Line Spacing Options…', onSelect: openSettings },
    {
      label:
        (current.spaceBefore ?? 0) > 0
          ? 'Remove Space Before Paragraph'
          : 'Add Space Before Paragraph',
      onSelect: () => run(toggleSpace('spaceBefore')),
    },
    {
      label:
        (current.spaceAfter ?? 0) > 0
          ? 'Remove Space After Paragraph'
          : 'Add Space After Paragraph',
      onSelect: () => run(toggleSpace('spaceAfter')),
    },
  ];

  return (
    <RibbonGroup
      label="Paragraph"
      launcher={{ label: 'Paragraph Settings', onClick: openSettings }}
    >
      <Rows>
        <Row>
          {lists}
          <RibbonButton
            label="Decrease Indent"
            icon={<ListIndentDecrease size={16} />}
            keys={PARA_KEYS.outdent}
            tip="Move your paragraph closer to the margin."
            onClick={() => run(stepIndent(-1))}
          />
          <RibbonButton
            label="Increase Indent"
            icon={<ListIndentIncrease size={16} />}
            keys={PARA_KEYS.indent}
            tip="Move your paragraph farther away from the margin."
            onClick={() => run(stepIndent(1))}
          />
          {sort}
          <RibbonButton
            label="Show/Hide ¶"
            icon={<Pilcrow size={16} />}
            keys={PARA_KEYS.showMarks}
            tip="Show paragraph marks and other hidden formatting symbols."
            pressed={marksShown(editor)}
            onClick={() => run(toggleMarks)}
          />
        </Row>
        <Row>
          {ALIGNS.map(({ align: value, label, keys, icon: Icon, tip }) => (
            <RibbonButton
              key={value}
              label={label}
              icon={<Icon size={16} />}
              keys={keys}
              tip={tip}
              pressed={align === value}
              onClick={() => run(setPara({ align: value }))}
            />
          ))}
          <RibbonButton
            label="Line and Paragraph Spacing"
            icon={<LineSpacingIcon />}
            tip="Choose how much space appears between lines of text or between paragraphs."
            menu={spacingMenu}
          />
          <ShadingButton />
          <BordersButton />
        </Row>
      </Rows>
    </RibbonGroup>
  );
}
