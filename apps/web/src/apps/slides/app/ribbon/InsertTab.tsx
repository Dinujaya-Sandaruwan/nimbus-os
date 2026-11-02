import { Table } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup } from '@/components/office/RibbonGroup';
import { useWindow } from '@/shell/window/WindowContext';

import { InsertChartButton } from '../../features/charts/ChartTabs';
import { PicturesButton, ShapesButton, TextBoxButton } from '../../features/insert/InsertButtons';
import { NewSlideButton } from '../../features/insert/SlideButtons';
import { TableGridPanel } from '../../features/tables/TableGridPanel';

export function InsertTab() {
  const appWindow = useWindow();
  return (
    <>
      <RibbonGroup label="Slides">
        <NewSlideButton />
      </RibbonGroup>
      <RibbonGroup label="Tables">
        <RibbonButton
          label="Table"
          size="large"
          icon={<Table size={24} />}
          panel={(close) => <TableGridPanel onDone={close} />}
        />
      </RibbonGroup>
      <RibbonGroup label="Images">
        <PicturesButton windowId={appWindow.id} />
      </RibbonGroup>
      <RibbonGroup label="Illustrations">
        <ShapesButton size="large" />
        <InsertChartButton />
      </RibbonGroup>
      <RibbonGroup label="Text">
        <TextBoxButton size="large" />
      </RibbonGroup>
    </>
  );
}
