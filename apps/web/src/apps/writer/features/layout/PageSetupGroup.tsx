import { FileText, RectangleHorizontal, RectangleVertical, Ruler } from 'lucide-react';
import { useState, type MouseEvent, type ReactNode } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';

import { pageOf } from '../../shared/editor/pageSetup';
import { openDialog, useWriter } from '../../shared/editor/store';
import { MARGIN_PRESETS, PAPER_SIZES, paperOf, type MarginPreset } from '../../shared/model/page';
import { defaultUnit, formatLength } from '../../shared/model/units';

import { HyphenationButton } from './HyphenationButton';
import styles from './Layout.module.css';
import {
  marginPresetOf,
  PAGE_SETUP_DIALOG,
  setMarginPreset,
  setOrientation,
  setPaperSize,
} from './pageSetup';

const keep = (event: MouseEvent) => event.preventDefault();

/** A little Letter page with the preset's margins dashed on it. */
function MarginSample({ preset }: { preset: MarginPreset }) {
  const { top, bottom, left, right } = preset.margins;
  const across = (pt: number) => `${(pt / 612) * 100}%`;
  const down = (pt: number) => `${(pt / 792) * 100}%`;
  return (
    <span className={styles.sheet}>
      <span
        className={styles.margins}
        style={{ top: down(top), bottom: down(bottom), left: across(left), right: across(right) }}
      />
    </span>
  );
}

/** One choice in a gallery: its picture, its name and what it measures. */
function Choice({
  picture,
  name,
  details,
  pressed,
  onPick,
}: {
  picture: ReactNode;
  name: string;
  details: string[];
  pressed: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.choice}
      aria-label={name}
      aria-pressed={pressed}
      onMouseDown={keep}
      onClick={onPick}
    >
      {picture}
      <span className={styles.choiceText}>
        <strong>{name}</strong>
        <span className={styles.details}>
          {details.map((detail) => (
            <span key={detail}>{detail}</span>
          ))}
        </span>
      </span>
    </button>
  );
}

/** A command at a gallery's foot, as Custom Margins… */
function GalleryCommand({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <>
      <div className={styles.separator} />
      <button type="button" className={styles.command} onMouseDown={keep} onClick={onClick}>
        {children}
      </button>
    </>
  );
}

/**
 * Layout ▸ Page Setup: the margins, which way the pages turn and their
 * paper, and how words break at line ends. `breaks` is the Breaks
 * button, another feature's.
 */
export function PageSetupGroup({ breaks }: { breaks?: ReactNode }) {
  const run = useWriter((state) => state.runBody);
  const page = useWriter((state) => pageOf(state.editor));
  const [unit] = useState(() => defaultUnit());
  const length = (pt: number) => formatLength(pt, unit);
  const margins = marginPresetOf(page);
  const paper = paperOf(page);
  const landscape = page.orientation === 'landscape';
  const custom = (tab: 'margins' | 'paper') => run(openDialog(PAGE_SETUP_DIALOG, tab), false);

  return (
    <RibbonGroup
      label="Page Setup"
      launcher={{ label: 'Page Setup', onClick: () => custom('margins') }}
    >
      <RibbonButton
        label="Margins"
        size="large"
        icon={<Ruler size={26} />}
        tip="Set the margin sizes for the entire document."
        panel={(close) => (
          <div className={styles.gallery}>
            {MARGIN_PRESETS.map((preset) => {
              const { top, bottom, left, right } = preset.margins;
              return (
                <Choice
                  key={preset.id}
                  picture={<MarginSample preset={preset} />}
                  name={preset.name}
                  pressed={preset === margins}
                  details={[
                    `Top: ${length(top)}`,
                    `Bottom: ${length(bottom)}`,
                    `${preset.mirrored ? 'Inside' : 'Left'}: ${length(left)}`,
                    `${preset.mirrored ? 'Outside' : 'Right'}: ${length(right)}`,
                  ]}
                  onPick={() => {
                    close();
                    run(setMarginPreset(preset));
                  }}
                />
              );
            })}
            <GalleryCommand
              onClick={() => {
                close();
                custom('margins');
              }}
            >
              Custom Margins…
            </GalleryCommand>
          </div>
        )}
      />
      <RibbonButton
        label="Orientation"
        size="large"
        icon={landscape ? <RectangleHorizontal size={26} /> : <RectangleVertical size={26} />}
        tip="Give your pages a portrait or landscape layout."
        menu={() => [
          {
            label: 'Portrait',
            icon: <RectangleVertical size={14} />,
            checked: !landscape,
            onSelect: () => run(setOrientation('portrait')),
          },
          {
            label: 'Landscape',
            icon: <RectangleHorizontal size={14} />,
            checked: landscape,
            onSelect: () => run(setOrientation('landscape')),
          },
        ]}
      />
      <RibbonButton
        label="Size"
        size="large"
        icon={<FileText size={26} />}
        tip="Choose a paper size for your document."
        panel={(close) => (
          <div className={styles.gallery}>
            {PAPER_SIZES.map((size) => (
              <Choice
                key={size.id}
                picture={<FileText size={28} strokeWidth={1.25} className={styles.paper} />}
                name={size.name}
                pressed={size === paper}
                details={[`${length(size.width)} × ${length(size.height)}`]}
                onPick={() => {
                  close();
                  run(setPaperSize(size));
                }}
              />
            ))}
            <GalleryCommand
              onClick={() => {
                close();
                custom('paper');
              }}
            >
              More Paper Sizes…
            </GalleryCommand>
          </div>
        )}
      />
      <Rows>
        {breaks && <Row>{breaks}</Row>}
        <Row>
          <HyphenationButton />
        </Row>
      </Rows>
    </RibbonGroup>
  );
}
