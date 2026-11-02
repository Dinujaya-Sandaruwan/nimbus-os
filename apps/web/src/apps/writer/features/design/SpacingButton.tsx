import { BetweenHorizontalStart } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useWriter } from '../../shared/editor/store';

import { currentSpacing, setParagraphSpacing, SPACING_PRESETS } from './spacing';

const points = (value: number) => `${value} pt`;

/** Design ▸ Paragraph Spacing: the whole document's line and paragraph spacing at once. */
export function SpacingButton() {
  const run = useWriter((state) => state.runBody);
  const editor = useWriter((state) => state.editor);
  return (
    <RibbonButton
      label="Paragraph Spacing"
      showLabel
      icon={<BetweenHorizontalStart size={16} />}
      tip="Quickly change the line and paragraph spacing in the document."
      menu={() => {
        const current = currentSpacing(editor);
        const [first, ...builtIn] = SPACING_PRESETS;
        const entry = (preset: (typeof SPACING_PRESETS)[number]) => ({
          label: `${preset.name} — ${preset.line} lines, ${points(preset.after)} after`,
          checked: preset === current,
          onSelect: () => run(setParagraphSpacing(preset)),
        });
        return [
          { type: 'header' as const, label: 'Style Set' },
          ...(first ? [entry(first)] : []),
          { type: 'header' as const, label: 'Built-In' },
          ...builtIn.map(entry),
        ];
      }}
    />
  );
}
