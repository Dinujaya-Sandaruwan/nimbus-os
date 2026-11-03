import { useCallback, useEffect, useMemo, useState, type ComponentProps } from 'react';

import type { GraphGroup } from '../features/graph/colours';
import { GraphView } from '../features/graph/GraphView';
import { isEmptyQuery, noteMatches, parseQuery } from '../features/search/engine';
import { readVaultSettings, type GraphColorGroup } from '../shared/settings';

import type { Engine } from './useEngine';

type VaultGraphProps = Omit<ComponentProps<typeof GraphView>, 'groups' | 'matcherFor'> & {
  engine: Engine;
};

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

  const matcherFor = useCallback(
    (query: string) => {
      const parsed = parseQuery(query);
      if (isEmptyQuery(parsed)) return null;
      return (rel: string) => noteMatches(parsed, rel, index.textOf(rel), facts.get(rel));
    },
    [index, facts],
  );

  const groups = useMemo<GraphGroup[]>(
    () =>
      settings.flatMap(({ query, color }) => {
        const matches = matcherFor(query);
        return matches ? [{ query, color, matches }] : [];
      }),
    [settings, matcherFor],
  );

  return <GraphView {...graph} groups={groups} matcherFor={matcherFor} />;
}
