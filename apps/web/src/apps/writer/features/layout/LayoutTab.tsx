import type { ReactNode } from 'react';

import { PageSetupGroup } from './PageSetupGroup';

/**
 * Layout: how the pages are set up and how paragraphs sit on them. Breaks
 * are another feature's, passed in.
 */
export function LayoutTab({ breaks }: { breaks: ReactNode }) {
  return <PageSetupGroup breaks={breaks} />;
}
