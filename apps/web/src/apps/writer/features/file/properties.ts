import type { DocProperties } from '../../shared/model/types';

/** The properties File › Info edits as text: all but the revision count. */
export type TextProperty = Exclude<keyof DocProperties, 'revision'>;

/** `properties` with `key` set to `value`, or without it when `value` is blank. */
export function withProperty(
  properties: DocProperties,
  key: TextProperty,
  value: string,
): DocProperties {
  const next: DocProperties = { ...properties, [key]: value.trim() };
  return Object.fromEntries(Object.entries(next).filter(([, v]) => v !== '' && v !== undefined));
}
