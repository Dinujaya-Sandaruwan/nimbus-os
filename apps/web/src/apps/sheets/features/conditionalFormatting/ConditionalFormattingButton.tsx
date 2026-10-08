import { LayoutGrid } from 'lucide-react';
import { useRef, useState } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useSheetsStore } from '../../shared/store/store';

import { pickCfAction } from './cfCommands';
import { CfMenu } from './components/CfMenu';

/** Home > Styles' Conditional Formatting, with its menu of galleries and rules. */
export function ConditionalFormattingButton() {
  const store = useSheetsStore();
  const ref = useRef<HTMLSpanElement>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return (
    <span ref={ref} style={{ display: 'contents' }}>
      <RibbonButton
        label="Conditional Formatting"
        icon={<LayoutGrid size={22} />}
        size="large"
        tip="Easily spot trends and patterns in your data using bars, colors and icons to visually highlight important values."
        pressed={anchor !== null}
        onClick={() => {
          const button = ref.current?.firstElementChild;
          setAnchor(anchor || !(button instanceof HTMLElement) ? null : button);
        }}
      />
      {anchor && (
        <CfMenu
          anchor={anchor}
          onClose={() => setAnchor(null)}
          onPick={(action) => pickCfAction(store, action)}
        />
      )}
    </span>
  );
}
