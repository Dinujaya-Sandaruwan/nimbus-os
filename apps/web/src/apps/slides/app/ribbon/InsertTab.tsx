import { PanelBottomDashed, Table } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup } from '@/components/office/RibbonGroup';
import { useWindow } from '@/shell/window/WindowContext';

import { InsertChartButton } from '../../features/charts/ChartTabs';
import { PicturesButton, ShapesButton, TextBoxButton } from '../../features/insert/InsertButtons';
import { NewSlideButton } from '../../features/insert/SlideButtons';
import { LinkButton } from '../../features/text/LinkButton';
import { TableGridPanel } from '../../features/tables/TableGridPanel';
import { useSlidesApi } from '../../shared/store/store';

export function InsertTab() {
  const appWindow = useWindow();
  const store = useSlidesApi();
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
      <RibbonGroup label="Links">
        <LinkButton />
      </RibbonGroup>
      <RibbonGroup label="Text">
        <TextBoxButton size="large" />
        <RibbonButton
          label="Header & Footer"
          size="large"
          icon={<PanelBottomDashed size={24} />}
          tip="Put the date, a footer and slide numbers on slides."
          onClick={() => store.getState().set({ dialog: 'footers' })}
        />
      </RibbonGroup>
    </>
  );
}
