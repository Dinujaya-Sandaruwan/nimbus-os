import { Baseline } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useWriter } from '../../shared/editor/store';

import { hyphenationOn, setHyphenation } from './hyphenation';

/** Layout ▸ Hyphenation: None, or Automatic as the language breaks words. */
export function HyphenationButton() {
  const run = useWriter((state) => state.runBody);
  const on = useWriter((state) => hyphenationOn(state.editor));
  return (
    <RibbonButton
      label="Hyphenation"
      showLabel
      icon={<Baseline size={16} />}
      tip="When a word runs past the end of a line, break it with a hyphen instead of moving it all to the next line."
      menu={() => [
        { label: 'None', checked: !on, onSelect: () => run(setHyphenation(false)) },
        { label: 'Automatic', checked: on, onSelect: () => run(setHyphenation(true)) },
      ]}
    />
  );
}
