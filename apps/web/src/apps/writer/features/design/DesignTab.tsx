import type { ReactNode } from 'react';

import { RibbonGroup, Row, Rows } from '../../shared/ui/RibbonGroup';

import { PageColorButton } from './PageColorButton';
import { SpacingButton } from './SpacingButton';
import { ColorsButton, FontsButton, ThemesButton } from './ThemeButtons';

/**
 * Design: the document's theme, its colours and fonts, and what its pages
 * are drawn on. The watermark is its own feature's, passed in.
 */
export function DesignTab({ watermark }: { watermark: ReactNode }) {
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
        {watermark}
        <PageColorButton />
      </RibbonGroup>
    </>
  );
}
