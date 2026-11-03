import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

import playerStyles from './Player.module.css';
import pictureStyles from './PictureWindow.module.css';

/** Chrome's floating window that holds a whole page, which is what lets subtitles come along. */
interface DocumentPictureInPicture {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
}

function floatingPages(): DocumentPictureInPicture | null {
  const scope = globalThis as { documentPictureInPicture?: DocumentPictureInPicture };
  return scope.documentPictureInPicture ?? null;
}

export function canFloat(): boolean {
  return floatingPages() !== null || document.pictureInPictureEnabled;
}

const LONGEST = { width: 640, height: 420 };

function sizeFor(video: HTMLVideoElement) {
  const width = video.videoWidth || 16;
  const height = video.videoHeight || 9;
  const scale = Math.min(LONGEST.width / width, LONGEST.height / height);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Gives the new page this one's look, and an element shaped like the player to hold the film. */
function furnish(page: Window, title: string): HTMLElement {
  const { document: doc } = page;
  for (const sheet of document.querySelectorAll('style, link[rel="stylesheet"]')) {
    doc.head.append(sheet.cloneNode(true));
  }
  for (const { name, value } of document.documentElement.attributes) {
    doc.documentElement.setAttribute(name, value);
  }
  doc.title = title;
  doc.body.style.margin = '0';
  doc.body.style.background = '#000';
  const host = doc.createElement('div');
  host.className = `${playerStyles.player ?? ''} ${pictureStyles.host ?? ''}`;
  doc.body.append(host);
  return host;
}

interface PictureWindow {
  /** The floating window's stand-in for the player, while there is one. */
  host: HTMLElement | null;
  toggle: () => void;
}

/**
 * Floats the film in a window of its own. The browser's plain picture in picture shows the video
 * alone, so where a floating page is possible the video moves into one, subtitles beside it.
 */
export function usePictureWindow(
  video: HTMLVideoElement | null,
  root: RefObject<HTMLElement | null>,
  title: string,
  say: (text: string) => void,
): PictureWindow {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const page = useRef<Window | null>(null);
  const asking = useRef(false);

  useEffect(
    () => () => {
      page.current?.close();
    },
    [],
  );

  // A film loaded while another is floating takes over its window.
  useEffect(() => {
    if (page.current) page.current.document.title = title;
  }, [title]);

  const toggle = useCallback(() => {
    if (!video || asking.current) return;
    if (page.current) {
      page.current.close();
      return;
    }
    const pages = floatingPages();
    if (!pages) {
      if (document.pictureInPictureElement === video) void document.exitPictureInPicture();
      else {
        void video
          .requestPictureInPicture()
          .catch(() => say('Picture in picture is not available'));
      }
      return;
    }
    asking.current = true;
    pages
      .requestWindow(sizeFor(video))
      .then((opened) => {
        const inside = furnish(opened, title);
        inside.append(video);
        page.current = opened;
        setHost(inside);
        opened.addEventListener(
          'pagehide',
          () => {
            // First child, as React left it: its later siblings are placed relative to one another.
            root.current?.prepend(video);
            page.current = null;
            setHost(null);
          },
          { once: true },
        );
      })
      .catch(() => say('Picture in picture is not available'))
      .finally(() => {
        asking.current = false;
      });
  }, [video, root, title, say]);

  return { host, toggle };
}
