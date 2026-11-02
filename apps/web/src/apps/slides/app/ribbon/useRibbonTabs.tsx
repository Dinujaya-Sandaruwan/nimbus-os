/** The ribbon's tabs, gathered from the features that own their controls. */
import type { TabDef } from '@/components/office/OfficeRibbon';
import { useWindow } from '@/shell/window/WindowContext';

import { AnimationsTab } from '../../features/animations/AnimationsTab';
import { ArrangeButtons } from '../../features/arrange/ArrangeButtons';
import { ChartDesignTab } from '../../features/charts/ChartTabs';
import { DesignTab } from '../../features/design/DesignTab';
import { PictureFormatTab, ShapeFormatTab } from '../../features/format/ContextTabs';
import { ShapesButton } from '../../features/insert/InsertButtons';
import { MasterTab } from '../../features/master/MasterTab';
import { ShowTab } from '../../features/show/ShowTab';
import { TableDesignTab, TableLayoutTab } from '../../features/tables/TableTabs';
import { TransitionsTab } from '../../features/transitions/TransitionsTab';
import { ViewTab } from '../../features/view/ViewTab';
import { useSelected } from '../../shared/store/hooks';
import { useSlides } from '../../shared/store/store';

import { HomeTab } from './HomeTab';
import { InsertTab } from './InsertTab';

const arrange = (
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: 'auto auto',
      alignContent: 'center',
      gap: '0 4px',
    }}
  >
    <ArrangeButtons />
  </div>
);

export function useRibbonTabs(): TabDef[] {
  const appWindow = useWindow();
  const selected = useSelected();
  const [first] = selected;
  const master = useSlides((state) => state.view === 'master');
  const tabs: TabDef[] = [
    ...(master
      ? [{ id: 'master', label: 'Slide Master', content: <MasterTab />, keyTip: 'M' }]
      : []),
    { id: 'home', label: 'Home', content: <HomeTab />, keyTip: 'H' },
    { id: 'insert', label: 'Insert', content: <InsertTab />, keyTip: 'N' },
    // What's about particular slides has no place in Slide Master view.
    ...(master
      ? []
      : [
          { id: 'design', label: 'Design', content: <DesignTab />, keyTip: 'G' },
          { id: 'transitions', label: 'Transitions', content: <TransitionsTab />, keyTip: 'K' },
          { id: 'animations', label: 'Animations', content: <AnimationsTab />, keyTip: 'A' },
          { id: 'show', label: 'Slide Show', content: <ShowTab />, keyTip: 'S' },
        ]),
    { id: 'view', label: 'View', content: <ViewTab />, keyTip: 'W' },
  ];
  if (first?.kind === 'table') {
    tabs.push(
      {
        id: 'table-design',
        label: 'Table Design',
        content: <TableDesignTab />,
        contextual: true,
        keyTip: 'JT',
      },
      {
        id: 'table-layout',
        label: 'Layout',
        content: <TableLayoutTab />,
        contextual: true,
        keyTip: 'JL',
      },
    );
  } else if (first?.kind === 'chart') {
    tabs.push({
      id: 'chart-design',
      label: 'Chart Design',
      content: <ChartDesignTab />,
      contextual: true,
      keyTip: 'JC',
    });
  } else if (first?.kind === 'picture') {
    tabs.push({
      id: 'picture-format',
      label: 'Picture Format',
      content: <PictureFormatTab windowId={appWindow.id} arrange={arrange} />,
      contextual: true,
      keyTip: 'JP',
    });
  } else if (first?.kind === 'shape' || first?.kind === 'group') {
    tabs.push({
      id: 'shape-format',
      label: 'Shape Format',
      content: <ShapeFormatTab arrange={arrange} insert={<ShapesButton size="large" />} />,
      contextual: true,
      keyTip: 'JD',
    });
  }
  return tabs;
}
