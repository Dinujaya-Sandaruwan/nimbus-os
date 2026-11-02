/** The Slide Master tab, shown while in Slide Master view. */
import { FilePlus2, LetterText, PaintRoller, Pencil, Trash2, X } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup } from '@/components/office/RibbonGroup';

import { isLayout, isMaster, masterOf } from '../../shared/model/resolve';
import { currentSurface, useSlides, useSlidesApi } from '../../shared/store/store';

import { addLayout, canDeleteLayout, deleteLayout, newTextPlaceholder } from './masterOps';

export function MasterTab() {
  const store = useSlidesApi();
  const deck = useSlides((state) => state.deck);
  const surface = useSlides(currentSurface);
  const pane = useSlides((state) => state.pane);
  const layout = isLayout(surface) ? surface : null;
  return (
    <>
      <RibbonGroup label="Edit Master">
        <RibbonButton
          label="Insert Layout"
          size="large"
          icon={<FilePlus2 size={24} />}
          onClick={() => {
            const masterId = masterOf(deck, surface).id;
            let created = '';
            store.getState().commit((now) => {
              const { deck: next, id } = addLayout(now, masterId);
              created = id;
              return next;
            }, 'Insert Layout');
            store.getState().setMasterSurface(created);
          }}
        />
        <RibbonButton
          label="Rename"
          size="large"
          icon={<Pencil size={24} />}
          disabled={isMaster(surface)}
          onClick={() => store.getState().set({ dialog: 'renameLayout' })}
        />
        <RibbonButton
          label="Delete"
          size="large"
          icon={<Trash2 size={24} />}
          disabled={!layout || !canDeleteLayout(deck, layout.id)}
          tip="Delete this layout. A layout slides are using can't be deleted."
          onClick={() => {
            if (!layout) return;
            store.getState().commit((now) => deleteLayout(now, layout.id), 'Delete Layout');
            store.getState().setMasterSurface(masterOf(deck, layout).id);
          }}
        />
      </RibbonGroup>
      <RibbonGroup label="Master Layout">
        <RibbonButton
          label="Text Placeholder"
          size="large"
          icon={<LetterText size={24} />}
          disabled={!layout}
          tip="Add a place for text to this layout."
          onClick={() => {
            if (!layout) return;
            const element = newTextPlaceholder(layout, deck.size);
            store.getState().commit(
              (now) => ({
                ...now,
                layouts: now.layouts.map((each) =>
                  each.id === layout.id ? { ...each, elements: [...each.elements, element] } : each,
                ),
              }),
              'Insert Placeholder',
            );
            store.getState().select([element.id]);
          }}
        />
      </RibbonGroup>
      <RibbonGroup label="Background">
        <RibbonButton
          label="Format Background"
          size="large"
          icon={<PaintRoller size={24} />}
          pressed={pane === 'background'}
          onClick={() =>
            store.getState().set({ pane: pane === 'background' ? null : 'background' })
          }
        />
      </RibbonGroup>
      <RibbonGroup label="Close">
        <RibbonButton
          label="Close Master View"
          size="large"
          icon={<X size={24} />}
          onClick={() => store.getState().setView('normal')}
        />
      </RibbonGroup>
    </>
  );
}
