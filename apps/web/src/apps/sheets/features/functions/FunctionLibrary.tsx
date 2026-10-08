import {
  BookOpen,
  CalendarDays,
  CircleHelp,
  Clock,
  DollarSign,
  FunctionSquare,
  Hash,
  Search,
  Type,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';
import type { MenuEntry } from '@/shell/menu/types';

import { functionsIn, type FunctionCategory } from '../../shared/engine/functionInfo';
import { insertFunctionCall, openInsertFunction } from '../../shared/store/formulaInsert';
import { useSheetsStore, type SheetsStore } from '../../shared/store/store';

import { noteFunctionUsed, recentFunctions } from './catalog';

/** Puts a function picked from a menu in the formula and opens Function Arguments on it. */
function pick(store: SheetsStore, name: string): void {
  noteFunctionUsed(name);
  insertFunctionCall(store, name);
}

function functionMenu(store: SheetsStore, names: readonly string[]): MenuEntry[] {
  return [
    ...names.map((name) => ({ label: name, onSelect: () => pick(store, name) })),
    { type: 'separator' },
    {
      label: 'Insert Function...',
      icon: <FunctionSquare size={14} />,
      onSelect: () => openInsertFunction(store),
    },
  ];
}

const MORE: readonly FunctionCategory[] = [
  'Statistical',
  'Engineering',
  'Cube',
  'Information',
  'Compatibility',
  'Web',
];

/** Insert Function, the large fx button at the start of the Function Library. */
export function InsertFunctionButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Insert Function"
      icon={<FunctionSquare size={22} />}
      size="large"
      showLabel
      keys="Shift-F3"
      tip="Work with the formula in the current cell. You can easily pick functions to use and get help on how to fill out the input values."
      onClick={() => openInsertFunction(store)}
    />
  );
}

const CATEGORY_BUTTONS: readonly [FunctionCategory, string, ReactNode][] = [
  ['Financial', 'Browse and select from a list of financial functions.', <DollarSign size={22} />],
  ['Logical', 'Browse and select from a list of logical functions.', <CircleHelp size={22} />],
  ['Text', 'Browse and select from a list of text functions.', <Type size={22} />],
  [
    'Date & Time',
    'Browse and select from a list of date and time functions.',
    <CalendarDays size={22} />,
  ],
  [
    'Lookup & Reference',
    'Browse and select from a list of lookup and reference functions.',
    <Search size={22} />,
  ],
  [
    'Math & Trig',
    'Browse and select from a list of math and trigonometry functions.',
    <Hash size={22} />,
  ],
];

/**
 * The Function Library's menus after AutoSum: Recently Used, a menu for
 * each category, and More Functions for the rest. Each puts the function
 * in the formula and opens Function Arguments on it.
 */
export function FunctionMenus() {
  const store = useSheetsStore();
  return (
    <>
      <RibbonButton
        label="Recently Used"
        icon={<Clock size={22} />}
        size="large"
        showLabel
        tip="Browse and select from a list of recently used functions."
        menu={() => functionMenu(store, recentFunctions())}
      />
      {CATEGORY_BUTTONS.map(([category, tip, icon]) => (
        <RibbonButton
          key={category}
          label={category}
          icon={icon}
          size="large"
          showLabel
          tip={tip}
          menu={() => functionMenu(store, functionsIn(category))}
        />
      ))}
      <RibbonButton
        label="More Functions"
        icon={<BookOpen size={22} />}
        size="large"
        showLabel
        tip="Browse and select from lists of statistical, engineering, cube, information, compatibility and web functions."
        menu={() =>
          MORE.map((category) => {
            const names = functionsIn(category);
            return names.length
              ? { label: category, submenu: functionMenu(store, names) }
              : { label: category, disabled: true };
          })
        }
      />
    </>
  );
}
