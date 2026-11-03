import { useMemo } from 'react';

import type { DrawnContext, DrawnPart as Part } from '../../shared/blockDrawer';
import { parseNote } from '../../shared/markdown/blocks';
import { PreviewContext } from '../../shared/preview';

import { BlockList } from './Blocks';
import { ReaderContext, type ReaderEnv } from './env';
import { Properties } from './Properties';

export type DrawerVault = Pick<ReaderEnv, 'rel' | 'root' | 'io' | 'index' | 'nav' | 'resolveFrom'>;

/** Part of a note, with what the reader's components expect to find around them. */
export function DrawnPart({
  vault,
  part,
  context,
}: {
  vault: DrawerVault;
  part: Part;
  context: DrawnContext;
}) {
  const onToggleTask = part.kind === 'blocks' ? part.onToggleTask : null;
  const source = part.kind === 'blocks' ? part.source : null;
  const { listed, scroller, footnotes } = context;
  const env = useMemo<ReaderEnv>(
    () => ({
      ...vault,
      resolve: vault.resolveFrom(vault.rel),
      listed,
      onToggleTask,
      scroller,
      stack: [],
      footnotes,
    }),
    [vault, listed, onToggleTask, scroller, footnotes],
  );
  const blocks = useMemo(() => (source === null ? null : parseNote(source).blocks), [source]);
  return (
    <PreviewContext.Provider value={context.previews}>
      <ReaderContext.Provider value={env}>
        {part.kind === 'properties' ? (
          <Properties frontmatter={part.frontmatter} onChange={part.onChange} />
        ) : (
          blocks && <BlockList blocks={blocks} />
        )}
      </ReaderContext.Provider>
    </PreviewContext.Provider>
  );
}
