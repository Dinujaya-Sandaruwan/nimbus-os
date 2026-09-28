import { useMemo, useState, type CSSProperties } from 'react';

import { selectionRun, setRun } from '../../shared/editor/format';
import { useWriter } from '../../shared/editor/store';
import { themeVars, runDeclarations } from '../../shared/model/css';
import { docAttrs } from '../../shared/model/document';
import { fontStack, resolveFont } from '../../shared/model/fonts';
import type { RunPatch } from '../../shared/model/runs';
import type { RunProps, UnderlineStyle } from '../../shared/model/types';
import { Dialog } from '../../shared/ui/Dialog';
import styles from '../../shared/ui/Dialog.module.css';
import {
  Check,
  ColorField,
  Field,
  ListPicker,
  Section,
  Select,
  type PickerOption,
} from '../../shared/ui/DialogFields';

import { FONT_NAMES, parseFont, parseSize, sizeLabel } from './boxes';
import { FONT_SIZES } from './commands';

const TABS = [
  { id: 'font', label: 'Font' },
  { id: 'advanced', label: 'Advanced' },
] as const;

const THEME_FONTS = [
  { value: '+heading', text: '+Headings' },
  { value: '+body', text: '+Body' },
] as const;

const FONT_STYLES = [
  { text: 'Regular', bold: false, italic: false },
  { text: 'Italic', bold: false, italic: true },
  { text: 'Bold', bold: true, italic: false },
  { text: 'Bold Italic', bold: true, italic: true },
] as const;

const UNDERLINE_STYLES: readonly (readonly [UnderlineStyle, string])[] = [
  ['none', '(none)'],
  ['words', 'Words only'],
  ['single', 'Single'],
  ['double', 'Double'],
  ['thick', 'Thick'],
  ['dotted', 'Dotted'],
  ['dottedHeavy', 'Heavy dotted'],
  ['dash', 'Dashed'],
  ['dashHeavy', 'Heavy dashed'],
  ['dashLong', 'Long dashed'],
  ['dotDash', 'Dot-dash'],
  ['dotDotDash', 'Dot-dot-dash'],
  ['wave', 'Wavy'],
  ['wavyHeavy', 'Heavy wavy'],
  ['wavyDouble', 'Double wavy'],
];

const SPACINGS = [
  ['normal', 'Normal'],
  ['expanded', 'Expanded'],
  ['condensed', 'Condensed'],
] as const;

const camel = (property: string) =>
  property.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

const fontText = (font: string | undefined) =>
  THEME_FONTS.find((entry) => entry.value === font)?.text ?? font ?? '';

/** Runs only carry what is on, so an unset bold or italic reads as off. */
const styleText = (run: RunProps) =>
  FONT_STYLES.find(
    (style) => style.bold === (run.bold ?? false) && style.italic === (run.italic ?? false),
  )?.text ?? '';

/** Home ▸ Font ▸ Font Settings (Ctrl+D): every character setting at once. */
export function FontDialog({ onClose }: { onClose: () => void }) {
  const editor = useWriter((state) => state.editor);
  const run = useWriter((state) => state.run);
  const { theme } = docAttrs(editor.doc);
  const current = useMemo(() => selectionRun(editor), [editor]);
  const selected = useMemo(() => {
    const { from, to } = editor.selection;
    return editor.doc.textBetween(from, to, ' ').trim().slice(0, 48);
  }, [editor]);

  const [tab, setTab] = useState<string>('font');
  const [draft, setDraft] = useState<RunPatch>({});
  const [font, setFont] = useState(() => fontText(current.font));
  const [fontStyle, setFontStyle] = useState(() => styleText(current));
  const [size, setSize] = useState(() => sizeLabel(current.size));

  const value = <K extends keyof RunProps>(key: K): RunProps[K] | undefined =>
    key in draft ? (draft[key] ?? undefined) : current[key];
  const change = (patch: RunPatch) => setDraft((previous) => ({ ...previous, ...patch }));

  const parsedFont = (): string | null => {
    const lower = font.trim().toLowerCase();
    const themed = THEME_FONTS.find((entry) => entry.text.toLowerCase() === lower);
    return themed ? themed.value : parseFont(font, theme);
  };
  const parsedStyle = FONT_STYLES.find(
    (style) => style.text.toLowerCase() === fontStyle.trim().toLowerCase(),
  );

  /** Everything the dialog would set, as it stands. */
  const patch = (): RunPatch => {
    const out: RunPatch = { ...draft };
    const nextFont = parsedFont();
    if (font !== fontText(current.font) && nextFont) out.font = nextFont;
    if (fontStyle !== styleText(current) && parsedStyle) {
      out.bold = parsedStyle.bold;
      out.italic = parsedStyle.italic;
    }
    const nextSize = parseSize(size);
    if (size !== sizeLabel(current.size) && nextSize !== null) out.size = nextSize;
    return out;
  };

  const ok = () => {
    const changes = patch();
    onClose();
    if (Object.keys(changes).length) run(setRun(changes));
  };

  const shown: RunProps = { ...current };
  for (const [key, next] of Object.entries(patch())) {
    (shown as Record<string, unknown>)[key] = next ?? undefined;
  }
  const previewStyle: CSSProperties = {
    ...themeVars(theme),
    ...Object.fromEntries(
      Object.entries(runDeclarations({ ...shown, size: Math.min(shown.size ?? 11, 28) })).map(
        ([property, css]) => [camel(property), css],
      ),
    ),
  };

  const fontOptions: PickerOption[] = [
    ...THEME_FONTS.map((entry) => ({
      value: entry.value,
      text: entry.text,
      style: { fontFamily: fontStack(resolveFont(entry.value, theme)) },
    })),
    ...FONT_NAMES.map((name) => ({
      value: name,
      text: name,
      style: { fontFamily: fontStack(name) },
    })),
  ];

  const underline = value('underline');
  const vertAlign = value('vertAlign');
  const spacing = value('spacing') ?? 0;
  const spacingKind = spacing > 0 ? 'expanded' : spacing < 0 ? 'condensed' : 'normal';
  const themeNote =
    parsedFont() === '+body'
      ? 'This is the body theme font. The current document theme defines which font will be used.'
      : parsedFont() === '+heading'
        ? 'This is the heading theme font. The current document theme defines which font will be used.'
        : null;

  return (
    <Dialog
      title="Font"
      tabs={TABS}
      tab={tab}
      onTab={setTab}
      width={500}
      onOk={ok}
      onCancel={onClose}
    >
      {tab === 'font' ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1.2fr 0.8fr', gap: 10 }}>
            <ListPicker
              label="Font:"
              text={font}
              options={fontOptions}
              onText={setFont}
              autoFocus
            />
            <ListPicker
              label="Font style:"
              text={fontStyle}
              options={FONT_STYLES.map((style) => ({
                value: style.text,
                text: style.text,
                style: {
                  fontWeight: style.bold ? 700 : 400,
                  fontStyle: style.italic ? 'italic' : 'normal',
                },
              }))}
              onText={setFontStyle}
            />
            <ListPicker
              label="Size:"
              text={size}
              options={FONT_SIZES.map((option) => ({
                value: String(option),
                text: String(option),
              }))}
              onText={setSize}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
            <ColorField
              label="Font color:"
              value={value('color') ?? 'auto'}
              theme={theme}
              none={{ label: 'Automatic', value: 'auto', swatch: '#000000' }}
              onChange={(color) => change({ color })}
            />
            <Select
              label="Underline style:"
              value={underline ?? 'none'}
              options={UNDERLINE_STYLES}
              onChange={(style) =>
                change({ underline: style === 'none' ? null : (style as UnderlineStyle) })
              }
            />
            <ColorField
              label="Underline color:"
              value={value('underlineColor') ?? 'auto'}
              theme={theme}
              none={{ label: 'Automatic', value: 'auto', swatch: '#000000' }}
              disabled={!underline || underline === 'none'}
              onChange={(color) => change({ underlineColor: color === 'auto' ? null : color })}
            />
          </div>
          <Section title="Effects">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <Check
                label="Strikethrough"
                checked={value('strike') ?? false}
                onChange={(on) => change(on ? { strike: true, dstrike: false } : { strike: false })}
              />
              <Check
                label="Small caps"
                checked={value('smallCaps') ?? false}
                onChange={(on) =>
                  change(on ? { smallCaps: true, caps: false } : { smallCaps: false })
                }
              />
              <Check
                label="Double strikethrough"
                checked={value('dstrike') ?? false}
                onChange={(on) =>
                  change(on ? { dstrike: true, strike: false } : { dstrike: false })
                }
              />
              <Check
                label="All caps"
                checked={value('caps') ?? false}
                onChange={(on) => change(on ? { caps: true, smallCaps: false } : { caps: false })}
              />
              <Check
                label="Superscript"
                checked={vertAlign === 'superscript'}
                onChange={(on) => change({ vertAlign: on ? 'superscript' : null })}
              />
              <Check
                label="Hidden"
                checked={value('hidden') ?? false}
                onChange={(on) => change({ hidden: on })}
              />
              <Check
                label="Subscript"
                checked={vertAlign === 'subscript'}
                onChange={(on) => change({ vertAlign: on ? 'subscript' : null })}
              />
            </div>
          </Section>
        </>
      ) : (
        <Section title="Character Spacing">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <Select
              label="Spacing:"
              value={spacingKind}
              options={SPACINGS}
              onChange={(kind) =>
                change({
                  spacing:
                    kind === 'normal'
                      ? null
                      : (kind === 'expanded' ? 1 : -1) * (Math.abs(spacing) || 1),
                })
              }
            />
            <Field label="By (pt):">
              <input
                className={styles.input}
                type="number"
                min={0}
                max={1584}
                step={0.1}
                disabled={spacingKind === 'normal'}
                value={Math.abs(spacing)}
                onChange={(event) => {
                  const by = Math.abs(Number(event.target.value) || 0);
                  change({ spacing: by ? (spacingKind === 'condensed' ? -by : by) : null });
                }}
              />
            </Field>
          </div>
        </Section>
      )}
      <Section title="Preview">
        <div className={styles.preview}>
          <span style={previewStyle}>
            {selected || resolveFont(parsedFont() ?? '+body', theme)}
          </span>
        </div>
        {themeNote && <div className={styles.note}>{themeNote}</div>}
      </Section>
    </Dialog>
  );
}
