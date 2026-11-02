import type { CSSProperties } from 'react';

import type { Declarations } from '../model/css';

const camel = (property: string) =>
  property.startsWith('--')
    ? property
    : property.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

/** CSS declarations as a React style, for previews drawn in the formatting they show. */
export function declarationsStyle(declarations: Declarations): CSSProperties {
  return Object.fromEntries(
    Object.entries(declarations).map(([property, css]) => [camel(property), css]),
  );
}
