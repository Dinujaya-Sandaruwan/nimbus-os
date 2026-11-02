import { keyLabel } from '@/components/office/keys';

export const HELP_PANE = 'help';

/** Word's F1. */
export const HELP_KEY = 'F1';

/** A line in the Help pane: a shortcut, a tip, or both. */
export interface HelpEntry {
  label: string;
  /** ProseMirror key spec, shown as Word writes it. */
  keys?: string;
  text?: string;
}

export interface HelpTopic {
  title: string;
  entries: readonly HelpEntry[];
}

const words = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean);

/** Whether an entry has every word searched for, in its name, keys, tip or topic. */
function matches(topic: HelpTopic, entry: HelpEntry, query: string[]): boolean {
  const haystack = [
    topic.title,
    entry.label,
    entry.text ?? '',
    entry.keys ? keyLabel(entry.keys) : '',
  ]
    .join(' ')
    .toLowerCase();
  return query.every((word) => haystack.includes(word));
}

/** The topics with only the entries a search finds, leaving out topics it finds none in. */
export function searchHelp(topics: readonly HelpTopic[], query: string): HelpTopic[] {
  const terms = words(query);
  if (terms.length === 0) return [...topics];
  return topics
    .map((topic) => ({
      ...topic,
      entries: topic.entries.filter((entry) => matches(topic, entry, terms)),
    }))
    .filter((topic) => topic.entries.length > 0);
}
