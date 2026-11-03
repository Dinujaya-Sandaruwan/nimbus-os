import { startTransition, useEffect, useState } from 'react';

import { cachedHighlight, canHighlight, highlightCode, type Segment } from './highlight';

interface Coloured {
  code: string;
  language: string;
  segments: Segment[];
}

/**
 * The coloured runs of a block once they're ready, null until then. Leave
 * `enabled` off while the block is far off screen and it costs nothing.
 */
export function useHighlight(code: string, language: string, enabled: boolean): Segment[] | null {
  const [coloured, setColoured] = useState<Coloured | null>(null);
  const current = coloured?.code === code && coloured.language === language;
  const segments = current ? coloured.segments : cachedHighlight(code, language);
  const needed = enabled && !segments && canHighlight(code, language);

  useEffect(() => {
    if (!needed) return;
    const stop = new AbortController();
    void highlightCode(code, language, stop.signal).then((result) => {
      if (!result || stop.signal.aborted) return;
      // Plain text is already showing, so colours never need to beat a keystroke.
      startTransition(() => setColoured({ code, language, segments: result }));
    });
    return () => stop.abort();
  }, [needed, code, language]);

  return segments;
}
