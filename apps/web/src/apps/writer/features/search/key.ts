/** Word's Alt+Q, which goes to the Search box. */
export const SEARCH_KEY = 'Alt-q';

/** Whether a key press is the Search box's shortcut. */
export const isSearchKey = (event: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey'>) =>
  event.altKey && !event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'q';
