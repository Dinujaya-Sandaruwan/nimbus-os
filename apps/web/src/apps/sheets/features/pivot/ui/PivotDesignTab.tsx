import { Palette, Rows3, Sigma, SquareSigma, TableProperties } from 'lucide-react';
import type { ReactNode } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonCheck } from '@/components/office/RibbonFields';
import { RibbonGroup } from '@/components/office/RibbonGroup';
import type { MenuEntry } from '@/shell/menu/types';

import { useSheets, useSheetsStore } from '../../../shared/store/store';
import { useBusy } from '../../../shared/ui/useBusy';
import { selectedPivot } from '../commands';
import {
  setBlankRows,
  setGrandTotals,
  setPivotStyle,
  setRepeatLabels,
  setReportLayout,
  setStyleOption,
  setSubtotals,
  subtotalPlacement,
  type PivotStyleOption,
} from '../design';

import { BusyIcon } from '../../../shared/ui/BusyIcon';
import styles from './PivotDesignTab.module.css';
import { PivotStyleGallery } from './PivotStyleGallery';

const CHECKS: readonly (readonly [PivotStyleOption, string])[][] = [
  [
    ['rowHeaders', 'Row Headers'],
    ['colHeaders', 'Column Headers'],
  ],
  [
    ['rowStripes', 'Banded Rows'],
    ['colStripes', 'Banded Columns'],
  ],
];

/** One choice of a Layout menu: its label, whether it's the current one, and what it does. */
type Choice = readonly [label: string, checked: boolean, work: () => void] | 'separator';

/** A Layout menu button whose icon spins while the choice picked applies. */
function LayoutMenu({
  label,
  icon,
  tip,
  choices,
}: {
  label: string;
  icon: ReactNode;
  tip: string;
  choices: () => Choice[];
}) {
  const [busy, run] = useBusy();
  return (
    <RibbonButton
      label={label}
      icon={<BusyIcon busy={busy}>{icon}</BusyIcon>}
      size="large"
      disabled={busy}
      tip={tip}
      menu={() =>
        choices().map((choice): MenuEntry =>
          choice === 'separator'
            ? { type: 'separator' }
            : { label: choice[0], checked: choice[1], onSelect: () => run(choice[2]) },
        )
      }
    />
  );
}

/**
 * The contextual PivotTable Design tab, on the table at the active cell:
 * Subtotals, Grand Totals, Report Layout and Blank Rows, the style options
 * and the styles gallery.
 */
export function PivotDesign() {
  const store = useSheetsStore();
  useSheets((state) => state.revision);
  useSheets((state) => state.selection);
  const [checking, check] = useBusy();
  const hit = selectedPivot(store.getState());
  if (!hit) return null;
  const { table } = hit;
  const fields = table.fields.filter((_, index) => table.rows.includes(index));
  const layout = fields[0]?.layout ?? 'compact';
  const repeat = fields.some((field) => field.repeatLabels);
  const blank = fields.some((field) => field.blankRow);
  const subtotals = subtotalPlacement(table);
  const grand = (label: string, rows: boolean, cols: boolean): Choice => [
    label,
    table.rowGrandTotals === rows && table.colGrandTotals === cols,
    () => setGrandTotals(store, { rows, cols }),
  ];
  const { name, ...options } = table.style;

  return (
    <>
      <RibbonGroup label="Layout">
        <LayoutMenu
          label="Subtotals"
          icon={<Sigma size={22} />}
          tip="Show or hide subtotals."
          choices={() => [
            ['Do Not Show Subtotals', subtotals === 'none', () => setSubtotals(store, 'none')],
            [
              'Show All Subtotals at Bottom of Group',
              subtotals === 'bottom',
              () => setSubtotals(store, 'bottom'),
            ],
            [
              'Show All Subtotals at Top of Group',
              subtotals === 'top',
              () => setSubtotals(store, 'top'),
            ],
          ]}
        />
        <LayoutMenu
          label="Grand Totals"
          icon={<SquareSigma size={22} />}
          tip="Show or hide grand totals."
          choices={() => [
            grand('Off for Rows and Columns', false, false),
            grand('On for Rows and Columns', true, true),
            grand('On for Rows Only', true, false),
            grand('On for Columns Only', false, true),
          ]}
        />
        <LayoutMenu
          label="Report Layout"
          icon={<TableProperties size={22} />}
          tip="Adjust the report layout."
          choices={() => [
            ['Show in Compact Form', layout === 'compact', () => setReportLayout(store, 'compact')],
            ['Show in Outline Form', layout === 'outline', () => setReportLayout(store, 'outline')],
            ['Show in Tabular Form', layout === 'tabular', () => setReportLayout(store, 'tabular')],
            'separator',
            ['Repeat All Item Labels', repeat, () => setRepeatLabels(store, true)],
            ['Do Not Repeat Item Labels', !repeat, () => setRepeatLabels(store, false)],
          ]}
        />
        <LayoutMenu
          label="Blank Rows"
          icon={<Rows3 size={22} />}
          tip="Emphasize groups by adding a blank line between each grouped item."
          choices={() => [
            ['Insert Blank Line after Each Item', blank, () => setBlankRows(store, true)],
            ['Remove Blank Line after Each Item', !blank, () => setBlankRows(store, false)],
          ]}
        />
      </RibbonGroup>
      <RibbonGroup label="PivotTable Style Options">
        <div className={styles.checks} aria-busy={checking || undefined}>
          {CHECKS.map((column, index) => (
            <div key={index} className={styles.column}>
              {column.map(([option, label]) => (
                <RibbonCheck
                  key={option}
                  label={label}
                  checked={table.style[option]}
                  disabled={checking}
                  onChange={(on) => check(() => setStyleOption(store, option, on))}
                />
              ))}
            </div>
          ))}
        </div>
      </RibbonGroup>
      <RibbonGroup label="PivotTable Styles">
        <RibbonButton
          label="PivotTable Styles"
          icon={<Palette size={22} />}
          size="large"
          tip="Pick a visual style for the PivotTable."
          panel={(close) => (
            <PivotStyleGallery
              selected={name}
              options={options}
              onPick={(picked) => {
                setPivotStyle(store, picked);
                close();
              }}
            />
          )}
        />
      </RibbonGroup>
    </>
  );
}
