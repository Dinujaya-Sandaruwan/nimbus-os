import type { CategoryId } from './catalog';

export type Route =
  | { page: 'discover' }
  | { page: 'category'; id: CategoryId }
  | { page: 'installed' }
  | { page: 'updates' }
  | { page: 'search'; query: string }
  | { page: 'package'; name: string };

export type Navigate = (route: Route) => void;

export function sameRoute(a: Route, b: Route): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
