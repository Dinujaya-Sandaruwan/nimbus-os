import type { ReactNode } from 'react';

import { RibbonGroup } from '@/components/office/RibbonGroup';

/** Formulas, in Excel's order: the Function Library and Defined Names. */
export function FormulasTab({
  insertFunction,
  autoSum,
  functionMenus,
  definedNames,
}: {
  insertFunction: ReactNode;
  /** AutoSum, with its menu of functions. */
  autoSum: ReactNode;
  /** Recently Used to More Functions, after AutoSum. */
  functionMenus: ReactNode;
  /** Name Manager, Define Name, Use in Formula and Create from Selection. */
  definedNames: ReactNode;
}) {
  return (
    <>
      <RibbonGroup label="Function Library">
        {insertFunction}
        {autoSum}
        {functionMenus}
      </RibbonGroup>
      <RibbonGroup label="Defined Names">{definedNames}</RibbonGroup>
    </>
  );
}
