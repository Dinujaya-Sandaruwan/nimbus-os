/** The Transitions tab: how the slides in the panel arrive. */
import {
  ArrowLeftRight,
  Blinds,
  ChevronsRight,
  CircleSlash,
  Eye,
  Layers,
  Layers2,
  ListChecks,
  MoveRight,
  Scissors,
  SlidersHorizontal,
  SquareSplitHorizontal,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonCheck, RibbonSpin } from '@/components/office/RibbonFields';
import { RibbonGroup, Rows } from '@/components/office/RibbonGroup';

import type { Slide, Transition, TransitionType } from '../../shared/model/types';
import { setSlides } from '../../shared/store/ops';
import { useSlides, useSlidesApi } from '../../shared/store/store';
import { FROM_SIDE } from '../../shared/ui/directions';
import { GalleryTile, RibbonStrip } from '../../shared/ui/Gallery';

const KINDS: { type: TransitionType; label: string; icon: LucideIcon; turns?: boolean }[] = [
  { type: 'none', label: 'None', icon: CircleSlash },
  { type: 'cut', label: 'Cut', icon: Scissors },
  { type: 'fade', label: 'Fade', icon: Blinds },
  { type: 'push', label: 'Push', icon: MoveRight, turns: true },
  { type: 'wipe', label: 'Wipe', icon: ChevronsRight, turns: true },
  { type: 'split', label: 'Split', icon: SquareSplitHorizontal },
  { type: 'cover', label: 'Cover', icon: Layers, turns: true },
  { type: 'uncover', label: 'Uncover', icon: Layers2, turns: true },
  { type: 'zoom', label: 'Zoom', icon: ZoomIn },
];

const number = (text: string) => {
  const value = Number.parseFloat(text);
  return Number.isFinite(value) ? value : null;
};

const seconds = (value: number) => `${value.toFixed(2)} s`;

/** A slide with its transition changed; a slide timed but with no effect keeps a `none`. */
function withTransition(slide: Slide, change: (now: Transition) => Transition): Slide {
  return { ...slide, transition: change(slide.transition ?? { type: 'none', duration: 0.7 }) };
}

export function TransitionsTab() {
  const store = useSlidesApi();
  const slide = useSlides((state) => state.deck.slides.find((each) => each.id === state.currentId));
  const transition = slide?.transition;
  const type = transition?.type ?? 'none';
  const kind = KINDS.find((each) => each.type === type);
  const set = (change: (now: Transition) => Transition, label = 'Transition') =>
    setSlides(store, (each) => withTransition(each, change), label);
  const preview = () => {
    const state = store.getState();
    const from = state.deck.slides.findIndex((each) => each.id === state.currentId);
    if (from >= 0) state.set({ show: { from, presenter: false, preview: true } });
  };
  return (
    <>
      <RibbonGroup label="Preview">
        <RibbonButton
          label="Preview"
          size="large"
          icon={<Eye size={24} />}
          tip="Play this slide's transition and animations."
          onClick={preview}
        />
      </RibbonGroup>
      <RibbonGroup label="Transition to This Slide">
        <RibbonStrip label="Transitions">
          {KINDS.map(({ type: each, label, icon: Icon, turns }) => (
            <GalleryTile
              key={each}
              label={label}
              caption
              selected={type === each}
              onClick={() =>
                set((now) => {
                  const { dir: _dir, ...rest } = now;
                  return {
                    ...rest,
                    type: each,
                    duration: now.type === 'none' ? (each === 'cut' ? 0 : 0.7) : now.duration,
                    ...(turns ? { dir: now.dir ?? 'l' } : {}),
                  };
                })
              }
            >
              <Icon size={20} />
            </GalleryTile>
          ))}
        </RibbonStrip>
        <RibbonButton
          label="Effect Options"
          size="large"
          icon={<SlidersHorizontal size={24} />}
          disabled={!kind?.turns}
          tip="Choose which side the slide comes from."
          menu={() =>
            FROM_SIDE.map(({ dir, label }) => ({
              label,
              checked: (transition?.dir ?? 'l') === dir,
              onSelect: () => set((now) => ({ ...now, dir })),
            }))
          }
        />
      </RibbonGroup>
      <RibbonGroup label="Timing">
        <Rows>
          <RibbonSpin
            label="Duration"
            icon={<ArrowLeftRight size={14} />}
            value={transition?.duration ?? 0.7}
            format={seconds}
            parse={number}
            step={0.25}
            min={0.05}
            max={60}
            onChange={(duration) => set((now) => ({ ...now, duration }))}
          />
          <RibbonButton
            label="Apply To All"
            showLabel
            icon={<ListChecks size={16} />}
            tip="Give every slide this transition and timing."
            onClick={() => {
              const chosen = transition;
              setSlides(
                store,
                (each) => {
                  if (chosen) return { ...each, transition: chosen };
                  const { transition: _gone, ...rest } = each;
                  return rest;
                },
                'Apply To All',
                true,
              );
            }}
          />
        </Rows>
        <Rows>
          <RibbonCheck
            label="On Mouse Click"
            checked={transition?.advanceClick !== false}
            onChange={(advanceClick) => set((now) => ({ ...now, advanceClick }))}
          />
          <RibbonCheck
            label="After"
            checked={transition?.advanceAfter !== undefined}
            onChange={(on) =>
              set((now) => {
                const { advanceAfter: _gone, ...rest } = now;
                return on ? { ...rest, advanceAfter: 5 } : rest;
              })
            }
          />
          <RibbonSpin
            label="Advance after"
            value={transition?.advanceAfter ?? 5}
            format={seconds}
            parse={number}
            step={1}
            min={0}
            max={3600}
            onChange={(advanceAfter) => set((now) => ({ ...now, advanceAfter }))}
          />
        </Rows>
      </RibbonGroup>
    </>
  );
}
