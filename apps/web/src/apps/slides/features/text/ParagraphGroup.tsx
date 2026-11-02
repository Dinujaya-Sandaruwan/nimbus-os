/** Home's Paragraph group. */
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  IndentDecrease,
  IndentIncrease,
  List,
  ListOrdered,
  Maximize2,
  UnfoldVertical,
} from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { Row, RibbonGroup, Rows } from '@/components/office/RibbonGroup';
import type { MenuEntry } from '@/shell/menu/types';

import type { Align, BodyProps, Bullet, Spacing } from '../../shared/model/types';
import { useSelected } from '../../shared/store/hooks';
import { applyText, type Store } from '../../shared/store/ops';
import { useSlidesApi } from '../../shared/store/store';
import { firstShape, patchBody } from '../../shared/store/style';

import { useTextFormat } from './useTextFormat';

const HANG = 22.5;

const BULLETS: { label: string; char: string; font?: string }[] = [
  { label: 'Round Bullet', char: '•', font: 'Arial' },
  { label: 'Hollow Bullet', char: 'o', font: 'Courier New' },
  { label: 'Square Bullet', char: '§', font: 'Wingdings' },
  { label: 'Arrow Bullet', char: 'Ø', font: 'Wingdings' },
  { label: 'Check Bullet', char: 'ü', font: 'Wingdings' },
  { label: 'Dash Bullet', char: '–', font: 'Arial' },
];

const NUMBERS: { label: string; scheme: string }[] = [
  { label: '1. 2. 3.', scheme: 'arabicPeriod' },
  { label: '1) 2) 3)', scheme: 'arabicParenR' },
  { label: 'I. II. III.', scheme: 'romanUcPeriod' },
  { label: 'a) b) c)', scheme: 'alphaLcParenR' },
  { label: 'A. B. C.', scheme: 'alphaUcPeriod' },
];

const LINES = [1, 1.15, 1.5, 2, 2.5, 3];

function setBullet(store: Store, bullet: Bullet, marL: number | undefined): void {
  const hanging = bullet.type === 'none' ? 0 : HANG;
  applyText(
    store,
    {
      kind: 'para',
      props: {
        bullet,
        marL: bullet.type === 'none' ? 0 : Math.max(marL ?? 0, hanging),
        indent: -hanging,
      },
    },
    'Bullets',
  );
}

const pct = (spacing: Spacing | undefined) =>
  spacing && 'pct' in spacing ? spacing.pct / 100 : null;

export function ParagraphGroup() {
  const store = useSlidesApi();
  const format = useTextFormat();
  const selected = useSelected();
  const shape = firstShape(selected);
  const none = format === null;
  const align = format?.align ?? 'l';
  const bullet = format?.bullet;

  const setAlign = (value: Align, label: string) =>
    applyText(store, { kind: 'para', props: { align: value } }, label);
  const setBody = (patch: BodyProps, label: string) => patchBody(store, patch, label);

  const bulletMenu = (): MenuEntry[] => [
    {
      label: 'None',
      checked: bullet?.type === 'none',
      onSelect: () => setBullet(store, { type: 'none' }, format?.marL),
    },
    { type: 'separator' },
    ...BULLETS.map((each): MenuEntry => ({
      label: each.label,
      checked: bullet?.type === 'char' && bullet.char === each.char,
      onSelect: () =>
        setBullet(
          store,
          { type: 'char', char: each.char, ...(each.font ? { font: each.font } : {}) },
          format?.marL,
        ),
    })),
  ];
  const numberMenu = (): MenuEntry[] => [
    {
      label: 'None',
      checked: bullet?.type === 'none',
      onSelect: () => setBullet(store, { type: 'none' }, format?.marL),
    },
    { type: 'separator' },
    ...NUMBERS.map((each): MenuEntry => ({
      label: each.label,
      checked: bullet?.type === 'num' && bullet.scheme === each.scheme,
      onSelect: () => setBullet(store, { type: 'num', scheme: each.scheme }, format?.marL),
    })),
  ];
  const spacingMenu = (): MenuEntry[] =>
    LINES.map((value): MenuEntry => ({
      label: value.toFixed(value === 1.15 ? 2 : 1),
      checked: pct(format?.lineSpacing) === value,
      onSelect: () =>
        applyText(
          store,
          { kind: 'para', props: { lineSpacing: { pct: value * 100 } } },
          'Line Spacing',
        ),
    }));
  const anchor = shape?.text?.body.anchor ?? 't';
  const autofit = shape?.text?.body.autofit ?? 'none';

  return (
    <RibbonGroup label="Paragraph">
      <Rows>
        <Row>
          <RibbonButton
            label="Bullets"
            icon={<List size={16} />}
            split
            pressed={bullet?.type === 'char'}
            disabled={none}
            onClick={() =>
              setBullet(
                store,
                bullet?.type === 'char'
                  ? { type: 'none' }
                  : { type: 'char', char: '•', font: 'Arial' },
                format?.marL,
              )
            }
            menu={bulletMenu}
          />
          <RibbonButton
            label="Numbering"
            icon={<ListOrdered size={16} />}
            split
            pressed={bullet?.type === 'num'}
            disabled={none}
            onClick={() =>
              setBullet(
                store,
                bullet?.type === 'num' ? { type: 'none' } : { type: 'num', scheme: 'arabicPeriod' },
                format?.marL,
              )
            }
            menu={numberMenu}
          />
          <RibbonButton
            label="Decrease List Level"
            icon={<IndentDecrease size={16} />}
            keys="Shift-Tab"
            disabled={none || format.level === 0}
            onClick={() => applyText(store, { kind: 'level', delta: -1 }, 'List Level')}
          />
          <RibbonButton
            label="Increase List Level"
            icon={<IndentIncrease size={16} />}
            keys="Tab"
            disabled={none || format.level >= 8}
            onClick={() => applyText(store, { kind: 'level', delta: 1 }, 'List Level')}
          />
          <RibbonButton
            label="Line Spacing"
            icon={<UnfoldVertical size={16} />}
            disabled={none}
            menu={spacingMenu}
          />
        </Row>
        <Row>
          <RibbonButton
            label="Align Left"
            icon={<AlignLeft size={16} />}
            keys="Mod-l"
            pressed={!none && align === 'l'}
            disabled={none}
            onClick={() => setAlign('l', 'Align Left')}
          />
          <RibbonButton
            label="Center"
            icon={<AlignCenter size={16} />}
            keys="Mod-e"
            pressed={align === 'ctr'}
            disabled={none}
            onClick={() => setAlign('ctr', 'Center')}
          />
          <RibbonButton
            label="Align Right"
            icon={<AlignRight size={16} />}
            keys="Mod-r"
            pressed={align === 'r'}
            disabled={none}
            onClick={() => setAlign('r', 'Align Right')}
          />
          <RibbonButton
            label="Justify"
            icon={<AlignJustify size={16} />}
            keys="Mod-j"
            pressed={align === 'just'}
            disabled={none}
            onClick={() => setAlign('just', 'Justify')}
          />
          <RibbonButton
            label="Align Text"
            icon={
              anchor === 'ctr' ? (
                <AlignVerticalJustifyCenter size={16} />
              ) : anchor === 'b' ? (
                <AlignVerticalJustifyEnd size={16} />
              ) : (
                <AlignVerticalJustifyStart size={16} />
              )
            }
            tip="Set where the text sits in its box, top to bottom."
            disabled={!shape}
            menu={() => [
              {
                label: 'Top',
                checked: anchor === 't',
                onSelect: () => setBody({ anchor: 't' }, 'Align Text'),
              },
              {
                label: 'Middle',
                checked: anchor === 'ctr',
                onSelect: () => setBody({ anchor: 'ctr' }, 'Align Text'),
              },
              {
                label: 'Bottom',
                checked: anchor === 'b',
                onSelect: () => setBody({ anchor: 'b' }, 'Align Text'),
              },
            ]}
          />
          <RibbonButton
            label="Autofit"
            icon={<Maximize2 size={16} />}
            tip="Choose what happens when the text outgrows its box."
            disabled={!shape}
            menu={() => [
              {
                label: 'Do Not Autofit',
                checked: autofit === 'none',
                onSelect: () =>
                  setBody(
                    { autofit: 'none', fontScale: undefined, lineReduction: undefined },
                    'Autofit',
                  ),
              },
              {
                label: 'Shrink Text on Overflow',
                checked: autofit === 'shrink',
                onSelect: () => setBody({ autofit: 'shrink' }, 'Autofit'),
              },
              {
                label: 'Resize Shape to Fit Text',
                checked: autofit === 'resize',
                onSelect: () =>
                  setBody(
                    { autofit: 'resize', fontScale: undefined, lineReduction: undefined },
                    'Autofit',
                  ),
              },
            ]}
          />
        </Row>
      </Rows>
    </RibbonGroup>
  );
}
