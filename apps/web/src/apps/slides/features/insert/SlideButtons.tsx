/** New Slide and Layout, each with a gallery of the layouts, for Home and Insert. */
import { LayoutTemplate, Plus, RotateCcw, Trash2 } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { Rows } from '@/components/office/RibbonGroup';

import { masterOf } from '../../shared/model/resolve';
import { SlideThumb } from '../../shared/render/SlideView';
import { applyLayout, deleteSlides, newSlide, resetSlides } from '../../shared/store/ops';
import { currentSurface, useSlides, useSlidesApi } from '../../shared/store/store';
import { Gallery, GalleryTile } from '../../shared/ui/Gallery';

function LayoutGallery({ onPick }: { onPick: (id: string) => void }) {
  const deck = useSlides((state) => state.deck);
  const master = useSlides((state) => masterOf(state.deck, currentSurface(state)));
  const current = useSlides((state) => {
    const surface = currentSurface(state);
    return 'layoutId' in surface ? surface.layoutId : null;
  });
  const layouts = deck.layouts.filter((layout) => layout.masterId === master.id);
  return (
    <div style={{ width: 400 }}>
      <Gallery columns={3} label="Layouts">
        {layouts.map((layout) => (
          <GalleryTile
            key={layout.id}
            label={layout.name}
            caption
            selected={layout.id === current}
            onClick={() => onPick(layout.id)}
          >
            <SlideThumb deck={deck} surface={layout} width={116} />
          </GalleryTile>
        ))}
      </Gallery>
    </div>
  );
}

export function NewSlideButton() {
  const store = useSlidesApi();
  const master = useSlides((state) => state.view === 'master');
  return (
    <RibbonButton
      label="New Slide"
      size="large"
      icon={<Plus size={24} />}
      keys="Mod-m"
      split
      disabled={master}
      tip="Add a slide after this one."
      onClick={() => newSlide(store)}
      panel={(close) => (
        <LayoutGallery
          onPick={(id) => {
            close();
            newSlide(store, id);
          }}
        />
      )}
    />
  );
}

export function SlideRows() {
  const store = useSlidesApi();
  const master = useSlides((state) => state.view === 'master');
  return (
    <Rows>
      <RibbonButton
        label="Layout"
        showLabel
        icon={<LayoutTemplate size={16} />}
        disabled={master}
        tip="Change how this slide is laid out."
        panel={(close) => (
          <LayoutGallery
            onPick={(id) => {
              close();
              applyLayout(store, id);
            }}
          />
        )}
      />
      <RibbonButton
        label="Reset"
        showLabel
        icon={<RotateCcw size={16} />}
        disabled={master}
        tip="Put placeholders back where the layout has them."
        onClick={() => resetSlides(store)}
      />
      <RibbonButton
        label="Delete"
        showLabel
        icon={<Trash2 size={16} />}
        disabled={master}
        tip="Delete the slides selected in the panel."
        onClick={() => deleteSlides(store)}
      />
    </Rows>
  );
}
