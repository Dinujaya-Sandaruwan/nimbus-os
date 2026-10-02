import {
  AArrowDown,
  AArrowUp,
  Bold,
  CaseSensitive,
  Italic,
  RemoveFormatting,
  Strikethrough,
  Subscript,
  Superscript,
  Underline,
} from 'lucide-react';
import { useMemo } from 'react';

import { keyLabel } from '@/components/office/keys';
import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';
import type { MenuEntry } from '@/shell/menu/types';

import { clearFormatting, selectionRun, setRun, toggleRun } from '../../shared/editor/format';
import { activeEditor, openDialog, useWriter } from '../../shared/editor/store';
import type { UnderlineStyle } from '../../shared/model/types';

import { FontColorButton, HighlightButton } from './ColorButtons';
import { changeCase, growFont, shrinkFont, type CaseKind } from './commands';
import { FontNameBox, FontSizeBox } from './FontBoxes';
import { FONT_DIALOG, FONT_KEYS } from './keymap';
import { TextEffectsButton } from './TextEffectsButton';

const UNDERLINES: [UnderlineStyle, string][] = [
  ['single', 'Underline'],
  ['double', 'Double underline'],
  ['thick', 'Thick underline'],
  ['dotted', 'Dotted underline'],
  ['dash', 'Dashed underline'],
  ['dotDash', 'Dot-dash underline'],
  ['dotDotDash', 'Dot-dot-dash underline'],
  ['wave', 'Wavy underline'],
  ['words', 'Words only'],
];

const CASES: [CaseKind, string][] = [
  ['sentence', 'Sentence case.'],
  ['lower', 'lowercase'],
  ['upper', 'UPPERCASE'],
  ['title', 'Capitalize Each Word'],
  ['toggle', 'tOGGLE cASE'],
];

/** Home ▸ Font: the character formatting of the selection. */
export function FontGroup() {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const current = useMemo(() => selectionRun(editor), [editor]);
  const underline = current.underline && current.underline !== 'none' ? current.underline : null;

  const underlineMenu = (): MenuEntry[] => [
    ...UNDERLINES.map(([style, label]) => ({
      label,
      checked: underline === style,
      onSelect: () => run(setRun({ underline: style })),
    })),
    { type: 'separator' },
    {
      label: 'No underline',
      disabled: !underline,
      onSelect: () => run(setRun({ underline: null })),
    },
  ];

  const caseMenu = (): MenuEntry[] =>
    CASES.map(([kind, label]) => ({ label, onSelect: () => run(changeCase(kind)) }));

  return (
    <RibbonGroup
      label="Font"
      launcher={{
        label: `Font Settings (${keyLabel(FONT_KEYS.dialog)})`,
        onClick: () => run(openDialog(FONT_DIALOG), false),
      }}
    >
      <Rows>
        <Row>
          <FontNameBox run={current} />
          <FontSizeBox run={current} />
          <RibbonButton
            label="Increase Font Size"
            icon={<AArrowUp size={16} />}
            keys={FONT_KEYS.grow}
            tip="Make the text a bit bigger."
            onClick={() => run(growFont)}
          />
          <RibbonButton
            label="Decrease Font Size"
            icon={<AArrowDown size={16} />}
            keys={FONT_KEYS.shrink}
            tip="Make the text a bit smaller."
            onClick={() => run(shrinkFont)}
          />
          <RibbonButton
            label="Change Case"
            icon={<CaseSensitive size={16} />}
            tip="Change the text to UPPERCASE, lowercase or another capitalization."
            menu={caseMenu}
          />
          <RibbonButton
            label="Clear All Formatting"
            icon={<RemoveFormatting size={16} />}
            tip="Take all formatting off the selection, leaving plain Normal text."
            onClick={() => run(clearFormatting)}
          />
        </Row>
        <Row>
          <RibbonButton
            label="Bold"
            icon={<Bold size={16} />}
            keys={FONT_KEYS.bold}
            tip="Make the text bold."
            pressed={current.bold === true}
            onClick={() => run(toggleRun('bold', true))}
          />
          <RibbonButton
            label="Italic"
            icon={<Italic size={16} />}
            keys={FONT_KEYS.italic}
            tip="Italicize the text."
            pressed={current.italic === true}
            onClick={() => run(toggleRun('italic', true))}
          />
          <RibbonButton
            label="Underline"
            icon={<Underline size={16} />}
            keys={FONT_KEYS.underline}
            tip="Underline the text."
            pressed={underline !== null}
            split
            menu={underlineMenu}
            onClick={() => run(toggleRun('underline', 'single'))}
          />
          <RibbonButton
            label="Strikethrough"
            icon={<Strikethrough size={16} />}
            tip="Draw a line through the middle of the text."
            pressed={current.strike === true}
            onClick={() => run(toggleRun('strike', true))}
          />
          <RibbonButton
            label="Subscript"
            icon={<Subscript size={16} />}
            keys={FONT_KEYS.subscript}
            tip="Type small letters just below the line of text."
            pressed={current.vertAlign === 'subscript'}
            onClick={() => run(toggleRun('vertAlign', 'subscript'))}
          />
          <RibbonButton
            label="Superscript"
            icon={<Superscript size={16} />}
            keys={FONT_KEYS.superscript}
            tip="Type small letters just above the line of text."
            pressed={current.vertAlign === 'superscript'}
            onClick={() => run(toggleRun('vertAlign', 'superscript'))}
          />
          <TextEffectsButton run={current} />
          <HighlightButton run={current} />
          <FontColorButton run={current} />
        </Row>
      </Rows>
    </RibbonGroup>
  );
}
