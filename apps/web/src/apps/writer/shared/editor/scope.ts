let counter = 0;

/** A class name unique to one rendering of a document, to scope its stylesheet. */
export function newScope(): string {
  counter += 1;
  return `wdoc${counter}`;
}
