import { useEffect, useMemo, useState, type ComponentProps } from 'react';

import type { GraphGroup } from '../features/graph/colours';
import { GraphView } from '../features/graph/GraphView';
import { noteMatches, parseQuery } from '../features/search/engine';
import { readVaultSettings, type GraphColorGroup } from '../shared/settings';

import type { Engine } from './useEngine';

type VaultGraphProps = Omit<ComponentProps<typeof GraphView>, 'groups'> & { engine: Engine };

/** The graph, told by search how to answer the questions the vault's settings ask of a note. */
export function VaultGraph({ engine, ...graph }: VaultGraphProps) {
  const { root, io, index } = engine;
  const { facts } = index.getSnapshot();
  const [settings, setSettings] = useState<readonly GraphColorGroup[]>([]);

  useEffect(() => {
    let current = true;
    void readVaultSettings(io, root).then(({ graphGroups }) => {
      if (current) setSettings(graphGroups);
    });
    return () => {
      current = false;
    };
  }, [io, root]);

  const groups = useMemo<GraphGroup[]>(
    () =>
      settings.map(({ query, color }) => {
        const parsed = parseQuery(query);
        return {
          query,
          color,
          matches: (rel) => noteMatches(parsed, rel, index.textOf(rel), facts.get(rel)),
        };
      }),
    [settings, index, facts],
  );

  return <GraphView {...graph} groups={groups} />;
}
