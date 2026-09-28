import type { Plugin } from 'prosemirror-state';
import { createContext } from 'react';

/**
 * The plugins a header or footer is edited with: the body's own, handed
 * down by the app so lists, tabs and shortcuts work there as in the body.
 */
export const StoryPlugins = createContext<() => Plugin[]>(() => []);
