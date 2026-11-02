import type { ReactNode } from 'react';

import { PageSetupGroup } from './PageSetupGroup';

/**
 * Layout: how the pages are set up and how paragraphs sit on them. Breaks
 * and the paragraph spin boxes are other features', passed in.
 */
export function LayoutTab({ breaks, paragraph }: { breaks: ReactNode; paragraph: ReactNode }) {
  return (
    <>
      <PageSetupGroup breaks={breaks} />
      {paragraph}
    </>
  );
}
