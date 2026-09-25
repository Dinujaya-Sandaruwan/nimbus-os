import { useCallback, useState } from 'react';

export interface Selection {
  selected: Set<string>;
  anchor: string | null;
  /** Click handling: plain click selects one, Ctrl/⌘ toggles, Shift extends. */
  click: (path: string, event: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => void;
  set: (paths: Iterable<string>, anchor?: string | null) => void;
  clear: () => void;
  all: () => void;
}

/** Selection state for an ordered list of paths. */
export function useSelection(order: string[]): Selection {
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [anchor, setAnchor] = useState<string | null>(null);

  const click = useCallback<Selection['click']>(
    (path, event) => {
      if (event.shiftKey && anchor) {
        const from = order.indexOf(anchor);
        const to = order.indexOf(path);
        if (from >= 0 && to >= 0) {
          const [start, end] = from < to ? [from, to] : [to, from];
          setSelected(new Set(order.slice(start, end + 1)));
          return;
        }
      }
      if (event.ctrlKey || event.metaKey) {
        setSelected((current) => {
          const next = new Set(current);
          if (next.has(path)) next.delete(path);
          else next.add(path);
          return next;
        });
        setAnchor(path);
        return;
      }
      setSelected(new Set([path]));
      setAnchor(path);
    },
    [anchor, order],
  );

  const set = useCallback<Selection['set']>((paths, nextAnchor) => {
    setSelected(new Set(paths));
    if (nextAnchor !== undefined) setAnchor(nextAnchor);
  }, []);

  // Clearing an empty selection keeps the same set so callers can clear from
  // effects without causing another render.
  const clear = useCallback(() => {
    setSelected((current) => (current.size === 0 ? current : new Set()));
    setAnchor(null);
  }, []);

  const all = useCallback(() => {
    setSelected(new Set(order));
  }, [order]);

  return { selected, anchor, click, set, clear, all };
}
