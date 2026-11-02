/** The Animations tab: how the selected things come in during the show. */
import {
  ArrowDown,
  ArrowUp,
  CircleSlash,
  Eye,
  Hourglass,
  ListOrdered,
  MousePointerClick,
  MoveDownLeft,
  MoveUp,
  Rainbow,
  SlidersHorizontal,
  Sparkle,
  SquareSplitHorizontal,
  Sunset,
  Timer,
  WandSparkles,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonSpin } from '@/components/office/RibbonFields';
import { RibbonGroup, Rows } from '@/components/office/RibbonGroup';

import type { Animation, AnimationEffect, Direction, Slide } from '../../shared/model/types';
import { useSlides, useSlidesApi } from '../../shared/store/store';
import { FROM_SIDE } from '../../shared/ui/directions';
import { GalleryTile, RibbonStrip } from '../../shared/ui/Gallery';

import { moveAnimation, patchAnimations, setEffect } from './animationOps';

const EFFECTS: { effect: AnimationEffect; label: string; icon: LucideIcon; turns?: boolean }[] = [
  { effect: 'appear', label: 'Appear', icon: Sparkle },
  { effect: 'fade', label: 'Fade', icon: Sunset },
  { effect: 'flyIn', label: 'Fly In', icon: MoveDownLeft, turns: true },
  { effect: 'floatIn', label: 'Float In', icon: MoveUp },
  { effect: 'wipe', label: 'Wipe', icon: Rainbow, turns: true },
  { effect: 'zoom', label: 'Zoom', icon: ZoomIn },
  { effect: 'bounce', label: 'Bounce', icon: WandSparkles },
  { effect: 'split', label: 'Split', icon: SquareSplitHorizontal },
];

export const TRIGGERS: { trigger: Animation['trigger']; label: string }[] = [
  { trigger: 'click', label: 'On Click' },
  { trigger: 'with', label: 'With Previous' },
  { trigger: 'after', label: 'After Previous' },
];

const number = (text: string) => {
  const value = Number.parseFloat(text);
  return Number.isFinite(value) ? value : null;
};

const seconds = (value: number) => `${value.toFixed(2)} s`;

export function AnimationsTab() {
  const store = useSlidesApi();
  const slide = useSlides((state) => state.deck.slides.find((each) => each.id === state.currentId));
  const selection = useSlides((state) => state.selection);
  const pane = useSlides((state) => state.pane);
  const chosen = (slide?.animations ?? []).filter((each) => selection.includes(each.target));
  const first = chosen[0];
  const ids = chosen.map((each) => each.id);
  const list = slide?.animations ?? [];
  const effect = EFFECTS.find((each) => each.effect === first?.effect);
  const onlyChange = (change: (slide: Slide) => Slide, label: string, coalesce?: string) => {
    const id = slide?.id;
    store.getState().commit(
      (deck) => ({
        ...deck,
        slides: deck.slides.map((each) => (each.id === id ? change(each) : each)),
      }),
      label,
      coalesce,
    );
  };
  const nothing = selection.length === 0;
  const at = first ? list.indexOf(first) : -1;
  return (
    <>
      <RibbonGroup label="Preview">
        <RibbonButton
          label="Preview"
          size="large"
          icon={<Eye size={24} />}
          tip="Play this slide's transition and animations."
          onClick={() => {
            const state = store.getState();
            const from = state.deck.slides.findIndex((each) => each.id === state.currentId);
            if (from >= 0) state.set({ show: { from, presenter: false, preview: true } });
          }}
        />
      </RibbonGroup>
      <RibbonGroup label="Animation">
        <RibbonStrip label="Entrance animations">
          <GalleryTile
            label="None"
            caption
            selected={!nothing && !first}
            disabled={nothing}
            onClick={() => onlyChange((each) => setEffect(each, selection, null), 'No Animation')}
          >
            <CircleSlash size={20} />
          </GalleryTile>
          {EFFECTS.map(({ effect: each, label, icon: Icon }) => (
            <GalleryTile
              key={each}
              label={label}
              caption
              selected={first?.effect === each}
              disabled={nothing}
              onClick={() => onlyChange((slide2) => setEffect(slide2, selection, each), label)}
            >
              <Icon size={20} />
            </GalleryTile>
          ))}
        </RibbonStrip>
        <RibbonButton
          label="Effect Options"
          size="large"
          icon={<SlidersHorizontal size={24} />}
          disabled={!effect?.turns}
          tip="Choose which side it comes from."
          menu={() =>
            FROM_SIDE.map(({ dir, label }: { dir: Direction; label: string }) => ({
              label,
              checked: first?.dir === dir,
              onSelect: () =>
                onlyChange((each) => patchAnimations(each, ids, { dir }), 'Effect Options'),
            }))
          }
        />
      </RibbonGroup>
      <RibbonGroup label="Advanced Animation">
        <RibbonButton
          label="Animation Pane"
          size="large"
          icon={<ListOrdered size={24} />}
          pressed={pane === 'animations'}
          tip="See and reorder everything that's animated on this slide."
          onClick={() =>
            store.getState().set({ pane: pane === 'animations' ? null : 'animations' })
          }
        />
      </RibbonGroup>
      <RibbonGroup label="Timing">
        <Rows>
          <RibbonButton
            label={`Start: ${TRIGGERS.find((each) => each.trigger === first?.trigger)?.label ?? 'On Click'}`}
            showLabel
            icon={<MousePointerClick size={16} />}
            disabled={!first}
            menu={() =>
              TRIGGERS.map(({ trigger, label }) => ({
                label,
                checked: first?.trigger === trigger,
                onSelect: () =>
                  onlyChange((each) => patchAnimations(each, ids, { trigger }), 'Animation Start'),
              }))
            }
          />
          <RibbonSpin
            label="Duration"
            icon={<Timer size={14} />}
            value={first?.duration ?? 0.5}
            format={seconds}
            parse={number}
            step={0.25}
            min={0}
            max={60}
            disabled={!first}
            onChange={(duration) =>
              first &&
              onlyChange(
                (each) => patchAnimations(each, ids, { duration }),
                'Animation Duration',
                'anim-duration',
              )
            }
          />
          <RibbonSpin
            label="Delay"
            icon={<Hourglass size={14} />}
            value={first?.delay ?? 0}
            format={seconds}
            parse={number}
            step={0.25}
            min={0}
            max={60}
            disabled={!first}
            onChange={(delay) =>
              first &&
              onlyChange(
                (each) => patchAnimations(each, ids, { delay }),
                'Animation Delay',
                'anim-delay',
              )
            }
          />
        </Rows>
        <Rows>
          <RibbonButton
            label="Move Earlier"
            showLabel
            icon={<ArrowUp size={16} />}
            disabled={!first || at <= 0}
            onClick={() =>
              first && onlyChange((each) => moveAnimation(each, first.id, -1), 'Move Earlier')
            }
          />
          <RibbonButton
            label="Move Later"
            showLabel
            icon={<ArrowDown size={16} />}
            disabled={!first || at < 0 || at >= list.length - 1}
            onClick={() =>
              first && onlyChange((each) => moveAnimation(each, first.id, 1), 'Move Later')
            }
          />
        </Rows>
      </RibbonGroup>
    </>
  );
}
