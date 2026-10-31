import type { IUniform } from 'three';

/** Returns a shader uniform declared when the material was built, so it can be updated per frame. */
export function uniform<T = unknown>(
  uniforms: Record<string, IUniform>,
  name: string,
): IUniform<T> {
  const value = uniforms[name];
  if (!value) throw new Error(`Missing uniform: ${name}`);
  return value as IUniform<T>;
}
