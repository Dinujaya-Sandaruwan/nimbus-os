import { useCallback, type ComponentType } from 'react';

import { COMMENTS_PANE } from '../features/comments/comments';
import { CommentsPane } from '../features/comments/CommentsPane';
import { APPLY_STYLES_PANE } from '../features/styles/applyStyles';
import { ApplyStylesPane } from '../features/styles/ApplyStylesPane';
import { HELP_PANE } from '../features/help/help';
import { HelpPane } from '../features/help/HelpPane';
import { SPELLING_PANE } from '../features/proofing/spellingKeys';
import { SpellingPane } from '../features/proofing/SpellingPane';
import { STYLES_PANE } from '../features/styles/pane';
import { NAVIGATION_PANE } from '../features/find/commands';
import { NavigationPane } from '../features/find/NavigationPane';
import { StylesPane } from '../features/styles/StylesPane';
import { activeView, useWriter, useWriterStore } from '../shared/editor/store';

import { HELP_TOPICS } from './helpTopics';

/** Help, searching for what it was shown for, afresh each time it's shown. */
function Help({ onClose }: { onClose: () => void }) {
  const query = useWriter((state) => state.paneTarget);
  const shown = useWriter((state) => state.paneShown);
  return <HelpPane key={shown} topics={HELP_TOPICS} initialQuery={query ?? ''} onClose={onClose} />;
}

/** Every task pane a feature can show, by the name it toggles it with. */
const PANES: Record<string, ComponentType<{ onClose: () => void }>> = {
  [STYLES_PANE]: StylesPane,
  [APPLY_STYLES_PANE]: ApplyStylesPane,
  [NAVIGATION_PANE]: NavigationPane,
  [COMMENTS_PANE]: CommentsPane,
  [SPELLING_PANE]: SpellingPane,
  [HELP_PANE]: Help,
};

/** Docks the task pane the store names at the window's right. */
export function PaneHost() {
  const store = useWriterStore();
  const name = useWriter((state) => state.pane);
  const close = useCallback(() => {
    const { set } = store.getState();
    set({ pane: null });
    activeView(store.getState())?.focus();
  }, [store]);
  const Shown = name ? PANES[name] : undefined;
  return Shown ? <Shown key={name} onClose={close} /> : null;
}
