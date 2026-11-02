/** The View tab: ways of seeing the deck, and how close. */
import { LayoutGrid, Maximize, PanelBottom, RectangleHorizontal, Scan, Stamp } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup } from '@/components/office/RibbonGroup';

import { useSlides, useSlidesApi } from '../../shared/store/store';

export function ViewTab() {
  const store = useSlidesApi();
  const view = useSlides((state) => state.view);
  const showNotes = useSlides((state) => state.showNotes);
  const zoom = useSlides((state) => state.zoom);
  return (
    <>
      <RibbonGroup label="Presentation Views">
        <RibbonButton
          label="Normal"
          size="large"
          icon={<RectangleHorizontal size={24} />}
          pressed={view === 'normal'}
          onClick={() => store.getState().setView('normal')}
        />
        <RibbonButton
          label="Slide Sorter"
          size="large"
          icon={<LayoutGrid size={24} />}
          pressed={view === 'sorter'}
          onClick={() => store.getState().setView('sorter')}
        />
      </RibbonGroup>
      <RibbonGroup label="Master Views">
        <RibbonButton
          label="Slide Master"
          size="large"
          icon={<Stamp size={24} />}
          pressed={view === 'master'}
          onClick={() => store.getState().setView('master')}
        />
      </RibbonGroup>
      <RibbonGroup label="Show">
        <RibbonButton
          label="Notes"
          size="large"
          icon={<PanelBottom size={24} />}
          pressed={showNotes}
          disabled={view !== 'normal'}
          onClick={() => store.getState().set({ showNotes: !showNotes })}
        />
      </RibbonGroup>
      <RibbonGroup label="Zoom">
        <RibbonButton
          label="100%"
          size="large"
          icon={<Scan size={24} />}
          disabled={view === 'sorter'}
          pressed={zoom === 1}
          onClick={() => store.getState().setZoom(1)}
        />
        <RibbonButton
          label="Fit to Window"
          size="large"
          icon={<Maximize size={24} />}
          disabled={view === 'sorter'}
          pressed={zoom === 'fit'}
          onClick={() => store.getState().setZoom('fit')}
        />
      </RibbonGroup>
    </>
  );
}
