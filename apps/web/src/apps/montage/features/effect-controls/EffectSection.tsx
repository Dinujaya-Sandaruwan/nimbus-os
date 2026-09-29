/**
 * One effect in Effect Controls: a header with its fx switch, name, mask
 * buttons and Reset, then its settings and masks. Right-click the header
 * to reset, remove or reorder it, or save it (or all the clip's effects)
 * as a preset.
 */
import { ChevronRight, Circle, PenTool, RotateCcw, Square, Trash2 } from 'lucide-react';

import { openContextMenu } from '@/shell/menu/context-menu';

import { effectDef, paramDefault, valuesAt } from '../../shared/effects/registry';
import type { DefaultContext, EffectDef, ParamDef } from '../../shared/effects/types';
import { paramAt } from '../../shared/render/params';
import type { Clip, Effect, Mask, Sequence } from '../../shared/model/types';
import { useMontage, useMontageStore } from '../../shared/store/store';
import * as act from './actions';
import styles from './EffectControls.module.css';
import { ParamRow } from './ParamRow';

const MASK_PARAMS: (ParamDef & { key: act.MaskKey })[] = [
  { key: 'path', name: 'Mask Path', kind: 'point', default: [], animatable: true },
  {
    key: 'feather',
    name: 'Mask Feather',
    kind: 'number',
    default: 10,
    min: 0,
    max: 100,
    hardMin: 0,
    step: 0.1,
    unit: 'px',
  },
  {
    key: 'opacity',
    name: 'Mask Opacity',
    kind: 'number',
    default: 100,
    min: 0,
    max: 100,
    hardMin: 0,
    hardMax: 100,
    step: 0.1,
    unit: '%',
  },
  {
    key: 'expansion',
    name: 'Mask Expansion',
    kind: 'number',
    default: 0,
    min: -100,
    max: 100,
    step: 0.1,
    unit: 'px',
  },
];

export interface SectionProps {
  effect: Effect;
  clip: Clip;
  sequence: Sequence;
  context: DefaultContext;
  time: number;
  /** Where it sits among the clip's applied effects, for Move Up and Down. */
  index: number;
  count: number;
  open: boolean;
  onToggleOpen: () => void;
  selected: boolean;
  onSelect: () => void;
}

function MaskRows({ mask, props }: { mask: Mask; props: SectionProps & { def: EffectDef } }) {
  const store = useMontageStore();
  const { effect, clip, sequence, time } = props;
  const base = { clipId: clip.id, effectId: effect.id, maskId: mask.id };
  const picked = useMontage((s) => s.selectedMask?.maskId === mask.id);
  return (
    <>
      <div
        className={styles.row}
        data-mask
        aria-selected={picked}
        title="Select to reshape the mask in the Program monitor"
        onClick={() => {
          act.selectMask(store, clip.id, effect.id, picked ? null : mask.id);
        }}
      >
        <div className={styles.setting} style={{ paddingLeft: 8 + 14 }}>
          <span className={styles.stopwatchSpace} />
          <span className={styles.name}>{mask.name}</span>
          <label
            className={styles.inverted}
            onClick={(event) => {
              event.stopPropagation();
            }}
          >
            <input
              type="checkbox"
              checked={mask.inverted}
              onChange={(event) => {
                act.setInverted(store, clip.id, effect.id, mask.id, event.target.checked);
              }}
            />
            Inverted
          </label>
          <button
            type="button"
            className={styles.iconButton}
            aria-label={`Delete ${mask.name}`}
            title="Delete Mask"
            onClick={(event) => {
              event.stopPropagation();
              act.removeMask(store, clip.id, effect.id, mask.id);
            }}
          >
            <Trash2 size={12} />
          </button>
        </div>
        <div className={styles.lane} />
      </div>
      {MASK_PARAMS.map((def) => (
        <ParamRow
          key={def.key}
          def={def}
          param={mask[def.key]}
          value={paramAt(mask[def.key], time)}
          fallback={mask[def.key].value}
          target={{ ...base, key: def.key }}
          time={time}
          clip={clip}
          sequence={sequence}
          depth={2}
          noField={def.key === 'path'}
        />
      ))}
    </>
  );
}

export function EffectSection(props: SectionProps) {
  const store = useMontageStore();
  const { effect, clip, sequence, context, time, index, count, open, selected } = props;
  const drawing = useMontage(
    (s) => s.drawingMask?.clipId === clip.id && s.drawingMask.effectId === effect.id,
  );
  const def = effectDef(effect.type);
  if (!def) return null;
  const values = valuesAt(effect, time, context);
  const uniform = values.uniformScale !== false;
  // Masks limit where a picture shows, so Motion and Time Remapping have none.
  const masks =
    def.category === 'video' && effect.type !== 'motion' && effect.type !== 'time-remap';
  const applied = !effect.intrinsic;

  const savePreset = (effectIds: Effect['id'][]) => {
    store.getState().set({ dialog: { kind: 'save-preset', clipId: clip.id, effectIds } });
  };

  const menu = (event: React.MouseEvent) => {
    event.preventDefault();
    props.onSelect();
    openContextMenu(event, [
      {
        label: 'Reset',
        onSelect: () => {
          act.resetEffect(store, clip.id, effect.id);
        },
      },
      {
        label: 'Clear',
        disabled: !applied,
        onSelect: () => {
          act.removeEffect(store, clip.id, effect.id);
        },
      },
      { type: 'separator' },
      {
        label: 'Move Up',
        disabled: !applied || index === 0,
        onSelect: () => {
          act.moveEffect(store, clip.id, effect.id, index - 1);
        },
      },
      {
        label: 'Move Down',
        disabled: !applied || index >= count - 1,
        onSelect: () => {
          act.moveEffect(store, clip.id, effect.id, index + 1);
        },
      },
      { type: 'separator' },
      {
        label: 'Save Preset…',
        onSelect: () => {
          savePreset([effect.id]);
        },
      },
      {
        label: 'Save All as Preset…',
        onSelect: () => {
          savePreset(clip.effects.map((e) => e.id));
        },
      },
    ]);
  };

  const maskButton = (shape: Mask['shape'], label: string, icon: React.ReactNode) => (
    <button
      type="button"
      className={styles.iconButton}
      aria-label={label}
      title={label}
      aria-pressed={shape === 'path' ? drawing : undefined}
      onClick={(event) => {
        event.stopPropagation();
        // A free-drawn mask is drawn point by point in the Program monitor.
        if (shape === 'path') act.drawMask(store, clip.id, effect.id);
        else act.addMask(store, clip.id, effect.id, shape);
      }}
    >
      {icon}
    </button>
  );

  return (
    <div role="group" aria-label={def.name}>
      <div
        className={styles.row}
        data-header
        aria-selected={selected}
        onClick={props.onSelect}
        onContextMenu={menu}
      >
        <div className={styles.setting}>
          <button
            type="button"
            className={styles.disclosure}
            aria-label={open ? `Collapse ${def.name}` : `Expand ${def.name}`}
            aria-expanded={open}
            onClick={(event) => {
              event.stopPropagation();
              props.onToggleOpen();
            }}
          >
            <ChevronRight size={12} />
          </button>
          <button
            type="button"
            className={styles.fx}
            aria-label={effect.enabled ? `Turn off ${def.name}` : `Turn on ${def.name}`}
            title="Toggle the effect on or off"
            aria-pressed={effect.enabled}
            onClick={(event) => {
              event.stopPropagation();
              act.setEnabled(store, clip.id, effect.id, !effect.enabled);
            }}
          >
            fx
          </button>
          <span className={styles.effectName}>{def.name}</span>
          {masks && (
            <span className={styles.maskButtons}>
              {maskButton('ellipse', 'Create Ellipse Mask', <Circle size={12} />)}
              {maskButton('rectangle', 'Create 4-point Polygon Mask', <Square size={12} />)}
              {maskButton('path', 'Create Free Draw Bezier', <PenTool size={12} />)}
            </span>
          )}
          <button
            type="button"
            className={styles.iconButton}
            aria-label={`Reset ${def.name}`}
            title="Reset Parameters"
            onClick={(event) => {
              event.stopPropagation();
              act.resetEffect(store, clip.id, effect.id);
            }}
          >
            <RotateCcw size={12} />
          </button>
        </div>
        <div className={styles.lane} />
      </div>
      {open &&
        effect.masks.map((mask) => (
          <MaskRows key={mask.id} mask={mask} props={{ ...props, def }} />
        ))}
      {open &&
        def.params
          .filter((p) => !p.hidden)
          .map((p) => {
            const fallback = paramDefault(p, context);
            const scaleName =
              effect.type === 'motion' && p.key === 'scale' && !uniform
                ? 'Scale Height'
                : undefined;
            return (
              <ParamRow
                key={p.key}
                def={p}
                name={scaleName}
                param={effect.params[p.key]}
                value={values[p.key] ?? fallback}
                fallback={fallback}
                target={{ clipId: clip.id, effectId: effect.id, key: p.key }}
                time={time}
                clip={clip}
                sequence={sequence}
                depth={1}
                disabled={effect.type === 'motion' && p.key === 'scaleWidth' && uniform}
              />
            );
          })}
    </div>
  );
}
