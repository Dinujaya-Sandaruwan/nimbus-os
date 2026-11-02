/**
 * Clicks every ribbon button and menu item of every tab against a deck with
 * each kind of element selected: none of them may crash, log an error or do
 * something Undo can't take back.
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { OFFICE_THEME } from '@/components/office/theme';
import { useContextMenu } from '@/shell/menu/context-menu';
import { isAction, type MenuEntry } from '@/shell/menu/types';
import { WindowContext, type WindowHandle } from '@/shell/window/WindowContext';

import { FileContextValue } from '../features/file/context';
import { blankDeck, slideFromLayout, textOf } from '../shared/model/defaults';
import type { Deck, SlideElement } from '../shared/model/types';
import { createSlidesStore, SlidesContext } from '../shared/store/store';

import { FORMATS } from './formats';
import { Workspace } from './Workspace';

vi.mock('@/stores/file-dialogs', () => ({
  showOpenDialog: () => Promise.resolve(null),
  showSaveDialog: () => Promise.resolve(null),
}));

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe = () => undefined;
    unobserve = () => undefined;
    disconnect = () => undefined;
  },
);
Object.defineProperty(document, 'fonts', {
  value: {
    ready: Promise.resolve(),
    load: () => Promise.resolve([]),
    check: () => true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  },
});
Object.defineProperty(navigator, 'clipboard', {
  value: {
    writeText: () => Promise.resolve(),
    readText: () => Promise.resolve(''),
    read: () => Promise.resolve([]),
    write: () => Promise.resolve(),
  },
});
URL.createObjectURL = () => 'blob:test';
Element.prototype.scrollIntoView = () => undefined;
Element.prototype.requestFullscreen = () => Promise.resolve();
Element.prototype.animate = () =>
  ({
    finished: Promise.resolve(),
    cancel: () => undefined,
    finish: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    commitStyles: () => undefined,
  }) as unknown as Animation;

afterEach(() => {
  cleanup();
  useContextMenu.getState().close();
});

const window = {
  id: 'test',
  focused: true,
  setTitle: () => undefined,
  close: () => undefined,
  minimize: () => undefined,
  toggleMaximize: () => undefined,
  startDrag: () => undefined,
  setCloseGuard: () => () => undefined,
} as unknown as WindowHandle;

const ELEMENTS: SlideElement[] = [
  {
    id: 'shape',
    kind: 'shape',
    name: 'Shape',
    x: 40,
    y: 40,
    w: 200,
    h: 100,
    geom: { prst: 'rect' },
    fill: { type: 'solid', color: 'accent1' },
    text: textOf('Words'),
  },
  {
    id: 'line',
    kind: 'shape',
    name: 'Line',
    connector: true,
    x: 300,
    y: 40,
    w: 100,
    h: 50,
    geom: { prst: 'line' },
    line: { fill: { type: 'solid', color: 'text1' }, width: 1 },
  },
  {
    id: 'table',
    kind: 'table',
    name: 'Table',
    x: 40,
    y: 200,
    w: 200,
    h: 60,
    cols: [100, 100],
    firstRow: true,
    rows: [
      { h: 30, cells: [{ text: textOf('A') }, { text: textOf('B') }] },
      { h: 30, cells: [{ text: textOf('1') }, { text: textOf('2') }] },
    ],
  },
  {
    id: 'picture',
    kind: 'picture',
    name: 'Picture',
    x: 500,
    y: 40,
    w: 100,
    h: 100,
    media: 'dot',
  },
  {
    id: 'chart',
    kind: 'chart',
    name: 'Chart',
    x: 300,
    y: 200,
    w: 300,
    h: 200,
    chartType: 'column',
    grouping: 'clustered',
    legend: 'b',
    labels: false,
    categories: ['Q1', 'Q2'],
    series: [{ name: 'North', values: [1, 2] }],
  },
];

function deck(): Deck {
  const made = blankDeck({ ...OFFICE_THEME });
  const layout = made.layouts[1] ?? made.layouts[0];
  if (!layout) throw new Error('Expected a layout.');
  const slide = slideFromLayout(layout);
  slide.elements.push(...ELEMENTS);
  made.slides.push(slide);
  made.media.dot = { id: 'dot', mime: 'image/png', ext: 'png', bytes: new Uint8Array([137, 80]) };
  return made;
}

const label = (button: Element) => (button.getAttribute('aria-label') ?? button.textContent).trim();
const tick = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

/** Closes whatever the last click opened. */
async function dismiss() {
  for (let round = 0; round < 4; round += 1) {
    const dialog = document.querySelector('[role=dialog]');
    if (!dialog) break;
    const cancel = [...dialog.querySelectorAll('button')].find((button) =>
      /^(cancel|close)/i.test(label(button)),
    );
    if (cancel) fireEvent.click(cancel);
    else fireEvent.keyDown(dialog, { key: 'Escape' });
    await tick();
  }
  fireEvent.pointerDown(document.body);
  fireEvent.mouseDown(document.body);
  useContextMenu.getState().close();
  await tick();
}

function actions(entries: MenuEntry[]): (() => void)[] {
  return entries.flatMap((entry) => {
    if (!isAction(entry) || entry.disabled) return [];
    if (entry.submenu) return actions(entry.submenu);
    return entry.onSelect ? [entry.onSelect] : [];
  });
}

describe('the ribbon', () => {
  it.each(['shape', 'line', 'table', 'picture', 'chart', 'none'])(
    'survives every control with %s selected',
    async (selected) => {
      const problems: string[] = [];
      const errors: string[] = [];
      vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
        errors.push(args.map(String).join(' ').slice(0, 300));
      });
      const start = deck();
      const store = createSlidesStore({ deck: start, name: 'Test' });
      const slideId = start.slides[1]?.id ?? '';
      store.setState({ currentId: slideId, selection: selected === 'none' ? [] : [selected] });
      const file = { store, windowId: 'test', formats: FORMATS };
      render(
        <WindowContext.Provider value={window}>
          <SlidesContext.Provider value={store}>
            <FileContextValue.Provider value={file}>
              <Workspace />
            </FileContextValue.Provider>
          </SlidesContext.Provider>
        </WindowContext.Provider>,
      );
      await tick();

      const tabs = () => [...document.querySelectorAll('[role=tab]')];
      const seen = new Set<string>();
      for (let t = 0; t < 12; t += 1) {
        const tab = tabs().find((each) => !seen.has(label(each)));
        if (!tab) break;
        const tabName = label(tab);
        seen.add(tabName);
        const buttons = () => [...document.querySelectorAll('[role=tabpanel] button')];
        fireEvent.click(tab);
        await tick();
        const total = buttons().length;
        for (let index = 0; index < total; index += 1) {
          const again = tabs().find((each) => label(each) === tabName);
          if (!again) break;
          fireEvent.click(again);
          store.setState({
            selection: selected === 'none' ? [] : [selected],
            currentId: slideId,
            view: 'normal',
            masterSurfaceId: null,
          });
          await tick();
          const button = buttons()[index];
          if (!button || (button as HTMLButtonElement).disabled) continue;
          const name = label(button);
          const before = errors.length;
          try {
            fireEvent.click(button);
            await tick();
            const menu = useContextMenu.getState().menu;
            if (menu) {
              for (const run of actions(menu.entries).slice(0, 40)) {
                act(run);
                await tick();
                await dismiss();
              }
            }
          } catch (error) {
            problems.push(`THROW ${selected} ${tabName}/${name}: ${String(error).slice(0, 300)}`);
          }
          if (errors.length > before)
            problems.push(`ERROR ${selected} ${tabName}/${name}: ${errors[before] ?? ''}`);
          await dismiss();
          // Whatever it did, Undo takes it back.
          let undos = 0;
          while (store.getState().history.past.length && undos < 500) {
            act(() => store.getState().undo());
            undos += 1;
          }
          if (JSON.stringify(store.getState().deck) !== JSON.stringify(start))
            problems.push(`NOTUNDONE ${selected} ${tabName}/${name}`);
          store.setState({ deck: start });
          if (!document.querySelector('[role=tablist]')) {
            problems.push(`GONE ${selected} ${tabName}/${name}`);
            break;
          }
        }
      }
      expect(problems).toEqual([]);
    },
    120000,
  );
});
