/**
 * Waiting on a request that several callers share. Cancelling one caller's
 * wait must not cancel the request itself, or a caller that joined it (e.g.
 * a component mounted again) would get the first caller's cancellation.
 */

/** `promise`, or `signal`'s reason as soon as it is aborted. */
export function untilAborted<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason as Error);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason as Error);
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}
