import { keyLabel } from '@/components/office/keys';

import { togglePane, useWriter } from '../../shared/editor/store';
import { RibbonGroup } from '../../shared/ui/RibbonGroup';

import { STYLES_PANE_KEY } from './keymap';
import { STYLES_PANE } from './pane';
import { StyleGallery } from './StyleGallery';

/** Home ▸ Styles, whose launcher shows the Styles pane. */
export function StylesGroup() {
  const run = useWriter((state) => state.run);
  return (
    <RibbonGroup
      label="Styles"
      launcher={{
        label: `Styles (${keyLabel(STYLES_PANE_KEY)})`,
        onClick: () => run(togglePane(STYLES_PANE), false),
      }}
    >
      <StyleGallery />
    </RibbonGroup>
  );
}
