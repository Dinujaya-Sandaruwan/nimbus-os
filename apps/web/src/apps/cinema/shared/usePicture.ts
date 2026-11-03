import { useEffect, useState } from 'react';

import { pictureUrl } from './film';

/** A picture in the machine as a URL, for as long as it's showing. */
export function usePicture(path: string | null): string | null {
  const [picture, setPicture] = useState<{ path: string; url: string | null } | null>(null);

  useEffect(() => {
    if (!path) return undefined;
    const run = { cancelled: false };
    let made: string | null = null;
    void pictureUrl(path).then((url) => {
      if (run.cancelled) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      made = url;
      setPicture({ path, url });
    });
    return () => {
      run.cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [path]);

  return picture?.path === path ? picture.url : null;
}
