import { describe, expect, it } from 'vitest';

import {
  activate,
  column,
  dockPanel,
  frame,
  frameOf,
  frames,
  openPanel,
  removePanel,
  resize,
  row,
  togglePanel,
  type LayoutNode,
  type Split,
} from './layout';

function editing() {
  const source = frame(['source', 'effect-controls']);
  const program = frame(['program']);
  const project = frame(['project', 'effects', 'history'], 1);
  const tools = frame(['tools'], 0, 40);
  const timeline = frame(['timeline'], 3);
  const root = column([row([source, program]), row([project, tools, timeline])]);
  return { root, source, program, project, tools, timeline };
}

/** The layout as nested panel lists, to compare shapes. */
function shape(node: LayoutNode): unknown {
  return node.kind === 'frame'
    ? node.panels
    : { [node.direction]: node.children.map((child) => shape(child)) };
}

describe('workspace layout', () => {
  it('brings panels forward', () => {
    const { root, source } = editing();
    const next = activate(root, 'effect-controls');
    expect(frameOf(next, 'effect-controls')?.active).toBe('effect-controls');
    expect(frameOf(root, 'source')).toBe(source);
    expect(activate(next, 'effect-controls')).toBe(next);
  });

  it('resizes neighbours in their own units', () => {
    const { root } = editing();
    const bottom = root.children[1] as Split;
    const next = resize(root, bottom.id, { 0: 2, 1: 60 }) as Split;
    const [project, tools] = (next.children[1] as Split).children;
    expect(project?.size).toBe(2);
    expect(tools?.fixed).toBe(60);
  });

  it('removes panels and collapses what empties', () => {
    const { root } = editing();
    let next = removePanel(root, 'program');
    expect(shape(next)).toEqual({
      column: [
        ['source', 'effect-controls'],
        { row: [['project', 'effects', 'history'], ['tools'], ['timeline']] },
      ],
    });
    next = removePanel(next, 'source');
    expect(frameOf(next, 'effect-controls')?.active).toBe('effect-controls');
  });

  it('keeps the last panel', () => {
    const only = frame(['timeline']);
    expect(removePanel(only, 'timeline')).toBe(only);
  });

  it('docks a panel into tabs or beside a frame', () => {
    const { root, program, timeline } = editing();
    const tabbed = dockPanel(root, 'history', program.id, 'center');
    expect(frameOf(tabbed, 'history')?.panels).toEqual(['program', 'history']);
    expect(frameOf(tabbed, 'project')?.panels).toEqual(['project', 'effects']);

    const beside = dockPanel(root, 'effects', timeline.id, 'right');
    expect(shape(beside)).toEqual({
      column: [
        { row: [['source', 'effect-controls'], ['program']] },
        { row: [['project', 'history'], ['tools'], { row: [['timeline'], ['effects']] }] },
      ],
    });
    const above = dockPanel(root, 'program', timeline.id, 'top');
    expect(shape(above)).toEqual({
      column: [
        ['source', 'effect-controls'],
        {
          row: [
            ['project', 'effects', 'history'],
            ['tools'],
            { column: [['program'], ['timeline']] },
          ],
        },
      ],
    });
  });

  it('won’t dock a lone panel next to itself', () => {
    const { root, program } = editing();
    expect(dockPanel(root, 'program', program.id, 'left')).toBe(root);
  });

  it('opens and toggles panels', () => {
    const { root } = editing();
    const opened = openPanel(root, 'markers');
    expect(frameOf(opened, 'markers')?.panels).toEqual([
      'project',
      'effects',
      'history',
      'markers',
    ]);
    const near = openPanel(root, 'info', 'program');
    expect(frameOf(near, 'info')?.panels).toEqual(['program', 'info']);
    expect(frames(togglePanel(opened, 'markers')).flatMap((f) => f.panels)).not.toContain(
      'markers',
    );
  });
});
