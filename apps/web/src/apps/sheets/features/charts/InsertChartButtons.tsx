import {
  ChartArea,
  ChartBar,
  ChartColumn,
  ChartColumnBig,
  ChartLine,
  ChartPie,
  ChartScatter,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { Row, Rows } from '@/components/office/RibbonGroup';
import type { MenuEntry } from '@/shell/menu/types';

import { useSheetsStore } from '../../shared/store/store';
import { BusyIcon } from '../../shared/ui/BusyIcon';
import { useBusy } from '../../shared/ui/useBusy';
import { CHART_KINDS, type ChartFamily } from './chartKinds';
import { draftSelectionChart, INSERT_CHART, insertChart } from './commands';

/** A drop-down of chart types: picking one inserts it, and the last item opens Insert Chart. */
interface Menu {
  label: string;
  icon: ReactNode;
  tip: string;
  /** Families in the drop-down, each under its heading. */
  families: readonly (readonly [ChartFamily, string])[];
  /** The "More ... Charts..." item, and the type Insert Chart opens on. */
  more: string;
}

const MENUS: readonly (readonly Menu[])[] = [
  [
    {
      label: 'Insert Column or Bar Chart',
      icon: <ChartColumn size={14} />,
      tip: 'Use this chart type to visually compare values across a few categories.',
      families: [
        ['column', '2-D Column'],
        ['bar', '2-D Bar'],
      ],
      more: 'More Column Charts...',
    },
    {
      label: 'Insert Line or Area Chart',
      icon: <ChartLine size={14} />,
      tip: 'Use this chart type to show trends over time (years, months, and days) or categories.',
      families: [
        ['line', '2-D Line'],
        ['area', '2-D Area'],
      ],
      more: 'More Line Charts...',
    },
    {
      label: 'Insert Pie or Doughnut Chart',
      icon: <ChartPie size={14} />,
      tip: 'Use this chart type to show proportions of a whole.',
      families: [['pie', '2-D Pie']],
      more: 'More Pie Charts...',
    },
  ],
  [
    {
      label: 'Insert Bar Chart',
      icon: <ChartBar size={14} />,
      tip: 'Use this chart type to visually compare values across categories with long names.',
      families: [['bar', '2-D Bar']],
      more: 'More Bar Charts...',
    },
    {
      label: 'Insert Area Chart',
      icon: <ChartArea size={14} />,
      tip: 'Use this chart type to show how values add up over time.',
      families: [['area', '2-D Area']],
      more: 'More Area Charts...',
    },
    {
      label: 'Insert Scatter (X, Y) or Bubble Chart',
      icon: <ChartScatter size={14} />,
      tip: 'Use this chart type to show the relationship between sets of values.',
      families: [['xy', 'Scatter']],
      more: 'More Scatter Charts...',
    },
  ],
];

/** One chart drop-down, its icon spinning while the chart picked goes in. */
function ChartMenu({ menu }: { menu: Menu }) {
  const store = useSheetsStore();
  const [busy, run] = useBusy();
  const first = menu.families[0]?.[0];
  return (
    <RibbonButton
      label={menu.label}
      icon={<BusyIcon busy={busy}>{menu.icon}</BusyIcon>}
      disabled={busy}
      tip={menu.tip}
      menu={() => [
        ...menu.families.flatMap(([family, heading]): MenuEntry[] => [
          { type: 'header', label: heading },
          ...CHART_KINDS.filter((kind) => kind.family === family).map((kind): MenuEntry => ({
            label: kind.label,
            onSelect: () =>
              run(() => insertChart(store, draftSelectionChart(store.getState(), kind))),
          })),
        ]),
        { type: 'separator' },
        {
          label: menu.more,
          onSelect: () => {
            const kind = CHART_KINDS.find((each) => each.family === first);
            store.getState().openDialog(INSERT_CHART, `all:${kind?.id ?? ''}`);
          },
        },
      ]}
    />
  );
}

/**
 * Insert > Charts: Recommended Charts, which opens Insert Chart, and the
 * drop-downs that put a chart of the type picked straight in, made from
 * the selection.
 */
export function InsertChartButtons() {
  const store = useSheetsStore();
  return (
    <>
      <RibbonButton
        label="Recommended Charts"
        icon={<ChartColumnBig size={22} />}
        size="large"
        tip="Want us to recommend a good chart to showcase your data? Just select data in your worksheet and click this button to get a customized chart that we think will fit your data best."
        onClick={() => store.getState().openDialog(INSERT_CHART, 'recommended')}
      />
      <Rows>
        {MENUS.map((row, index) => (
          <Row key={index}>
            {row.map((menu) => (
              <ChartMenu key={menu.label} menu={menu} />
            ))}
          </Row>
        ))}
      </Rows>
    </>
  );
}
