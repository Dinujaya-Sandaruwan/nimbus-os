import type { ReactNode } from 'react';

import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';

import { PageColorButton } from './PageColorButton';
import { SpacingButton } from './SpacingButton';
import { ColorsButton, FontsButton, ThemesButton } from './ThemeButtons';

/**
 * Design: the document's theme, its colours and fonts, and what its pages
 * are drawn on. The watermark and page borders are other features', passed in.
 */
export function DesignTab({
  watermark,
  pageBorders,
}: {
  watermark: ReactNode;
  pageBorders: ReactNode;
}) {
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
        {pageBorders}
      </RibbonGroup>
    </>
  );
}
