import { RibbonGroup, Row, Rows } from '../../shared/ui/RibbonGroup';

import { PageColorButton } from './PageColorButton';
import { SpacingButton } from './SpacingButton';
import { ColorsButton, FontsButton, ThemesButton } from './ThemeButtons';

/** Design: the document's theme, its colours and fonts, and what its pages are drawn on. */
export function DesignTab() {
  return (
    <>
      <RibbonGroup label="Document Formatting">
        <ThemesButton />
        <ColorsButton />
        <FontsButton />
        <Rows>
          <Row>
            <SpacingButton />
          </Row>
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Page Background">
        <PageColorButton />
      </RibbonGroup>
    </>
  );
}
