import { useEffect, useRef, useState, type ImgHTMLAttributes, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';

import readerStyles from './Reader.module.css';
import styles from './Lightbox.module.css';

interface LightboxProps {
  src: string;
  alt: string;
  /** Where it's drawn, so it fills the app's window rather than the whole desktop. */
  host: Element;
  onClose: () => void;
}

function Lightbox({ src, alt, host, onClose }: LightboxProps) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    box.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // Taken before the app's own shortcuts, so Esc closes this and nothing else.
        event.preventDefault();
        event.stopPropagation();
        onClose();
      } else if (event.key === 'Tab') {
        // Nothing in here can take focus, and it shouldn't wander off behind the picture.
        event.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return createPortal(
    <div
      ref={box}
      className={styles.lightbox}
      role="dialog"
      aria-modal="true"
      aria-label={alt || 'Image'}
      tabIndex={-1}
      onClick={(event) => {
        // The portal still bubbles through React to the note underneath.
        event.stopPropagation();
        onClose();
      }}
      onContextMenu={(event) => event.stopPropagation()}
    >
      <figure className={styles.figure}>
        <img className={styles.picture} src={src} alt={alt} referrerPolicy="no-referrer" />
        {alt && <figcaption className={styles.caption}>{alt}</figcaption>}
      </figure>
    </div>,
    host,
  );
}

/** An image in a note, which opens larger when clicked. */
export function ZoomableImage({ src, alt = '', ...rest }: ImgHTMLAttributes<HTMLImageElement>) {
  const [host, setHost] = useState<Element | null>(null);
  const opener = useRef<HTMLImageElement>(null);

  const open = (event: MouseEvent<HTMLImageElement>) => {
    // A picture that's also a link goes where it links to.
    if (event.currentTarget.closest('a, [data-vault-preview]')) return;
    setHost(event.currentTarget.closest('[data-vault-shell]') ?? document.body);
  };

  const close = () => {
    setHost(null);
    opener.current?.focus({ preventScroll: true });
  };

  return (
    <>
      <img
        {...rest}
        ref={opener}
        className={`${readerStyles.image} ${styles.zoomable}`}
        src={src}
        alt={alt}
        tabIndex={0}
        aria-haspopup="dialog"
        onClick={open}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          event.currentTarget.click();
        }}
      />
      {host && src && <Lightbox src={src} alt={alt} host={host} onClose={close} />}
    </>
  );
}
