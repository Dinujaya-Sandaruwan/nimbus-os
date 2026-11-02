import { keyLabel } from '@/components/office/keys';
import { RibbonGroup } from '@/components/office/RibbonGroup';

import { togglePane, useWriter } from '../../shared/editor/store';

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
