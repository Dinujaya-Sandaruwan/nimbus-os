/**
 * The Lumetri Color panel, as in Premiere: the selected video clip's grade
 * in sections (Basic Correction, Creative, Curves, Color Wheels, HSL
 * Secondary and Vignette), each opened with its heading. Settings change
 * at the playhead, keyframing it there when that setting is animated in
 * Effect Controls. Double-click a slider or wheel to put it back.
 */
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useRef, useState } from 'react';

import { clipTime, shownClips } from '../../shared/commands/effects';
import { effectContext } from '../../shared/edit/effects';
import { paramDefault, valuesAt } from '../../shared/effects/registry';
import type { ParamDef, Values } from '../../shared/effects/types';
import { LUMETRI_SECTIONS } from '../../shared/effects/video/lumetri';
import { getSequence } from '../../shared/model/lookup';
import type { Clip, ParamValue, Sequence } from '../../shared/model/types';
import { sequenceView, useMontage, useMontageStore } from '../../shared/store/store';
import * as act from './actions';
import { ColorWheel } from './ColorWheel';
import { CurvesSection } from './CurvesSection';
import { lumetriOf } from './grade';
import { LookField } from './LookField';
import styles from './LumetriColor.module.css';

type Section = (typeof LUMETRI_SECTIONS)[number];

interface FieldProps {
  def: ParamDef;
  value: ParamValue;
  onDrag: () => (value: ParamValue) => void;
  onSet: (value: ParamValue) => void;
}

const isWheel = (def: ParamDef) =>
  def.kind === 'color' && Array.isArray(def.default) && def.default.every((v) => v === 1);

const fallbackOf = (def: ParamDef): ParamValue =>
  typeof def.default === 'function' ? 0 : def.default;

function SliderField({ def, value, onDrag, onSet }: FieldProps) {
  const drag = useRef<((value: ParamValue) => void) | null>(null);
  const angle = def.kind === 'angle';
  const min = def.min ?? (angle ? -180 : -100);
  const max = def.max ?? (angle ? 180 : 100);
  const step = def.step ?? 1;
  const places = step < 1 ? 1 : 0;
  const number = typeof value === 'number' ? value : 0;
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  return (
    <div className={styles.slider}>
      <span className={styles.name}>{def.name}</span>
      <input
        type="range"
        aria-label={def.name}
        min={min}
        max={max}
        step={step}
        value={number}
        onPointerDown={() => {
          drag.current = onDrag();
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onChange={(event) => {
          const v = event.target.valueAsNumber;
          if (drag.current) drag.current(v);
          else onSet(v);
        }}
        onDoubleClick={() => {
          onSet(fallbackOf(def));
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
        }}
      />
      <input
        key={number.toFixed(places)}
        className={styles.number}
        aria-label={`${def.name} value`}
        defaultValue={number.toFixed(places) + (angle ? '°' : '')}
        onFocus={(event) => {
          event.currentTarget.select();
        }}
        onBlur={(event) => {
          const typed = parseFloat(event.currentTarget.value);
          if (
            Number.isFinite(typed) &&
            Number(typed.toFixed(places)) !== Number(number.toFixed(places))
          )
            onSet(clamp(typed));
          else event.currentTarget.value = number.toFixed(places) + (angle ? '°' : '');
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape') {
            event.currentTarget.value = number.toFixed(places);
            event.currentTarget.blur();
          }
        }}
      />
    </div>
  );
}

const toHex = (rgb: readonly number[]) =>
  `#${[0, 1, 2]
    .map((i) =>
      Math.round(Math.min(1, Math.max(0, rgb[i] ?? 0)) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

const fromHex = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

function Field(props: FieldProps) {
  const { def, value, onDrag, onSet } = props;
  const colorDrag = useRef<((value: ParamValue) => void) | null>(null);
  if (def.kind === 'boolean') {
    return (
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={value === true}
          onChange={(event) => {
            onSet(event.target.checked);
          }}
        />
        {def.name}
      </label>
    );
  }
  if (def.kind === 'color') {
    const rgb = Array.isArray(value) ? value : [1, 1, 1];
    if (isWheel(def)) {
      return <ColorWheel label={def.name} value={rgb} size={72} onDrag={onDrag} onSet={onSet} />;
    }
    return (
      <label className={styles.slider}>
        <span className={styles.name}>{def.name}</span>
        <input
          type="color"
          className={styles.swatch}
          aria-label={def.name}
          value={toHex(rgb)}
          onFocus={() => {
            colorDrag.current = null;
          }}
          onChange={(event) => {
            colorDrag.current ??= onDrag();
            colorDrag.current(fromHex(event.target.value));
          }}
          onBlur={() => {
            colorDrag.current = null;
          }}
        />
      </label>
    );
  }
  return <SliderField {...props} />;
}

interface SectionProps {
  section: Section;
  values: Values;
  field: (def: ParamDef) => Omit<FieldProps, 'def' | 'value'>;
}

/** The settings in order, with runs of wheels side by side. */
function SectionFields({ section, values, field }: SectionProps) {
  const groups: ParamDef[][] = [];
  for (const def of section.params.filter((p) => !p.hidden)) {
    const last = groups.at(-1);
    if (last && isWheel(def) && last.every(isWheel)) last.push(def);
    else groups.push([def]);
  }
  return groups.map((group) => {
    const [first] = group;
    if (!first) return null;
    const render = (def: ParamDef) => (
      <Field key={def.key} def={def} value={values[def.key] ?? fallbackOf(def)} {...field(def)} />
    );
    return group.length > 1 || isWheel(first) ? (
      <div key={first.key} className={styles.wheels}>
        {group.map(render)}
      </div>
    ) : (
      render(first)
    );
  });
}

/** Color Wheels: each wheel over the slider that lightens or darkens its range. */
function WheelGrid({ section, values, field }: SectionProps) {
  const wheels = section.params.filter(isWheel);
  return (
    <div className={styles.wheelGrid}>
      {wheels.map((wheel) => {
        const level = section.params[section.params.indexOf(wheel) + 1];
        return (
          <div key={wheel.key} className={styles.wheelCell}>
            <Field def={wheel} value={values[wheel.key] ?? fallbackOf(wheel)} {...field(wheel)} />
            {level && !isWheel(level) && (
              <Field def={level} value={values[level.key] ?? fallbackOf(level)} {...field(level)} />
            )}
          </div>
        );
      })}
    </div>
  );
}

function Grade({ clip, sequence, playhead }: { clip: Clip; sequence: Sequence; playhead: number }) {
  const store = useMontageStore();
  const project = useMontage((s) => s.project);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set(['Basic Correction']));
  const effect = lumetriOf(clip);
  const context = effectContext(project, sequence, clip);
  const time = clipTime(clip, sequence, playhead);
  const values: Values = effect
    ? valuesAt(effect, time, context)
    : Object.fromEntries(
        LUMETRI_SECTIONS.flatMap((s) => s.params).map((p) => [p.key, paramDefault(p, context)]),
      );
  const field = (def: ParamDef) => ({
    onDrag: () => act.dragLumetri(store, clip.id, def, time),
    onSet: (value: ParamValue) => {
      act.setLumetri(store, clip.id, def, value, time);
    },
  });
  const lookField = (section: Section) => {
    const def = section.params.find((p) => p.key === 'look');
    return { onSet: (look: string) => def && act.setLumetri(store, clip.id, def, look, time) };
  };
  const toggle = (title: string) => {
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(title)) next.add(title);
      return next;
    });
  };

  return (
    <>
      <div className={styles.header}>
        <span className={styles.clipName} title={clip.name}>
          {sequence.name} · {clip.name}
        </span>
        <label className={styles.check} title="Turn the grade on or off">
          <input
            type="checkbox"
            aria-label="Lumetri Color on"
            checked={effect?.enabled ?? true}
            disabled={!effect}
            onChange={(event) => {
              if (effect) act.setLumetriEnabled(store, clip.id, effect.id, event.target.checked);
            }}
          />
          fx
        </label>
      </div>
      {LUMETRI_SECTIONS.map((section) => {
        const expanded = open.has(section.title);
        const Chevron = expanded ? ChevronDown : ChevronRight;
        return (
          <section key={section.title} className={styles.section} aria-label={section.title}>
            <div className={styles.sectionHead}>
              <button
                type="button"
                className={styles.toggle}
                aria-expanded={expanded}
                onClick={() => {
                  toggle(section.title);
                }}
              >
                <Chevron size={12} />
                {section.title}
              </button>
              {effect && expanded && (
                <button
                  type="button"
                  className={styles.reset}
                  onClick={() => {
                    act.resetSection(store, clip.id, effect.id, section.title, section.params);
                  }}
                >
                  Reset
                </button>
              )}
            </div>
            {expanded && (
              <div className={styles.fields}>
                {section.title === 'Curves' ? (
                  <CurvesSection params={section.params} values={values} field={field} />
                ) : section.title === 'Color Wheels' ? (
                  <WheelGrid section={section} values={values} field={field} />
                ) : section.title === 'Creative' ? (
                  <>
                    <LookField value={values.look ?? ''} onSet={lookField(section).onSet} />
                    <SectionFields section={section} values={values} field={field} />
                  </>
                ) : (
                  <SectionFields section={section} values={values} field={field} />
                )}
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}

export function LumetriColorPanel() {
  const sequence = useMontage((s) => getSequence(s.project, s.activeSequenceId));
  const selected = useMontage((s) => s.selectedClips);
  const playhead = useMontage((s) => sequenceView(s, s.activeSequenceId).playhead);
  const clip = shownClips({ selectedClips: selected }, sequence)?.video;
  if (!sequence || !clip) {
    return <div className={styles.empty}>Select a video clip in the Timeline to grade it.</div>;
  }
  return (
    <div className={styles.panel}>
      <Grade clip={clip} sequence={sequence} playhead={playhead} />
    </div>
  );
}
