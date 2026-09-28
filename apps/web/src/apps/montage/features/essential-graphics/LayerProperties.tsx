/**
 * Essential Graphics' settings for the picked layer, grouped as Premiere
 * groups them: Text or Shape, Align and Transform, Appearance, and Roll
 * and Crawl. Each change is set at the playhead, keyframing it if it's
 * animated, and a drag is one History step.
 */
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
} from 'lucide-react';
import { useRef, type ReactNode } from 'react';

import {
  alignLayer,
  dragLayer,
  EDIT_TEXT,
  setLayer,
  typeText,
} from '../../shared/commands/graphics';
import { effectDef } from '../../shared/effects/registry';
import { str, type ParamDef } from '../../shared/effects/types';
import type { Alignment, GraphicLayer, LayerRef } from '../../shared/graphics/scene';
import type { Id } from '../../shared/model/types';
import { useMontageStore } from '../../shared/store/store';
import { ValueControl } from '../../shared/ui/ValueControl';
import styles from './EssentialGraphics.module.css';

const ALIGNMENTS: readonly { how: Alignment; label: string; icon: ReactNode }[] = [
  { how: 'left', label: 'Align Left', icon: <AlignStartVertical size={13} /> },
  { how: 'center', label: 'Align Center Horizontally', icon: <AlignCenterVertical size={13} /> },
  { how: 'right', label: 'Align Right', icon: <AlignEndVertical size={13} /> },
  { how: 'top', label: 'Align Top', icon: <AlignStartHorizontal size={13} /> },
  { how: 'middle', label: 'Align Center Vertically', icon: <AlignCenterHorizontal size={13} /> },
  { how: 'bottom', label: 'Align Bottom', icon: <AlignEndHorizontal size={13} /> },
];

/** Switches that show more settings while they're on. */
const APPEARANCE: readonly { key: string; more: readonly string[]; textOnly?: boolean }[] = [
  { key: 'fill', more: ['fillColor'] },
  { key: 'stroke', more: ['strokeColor', 'strokeWidth'] },
  {
    key: 'background',
    more: ['backgroundColor', 'backgroundOpacity', 'backgroundPadding'],
    textOnly: true,
  },
  {
    key: 'shadow',
    more: ['shadowColor', 'shadowOpacity', 'shadowAngle', 'shadowDistance', 'shadowBlur'],
  },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section} aria-label={title}>
      <h3 className={styles.heading}>{title}</h3>
      {children}
    </section>
  );
}

/** The Source Text box, whose typing is one Edit Text step while it has focus. */
function SourceText({
  layerRef,
  text,
  locked,
}: {
  layerRef: LayerRef;
  text: string;
  locked: boolean;
}) {
  const store = useMontageStore();
  const started = useRef(false);
  return (
    <textarea
      className={styles.sourceText}
      aria-label="Source Text"
      rows={Math.min(6, Math.max(2, text.split('\n').length))}
      value={text}
      disabled={locked}
      onFocus={() => {
        started.current = false;
      }}
      onChange={(event) => {
        typeText(store, layerRef, event.currentTarget.value, {
          label: EDIT_TEXT,
          amend: started.current,
          rename: false,
        });
        started.current = true;
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
      }}
    />
  );
}

interface Props {
  clipId: Id;
  layer: GraphicLayer;
  locked: boolean;
}

export function LayerProperties({ clipId, layer, locked }: Props) {
  const store = useMontageStore();
  const ref = { clipId, effectId: layer.effect.id };
  const defs = new Map<string, ParamDef>(effectDef(layer.type)?.params.map((p) => [p.key, p]));
  const text = layer.type === 'graphic-text';

  const row = (key: string, sub = false) => {
    const def = defs.get(key);
    const value = layer.values[key];
    if (!def || value === undefined) return null;
    return (
      <div key={key} className={styles.row} data-sub={sub || undefined}>
        <span className={styles.name}>{def.name}</span>
        <span className={styles.value}>
          <ValueControl
            def={def}
            value={value}
            disabled={locked}
            onScrub={() => dragLayer(store, ref, key, def.name)}
            onSet={(next) => {
              setLayer(store, ref, key, def.name, next);
            }}
          />
        </span>
      </div>
    );
  };

  return (
    <div className={styles.properties}>
      {text ? (
        <Section title="Text">
          <SourceText layerRef={ref} text={str(layer.values, 'text')} locked={locked} />
          {['font', 'weight', 'italic', 'size', 'align', 'tracking', 'leading'].map((k) => row(k))}
        </Section>
      ) : (
        <Section title="Shape">{['shape', 'width', 'height', 'radius'].map((k) => row(k))}</Section>
      )}
      <Section title="Align and Transform">
        <div className={styles.align}>
          {ALIGNMENTS.map(({ how, label, icon }) => (
            <button
              key={how}
              type="button"
              title={label}
              aria-label={label}
              disabled={locked}
              onClick={() => {
                alignLayer(store, ref, how);
              }}
            >
              {icon}
            </button>
          ))}
        </div>
        {['position', 'scale', 'rotation', 'opacity'].map((k) => row(k))}
      </Section>
      <Section title="Appearance">
        {APPEARANCE.filter((a) => text || !a.textOnly).map((a) => [
          row(a.key),
          ...(layer.values[a.key] === true ? a.more.map((k) => row(k, true)) : []),
        ])}
      </Section>
      <Section title="Roll and Crawl">{row('travel')}</Section>
    </div>
  );
}
