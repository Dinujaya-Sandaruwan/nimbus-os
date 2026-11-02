import { RibbonGroup } from '@/components/office/RibbonGroup';

import { ArrangeButtons } from '../../features/arrange/ArrangeButtons';
import { ClipboardGroup } from '../../features/arrange/ClipboardGroup';
import { EditingGroup } from '../../features/find/EditingGroup';
import { ShapesButton, TextBoxButton } from '../../features/insert/InsertButtons';
import { NewSlideButton, SlideRows } from '../../features/insert/SlideButtons';
import { FontGroup } from '../../features/text/FontGroup';
import { ParagraphGroup } from '../../features/text/ParagraphGroup';

export function HomeTab() {
  return (
    <>
      <ClipboardGroup />
      <RibbonGroup label="Slides">
        <NewSlideButton />
        <SlideRows />
      </RibbonGroup>
      <FontGroup />
      <ParagraphGroup />
      <RibbonGroup label="Drawing">
        <ShapesButton size="large" />
        <TextBoxButton size="large" />
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'auto auto',
            alignContent: 'center',
            gap: '0 4px',
          }}
        >
          <ArrangeButtons />
        </div>
      </RibbonGroup>
      <EditingGroup />
    </>
  );
}
