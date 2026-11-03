import { tagHighlighter, tags as t } from '@lezer/highlight';

import styles from './highlight.module.css';

/** Syntax tags to colour classes; the one palette behind reader and editor alike. */
export const codeHighlighter = tagHighlighter([
  { tag: t.comment, class: styles.comment ?? '' },
  { tag: t.keyword, class: styles.keyword ?? '' },
  {
    tag: [t.string, t.special(t.string), t.regexp, t.character, t.attributeValue],
    class: styles.string ?? '',
  },
  { tag: [t.number, t.bool, t.null, t.atom, t.unit, t.color], class: styles.constant ?? '' },
  {
    tag: [
      t.function(t.variableName),
      t.function(t.propertyName),
      t.function(t.definition(t.variableName)),
      t.macroName,
    ],
    class: styles.function ?? '',
  },
  { tag: [t.typeName, t.className, t.namespace], class: styles.type ?? '' },
  { tag: [t.propertyName, t.labelName], class: styles.property ?? '' },
  { tag: t.tagName, class: styles.tag ?? '' },
  { tag: t.attributeName, class: styles.attribute ?? '' },
  { tag: [t.operator, t.derefOperator, t.angleBracket], class: styles.operator ?? '' },
  { tag: [t.meta, t.processingInstruction, t.annotation], class: styles.meta ?? '' },
  { tag: t.invalid, class: styles.tag ?? '' },
]);
