import {
  ArrowLeftToLine,
  ArrowRightFromLine,
  BookOpen,
  Calculator,
  CalendarDays,
  DollarSign,
  Eraser,
  Eye,
  FunctionSquare,
  Hash,
  ListChecks,
  Search,
  Sigma,
  Tag,
  Tags,
  TextCursorInput,
  Type,
  Clock,
  CircleHelp,
  ScanSearch,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { RibbonGroup, Rows } from '@/components/office/RibbonGroup';

import { Stub } from './Stub';

/**
 * Formulas, in Excel's order. Insert Function comes in as a prop from the
 * feature that opens its dialog; the function menus follow the function
 * library, and the Defined Names group comes whole from its feature.
 */
export function FormulasTab({
  insertFunction,
  functionMenus,
  definedNames,
}: {
  insertFunction?: ReactNode;
  /** Recently Used to More Functions, after AutoSum. */
  functionMenus?: ReactNode;
  /** Name Manager, Define Name, Use in Formula and Create from Selection. */
  definedNames?: ReactNode;
}) {
  return (
    <>
      <RibbonGroup label="Function Library">
        {insertFunction ?? (
          <Stub label="Insert Function" icon={<FunctionSquare size={22} />} size="large" />
        )}
        <Stub label="AutoSum" icon={<Sigma size={22} />} size="large" />
        {functionMenus ?? (
          <>
            <Stub label="Recently Used" icon={<Clock size={22} />} size="large" />
            <Stub label="Financial" icon={<DollarSign size={22} />} size="large" />
            <Stub label="Logical" icon={<CircleHelp size={22} />} size="large" />
            <Stub label="Text" icon={<Type size={22} />} size="large" />
            <Stub label="Date & Time" icon={<CalendarDays size={22} />} size="large" />
            <Stub label="Lookup & Reference" icon={<Search size={22} />} size="large" />
            <Stub label="Math & Trig" icon={<Hash size={22} />} size="large" />
            <Stub label="More Functions" icon={<BookOpen size={22} />} size="large" />
          </>
        )}
      </RibbonGroup>
      <RibbonGroup label="Defined Names">
        {definedNames ?? (
          <>
            <Stub label="Name Manager" icon={<Tags size={22} />} size="large" />
            <Rows>
              <Stub label="Define Name" icon={<Tag size={14} />} showLabel />
              <Stub label="Use in Formula" icon={<TextCursorInput size={14} />} showLabel />
              <Stub label="Create from Selection" icon={<Tags size={14} />} showLabel />
            </Rows>
          </>
        )}
      </RibbonGroup>
      <RibbonGroup label="Formula Auditing">
        <Rows>
          <Stub label="Trace Precedents" icon={<ArrowRightFromLine size={14} />} showLabel />
          <Stub label="Trace Dependents" icon={<ArrowLeftToLine size={14} />} showLabel />
          <Stub label="Remove Arrows" icon={<Eraser size={14} />} showLabel />
        </Rows>
        <Rows>
          <Stub label="Show Formulas" icon={<FunctionSquare size={14} />} showLabel />
          <Stub label="Error Checking" icon={<ListChecks size={14} />} showLabel />
          <Stub label="Evaluate Formula" icon={<ScanSearch size={14} />} showLabel />
        </Rows>
        <Stub label="Watch Window" icon={<Eye size={22} />} size="large" />
      </RibbonGroup>
      <RibbonGroup label="Calculation">
        <Stub label="Calculation Options" icon={<Calculator size={22} />} size="large" />
        <Rows>
          <Stub label="Calculate Now" icon={<Calculator size={14} />} showLabel />
          <Stub label="Calculate Sheet" icon={<Calculator size={14} />} showLabel />
        </Rows>
      </RibbonGroup>
    </>
  );
}
