import { describe, expect, it } from 'vitest';

import { buildGraph, neighbourhood, nodeAt, Simulation } from './simulation';

const input = (id: string) => ({ id, label: id });

describe('buildGraph', () => {
  it('counts each link once, ignoring self-links and unknown ends', () => {
    const graph = buildGraph(
      [input('a'), input('b'), input('c')],
      [
        ['a', 'b'],
        ['b', 'a'],
        ['a', 'a'],
        ['a', 'nope'],
      ],
    );
    expect(graph.edges).toEqual([{ from: 0, to: 1 }]);
    expect(graph.nodes.map((node) => node.degree)).toEqual([1, 1, 0]);
  });

  it('keeps nodes where they were when the graph changes', () => {
    const first = buildGraph([input('a')], []);
    first.nodes[0]!.x = 123;
    const second = buildGraph([input('a'), input('b')], [], first);
    expect(second.nodes[0]!.x).toBe(123);
  });

  it('starts nodes apart, not on top of each other', () => {
    const graph = buildGraph(['a', 'b', 'c', 'd'].map(input), []);
    const spots = new Set(graph.nodes.map((node) => `${node.x},${node.y}`));
    expect(spots.size).toBe(4);
  });
});

describe('Simulation', () => {
  const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.hypot(a.x - b.x, a.y - b.y);

  it('lets the link length show in a busy graph, within a second of it changing', () => {
    const count = 60;
    const inputs = Array.from({ length: count }, (_, index) => ({
      id: `n${String(index)}`,
      label: 'n',
    }));
    const pairs = inputs
      .slice(1)
      .map(({ id }, index): [string, string] => [`n${String(index % 5)}`, id]);
    const data = buildGraph(inputs, pairs);
    const running = new Simulation(data, 1, { linkLength: 56, repel: 1 });
    for (let step = 0; step < 2000 && !running.settled; step += 1) running.step();
    const meanEdge = () =>
      data.edges.reduce((sum, { from, to }) => {
        const [a, b] = [data.nodes[from], data.nodes[to]];
        return a && b ? sum + Math.hypot(a.x - b.x, a.y - b.y) : sum;
      }, 0) / data.edges.length;
    const before = meanEdge();
    // Springs that lose to the push leave every link at several times its length.
    expect(before).toBeLessThan(56 * 2);

    running.forces = { linkLength: 140, repel: 1 };
    running.wake(0.6);
    for (let step = 0; step < 60; step += 1) running.step();
    expect(meanEdge()).toBeGreaterThan(before * 1.5);
  });

  const settledPair = (forces: { linkLength: number; repel: number }) => {
    const graph = buildGraph([input('a'), input('b')], [['a', 'b']]);
    const running = new Simulation(graph, 1, forces);
    for (let step = 0; step < 400; step++) running.step();
    const [a, b] = graph.nodes;
    return a && b ? distance(a, b) : 0;
  };

  it('holds linked notes further apart with longer links', () => {
    expect(settledPair({ linkLength: 160, repel: 1 })).toBeGreaterThan(
      settledPair({ linkLength: 30, repel: 1 }),
    );
  });

  it('holds notes further apart with a stronger push', () => {
    expect(settledPair({ linkLength: 56, repel: 4 })).toBeGreaterThan(
      settledPair({ linkLength: 56, repel: 0.2 }),
    );
  });

  it('draws linked notes together and pushes others apart', () => {
    const graph = buildGraph(['a', 'b', 'c'].map(input), [['a', 'b']]);
    const [a, b, c] = graph.nodes;
    a!.x = 0;
    a!.y = 0;
    b!.x = 300;
    b!.y = 0;
    c!.x = 1;
    c!.y = 1;
    const simulation = new Simulation(graph);
    const linkedBefore = distance(a!, b!);
    const unlinkedBefore = distance(a!, c!);
    for (let i = 0; i < 60; i++) simulation.step();
    expect(distance(a!, b!)).toBeLessThan(linkedBefore);
    expect(distance(a!, c!)).toBeGreaterThan(unlinkedBefore);
  });

  it('settles, and can be woken', () => {
    const simulation = new Simulation(buildGraph([input('a')], []));
    let steps = 0;
    while (!simulation.settled && steps < 5000) {
      simulation.step();
      steps++;
    }
    expect(simulation.settled).toBe(true);
    simulation.wake();
    expect(simulation.settled).toBe(false);
  });

  it('copes with notes exactly on top of each other', () => {
    const graph = buildGraph(['a', 'b'].map(input), []);
    for (const node of graph.nodes) {
      node.x = 0;
      node.y = 0;
    }
    new Simulation(graph).step();
    expect(Number.isFinite(graph.nodes[0]!.x)).toBe(true);
    expect(distance(graph.nodes[0]!, graph.nodes[1]!)).toBeGreaterThan(0);
  });

  it('leaves a pinned note where it is', () => {
    const graph = buildGraph(['a', 'b'].map(input), [['a', 'b']]);
    graph.nodes[0]!.pinned = true;
    const { x, y } = graph.nodes[0]!;
    const simulation = new Simulation(graph);
    for (let i = 0; i < 10; i++) simulation.step();
    expect(graph.nodes[0]).toMatchObject({ x, y });
  });

  it('handles a large vault in a reasonable time per step', () => {
    const inputs = Array.from({ length: 2000 }, (_, index) => input(`n${index}`));
    const links = inputs.slice(1).map((node, index) => [`n${index}`, node.id] as const);
    const simulation = new Simulation(buildGraph(inputs, links));
    const started = performance.now();
    for (let i = 0; i < 5; i++) simulation.step();
    expect(performance.now() - started).toBeLessThan(2000);
  });
});

describe('neighbourhood', () => {
  it('reaches as far as asked', () => {
    const links = [
      ['a', 'b'],
      ['b', 'c'],
      ['c', 'd'],
    ] as const;
    expect([...neighbourhood('a', links, 1)].sort()).toEqual(['a', 'b']);
    expect([...neighbourhood('a', links, 2)].sort()).toEqual(['a', 'b', 'c']);
    expect([...neighbourhood('z', links, 2)]).toEqual(['z']);
  });
});

describe('nodeAt', () => {
  it('finds the nearest within reach', () => {
    const graph = buildGraph(['a', 'b'].map(input), []);
    Object.assign(graph.nodes[0]!, { x: 0, y: 0 });
    Object.assign(graph.nodes[1]!, { x: 6, y: 0 });
    expect(nodeAt(graph, 5, 0, 2)?.id).toBe('b');
    expect(nodeAt(graph, 100, 100, 2)).toBeNull();
    expect(nodeAt(graph, 5, 0, 2, ({ id }) => id !== 'b')?.id).not.toBe('b');
  });
});

describe('Simulation.warmUp', () => {
  const graph = () => buildGraph([input('a'), input('b')], [['a', 'b']]);

  it('works until its time is up', () => {
    const simulation = new Simulation(graph());
    let clock = 0;
    const before = simulation.heat;
    simulation.warmUp(5, () => clock++);
    expect(simulation.heat).toBeLessThan(before);
    expect(simulation.settled).toBe(false);
  });

  it('stops once settled, however long it was given', () => {
    const simulation = new Simulation(graph(), 0);
    let asked = 0;
    simulation.warmUp(1000, () => asked++);
    expect(asked).toBe(1);
  });
});
