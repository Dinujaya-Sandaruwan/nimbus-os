import {
  ChartArea,
  ChartBar,
  ChartColumn,
  ChartColumnBig,
  ChartLine,
  ChartPie,
  ChartScatter,
  Filter,
  Image,
  Link,
  MessageSquarePlus,
  Omega,
  PanelTop,
  Radical,
  Shapes,
  Smile,
  Table,
  Table2,
  TrendingUp,
  Type,
  Clock,
  ChartNoAxesCombined,
} from 'lucide-react';

import type { ReactNode } from 'react';

import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';

import { Stub } from './Stub';

/** Insert, in Excel's order: tables, pictures, charts, sparklines, links and text. */
export function InsertTab({
  pivotTable,
  recommendedPivots,
  table,
  charts,
  link,
}: {
  /** PivotTable, which opens Create PivotTable. */
  pivotTable?: ReactNode;
  /** Recommended PivotTables. */
  recommendedPivots?: ReactNode;
  /** Table, which opens Create Table. */
  table?: ReactNode;
  /** Recommended Charts and the chart type drop-downs. */
  charts?: ReactNode;
  /** Link, which opens Insert Hyperlink. */
  link?: ReactNode;
}) {
  return (
    <>
      <RibbonGroup label="Tables">
        {pivotTable ?? <Stub label="PivotTable" icon={<Table2 size={22} />} size="large" />}
        {recommendedPivots ?? (
          <Stub label="Recommended PivotTables" icon={<Table2 size={22} />} size="large" />
        )}
        {table ?? <Stub label="Table" icon={<Table size={22} />} size="large" />}
      </RibbonGroup>
      <RibbonGroup label="Illustrations">
        <Stub label="Pictures" icon={<Image size={22} />} size="large" />
        <Rows>
          <Stub label="Shapes" icon={<Shapes size={14} />} showLabel />
          <Stub label="Icons" icon={<Smile size={14} />} showLabel />
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Charts">
        {charts ?? (
          <>
            <Stub label="Recommended Charts" icon={<ChartColumnBig size={22} />} size="large" />
            <Rows>
              <Row>
                <Stub label="Insert Column or Bar Chart" icon={<ChartColumn size={14} />} />
                <Stub label="Insert Line or Area Chart" icon={<ChartLine size={14} />} />
                <Stub label="Insert Pie or Doughnut Chart" icon={<ChartPie size={14} />} />
              </Row>
              <Row>
                <Stub label="Insert Bar Chart" icon={<ChartBar size={14} />} />
                <Stub label="Insert Area Chart" icon={<ChartArea size={14} />} />
                <Stub
                  label="Insert Scatter (X, Y) or Bubble Chart"
                  icon={<ChartScatter size={14} />}
                />
              </Row>
            </Rows>
          </>
        )}
        <Stub label="PivotChart" icon={<ChartNoAxesCombined size={22} />} size="large" />
      </RibbonGroup>
      <RibbonGroup label="Sparklines">
        <Rows>
          <Stub label="Line" icon={<TrendingUp size={14} />} showLabel />
          <Stub label="Column" icon={<ChartColumn size={14} />} showLabel />
          <Stub label="Win/Loss" icon={<ChartBar size={14} />} showLabel />
        </Rows>
      </RibbonGroup>
      <RibbonGroup label="Filters">
        <Stub label="Slicer" icon={<Filter size={22} />} size="large" />
        <Stub label="Timeline" icon={<Clock size={22} />} size="large" />
      </RibbonGroup>
      <RibbonGroup label="Links">
        {link ?? <Stub label="Link" icon={<Link size={22} />} size="large" />}
      </RibbonGroup>
      <RibbonGroup label="Comments">
        <Stub label="Comment" icon={<MessageSquarePlus size={22} />} size="large" />
      </RibbonGroup>
      <RibbonGroup label="Text">
        <Stub label="Text Box" icon={<Type size={22} />} size="large" />
        <Stub label="Header & Footer" icon={<PanelTop size={22} />} size="large" />
      </RibbonGroup>
      <RibbonGroup label="Symbols">
        <Stub label="Equation" icon={<Radical size={22} />} size="large" />
        <Stub label="Symbol" icon={<Omega size={22} />} size="large" />
      </RibbonGroup>
    </>
  );
}
