/**
 * How a caption track's captions look: font, size, colour, alignment,
 * background and where they sit on the picture. Every caption on the
 * track shares the style, as with Premiere's track style.
 */
import { DEFAULT_CAPTION_STYLE } from '../../shared/model/create';
import { commitEdit, dragEdit } from '../../shared/commands/sequence';
import { setCaptionStyle } from '../../shared/edit/captions';
import type { ParamDef } from '../../shared/effects/types';
import { FONTS, WEIGHTS } from '../../shared/graphics/draw';
import type {
  CaptionStyle as Style,
  CaptionTrack,
  ParamValue,
  Sequence,
} from '../../shared/model/types';
import { useMontageStore } from '../../shared/store/store';
import { ValueControl } from '../../shared/ui/ValueControl';
import styles from './Captions.module.css';

const STYLE_CAPTIONS = 'Caption Style';

type Setting = ParamDef & { key: keyof Style; sub?: boolean; when?: keyof Style };

const setting = (def: Omit<Setting, 'default'>): Setting => ({
  ...def,
  default: DEFAULT_CAPTION_STYLE[def.key],
});

const SETTINGS: readonly Setting[] = [
  setting({ key: 'font', name: 'Font', kind: 'choice', options: FONTS }),
  setting({ key: 'weight', name: 'Weight', kind: 'choice', options: WEIGHTS }),
  setting({ key: 'italic', name: 'Italic', kind: 'boolean' }),
  setting({
    key: 'size',
    name: 'Size',
    kind: 'number',
    min: 16,
    max: 120,
    hardMin: 4,
    hardMax: 400,
    step: 1,
    unit: 'px',
  }),
  setting({ key: 'color', name: 'Color', kind: 'color' }),
  setting({
    key: 'align',
    name: 'Alignment',
    kind: 'choice',
    options: [
      { value: 'left', label: 'Left' },
      { value: 'center', label: 'Center' },
      { value: 'right', label: 'Right' },
    ],
  }),
  setting({
    key: 'placement',
    name: 'Position',
    kind: 'choice',
    options: [
      { value: 'bottom', label: 'Bottom' },
      { value: 'top', label: 'Top' },
    ],
  }),
  setting({
    key: 'margin',
    name: 'Margin',
    kind: 'number',
    min: 0,
    max: 30,
    hardMin: 0,
    hardMax: 45,
    step: 0.5,
    unit: '%',
  }),
  setting({ key: 'background', name: 'Background', kind: 'boolean' }),
  setting({
    key: 'backgroundColor',
    name: 'Color',
    kind: 'color',
    sub: true,
    when: 'background',
  }),
  setting({
    key: 'backgroundOpacity',
    name: 'Opacity',
    kind: 'number',
    min: 0,
    max: 100,
    hardMin: 0,
    hardMax: 100,
    step: 1,
    unit: '%',
    sub: true,
    when: 'background',
  }),
];

export function CaptionStyle({ track }: { track: CaptionTrack }) {
  const store = useMontageStore();
  const patch = (key: keyof Style, value: ParamValue) => (sequence: Sequence) =>
    setCaptionStyle(sequence, track.id, { [key]: value });

  return (
    <div className={styles.style}>
      {SETTINGS.filter((s) => !s.when || track.style[s.when]).map((def) => (
        <div key={def.key} className={styles.row} data-sub={def.sub || undefined}>
          <span className={styles.name}>{def.name}</span>
          <span className={styles.value}>
            <ValueControl
              def={def}
              value={track.style[def.key]}
              disabled={track.locked}
              onScrub={() => {
                const edit = dragEdit(store, STYLE_CAPTIONS);
                return (value) => {
                  edit(patch(def.key, value));
                };
              }}
              onSet={(value) => {
                commitEdit(store, STYLE_CAPTIONS, patch(def.key, value));
              }}
            />
          </span>
        </div>
      ))}
    </div>
  );
}
