import { SquareDashed } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { openDialog, useWriter } from '../../shared/editor/store';

import { BORDERS_DIALOG } from './bordersShading';

/** Design ▸ Page Borders: Borders and Shading, opened on its Page Border tab. */
export function PageBordersButton() {
  const run = useWriter((state) => state.run);
  return (
    <RibbonButton
      label="Page Borders"
      size="large"
      icon={<SquareDashed size={26} />}
      tip="Add or change the border around the page."
      onClick={() => run(openDialog(BORDERS_DIALOG, 'page'), false)}
    />
  );
}
