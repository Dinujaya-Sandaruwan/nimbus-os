import { RibbonGroup } from '../../shared/ui/RibbonGroup';

import { ColorsButton, FontsButton, ThemesButton } from './ThemeButtons';

/** Design: the document's theme, its colours and fonts. */
export function DesignTab() {
  return (
    <RibbonGroup label="Document Formatting">
      <ThemesButton />
      <ColorsButton />
      <FontsButton />
    </RibbonGroup>
  );
}
