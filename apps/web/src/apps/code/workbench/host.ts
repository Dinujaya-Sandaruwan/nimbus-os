/** The desktop's services, reached from inside a Code window's iframe. */
import type { CodeHost } from '../host/types';

export function getHost(): CodeHost {
  const host = window.parent === window ? undefined : window.parent.nimbusCodeHost;
  if (!host) throw new Error('Code runs inside a Nimbus window; open it from the desktop.');
  return host;
}
