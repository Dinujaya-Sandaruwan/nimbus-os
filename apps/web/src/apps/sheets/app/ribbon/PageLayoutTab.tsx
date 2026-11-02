import type { ReactNode } from 'react';

/** Page Layout, in Excel's order: page setup, scaling and sheet options. */
export function PageLayoutTab({
  pageSetup,
  scaleToFit,
  sheetOptions,
}: {
  pageSetup: ReactNode;
  scaleToFit: ReactNode;
  sheetOptions: ReactNode;
}) {
  return (
    <>
      {pageSetup}
      {scaleToFit}
      {sheetOptions}
    </>
  );
}
