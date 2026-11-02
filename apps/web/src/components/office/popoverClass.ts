import { createContext } from 'react';

/**
 * Popovers render on the document's body, outside the variables an app sets on
 * its window. An app gives them a class here to carry those variables along.
 */
export const PopoverClass = createContext<string | undefined>(undefined);
