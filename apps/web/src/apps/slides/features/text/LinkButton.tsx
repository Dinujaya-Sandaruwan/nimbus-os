import { Link } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useSlidesApi } from '../../shared/store/store';

import { useHasText } from './useTextFormat';

/** Insert's Link button, for words or a box of them. */
export function LinkButton() {
  const store = useSlidesApi();
  const hasText = useHasText();
  return (
    <RibbonButton
      label="Link"
      size="large"
      icon={<Link size={24} />}
      keys="Mod-k"
      disabled={!hasText}
      tip="Select some text to link it to a web page or email address."
      onClick={() => store.getState().set({ dialog: 'link' })}
    />
  );
}
