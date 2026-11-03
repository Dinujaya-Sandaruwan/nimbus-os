import { Maximize2, Minus, Plus } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ImgHTMLAttributes,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { createPortal } from 'react-dom';

import {
  CLICK_ZOOM,
  FITTED,
  MOST_ZOOM,
  moved,
  wheelFactor,
  ZOOM_STEP,
  zoomAround,
  type Zoom,
  type ZoomRoom,
} from './zoom';
import readerStyles from './Reader.module.css';
import styles from './Lightbox.module.css';

interface LightboxProps {
  src: string;
  alt: string;
  /** Where it's drawn, so it fills the app's window rather than the whole desktop. */
  host: Element;
  onClose: () => void;
}

/** How far a press can wander and still be a click rather than a drag. */
const CLICK_SLOP = 4;
const KEY_MOVE = 60;
/** The keys and buttons zoom about the middle of the window. */
const MIDDLE = { x: 0, y: 0 };

function Lightbox({ src, alt, host, onClose }: LightboxProps) {
  const box = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLImageElement>(null);
  const [zoom, setZoom] = useState<Zoom>(FITTED);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const travelled = useRef(0);
  const zoomed = zoom.scale > 1;

  /** The picture as fitted, whatever it's zoomed to now. */
  const measure = (): ZoomRoom => ({
    picture: {
      width: picture.current?.offsetWidth ?? 0,
      height: picture.current?.offsetHeight ?? 0,
    },
    box: { width: box.current?.clientWidth ?? 0, height: box.current?.clientHeight ?? 0 },
  });

  /** A place on screen as zoom measures it, from the middle of the fitted picture. */
  const fromMiddle = (current: Zoom, clientX: number, clientY: number) => {
    const rect = picture.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: clientX - (rect.left + rect.width / 2 - current.x),
      y: clientY - (rect.top + rect.height / 2 - current.y),
    };
  };

  const measureRef = useRef(measure);
  const fromMiddleRef = useRef(fromMiddle);
  useEffect(() => {
    measureRef.current = measure;
    fromMiddleRef.current = fromMiddle;
  });

  useEffect(() => {
    box.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      const room = measureRef.current();
      const by = (factor: number) => {
        setZoom((current) => zoomAround(current, factor, MIDDLE, room));
      };
      const keys: Record<string, () => void> = {
        '+': () => by(ZOOM_STEP),
        '=': () => by(ZOOM_STEP),
        '-': () => by(1 / ZOOM_STEP),
        '0': () => setZoom(FITTED),
        ArrowLeft: () => setZoom((current) => moved(current, KEY_MOVE, 0, room)),
        ArrowRight: () => setZoom((current) => moved(current, -KEY_MOVE, 0, room)),
        ArrowUp: () => setZoom((current) => moved(current, 0, KEY_MOVE, room)),
        ArrowDown: () => setZoom((current) => moved(current, 0, -KEY_MOVE, room)),
      };
      const key = event.metaKey || event.ctrlKey || event.altKey ? undefined : keys[event.key];
      if (event.key === 'Escape') {
        // Taken before the app's own shortcuts, so Esc closes this and nothing else.
        event.preventDefault();
        event.stopPropagation();
        onClose();
      } else if (event.key === 'Tab') {
        // The keys do what its buttons do, and focus shouldn't wander off behind the picture.
        event.preventDefault();
      } else if (key) {
        event.preventDefault();
        event.stopPropagation();
        key();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  // React's own wheel listener can't stop the page behind from scrolling.
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const factor = wheelFactor(event.deltaY, event.deltaMode, event.ctrlKey);
      const room = measureRef.current();
      setZoom((current) =>
        zoomAround(
          current,
          factor,
          fromMiddleRef.current(current, event.clientX, event.clientY),
          room,
        ),
      );
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, []);

  const step = (factor: number) => {
    const room = measure();
    setZoom((current) => zoomAround(current, factor, MIDDLE, room));
  };

  const pressPicture = (event: PointerEvent<HTMLImageElement>) => {
    if (event.button !== 0) return;
    drag.current = { x: event.clientX, y: event.clientY };
    travelled.current = 0;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (zoomed) setDragging(true);
  };

  const dragPicture = (event: PointerEvent<HTMLImageElement>) => {
    const from = drag.current;
    if (!from) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    drag.current = { x: event.clientX, y: event.clientY };
    travelled.current += Math.abs(dx) + Math.abs(dy);
    const room = measure();
    setZoom((current) => moved(current, dx, dy, room));
  };

  const releasePicture = () => {
    drag.current = null;
    setDragging(false);
  };

  const clickPicture = (event: MouseEvent<HTMLImageElement>) => {
    event.stopPropagation();
    if (travelled.current > CLICK_SLOP) return;
    if (zoomed) {
      setZoom(FITTED);
      return;
    }
    const point = fromMiddle(zoom, event.clientX, event.clientY);
    setZoom(zoomAround(FITTED, CLICK_ZOOM, point, measure()));
  };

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
        <img
          ref={picture}
          className={styles.picture}
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          draggable={false}
          data-zoomed={zoomed || undefined}
          data-dragging={dragging || undefined}
          style={{ transform: `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})` }}
          onPointerDown={pressPicture}
          onPointerMove={dragPicture}
          onPointerUp={releasePicture}
          onPointerCancel={releasePicture}
          onClick={clickPicture}
        />
        {alt && (
          <figcaption className={styles.caption} data-hidden={zoomed || undefined}>
            {alt}
          </figcaption>
        )}
      </figure>
      <div
        className={styles.zoomBar}
        onClick={(event) => event.stopPropagation()}
        // The keys stay with the box.
        onMouseDown={(event) => event.preventDefault()}
      >
        <button
          type="button"
          tabIndex={-1}
          aria-label="Zoom out"
          title="Zoom out (-)"
          disabled={!zoomed}
          onClick={() => step(1 / ZOOM_STEP)}
        >
          <Minus size={14} />
        </button>
        <button
          type="button"
          tabIndex={-1}
          className={styles.zoomAmount}
          aria-label="Back to fit"
          title="Back to fit (0)"
          disabled={!zoomed}
          onClick={() => setZoom(FITTED)}
        >
          {zoomed ? `${String(Math.round(zoom.scale * 100))}%` : <Maximize2 size={13} />}
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Zoom in"
          title="Zoom in (+)"
          disabled={zoom.scale >= MOST_ZOOM}
          onClick={() => step(ZOOM_STEP)}
        >
          <Plus size={14} />
        </button>
      </div>
    </div>,
    host,
  );
}

/** An image in a note, which opens larger when clicked. */
export function ZoomableImage({ src, alt = '', ...rest }: ImgHTMLAttributes<HTMLImageElement>) {
  const [host, setHost] = useState<Element | null>(null);
  // Focus goes back to the picture on closing, which only needs showing to whoever came by key.
  const [quiet, setQuiet] = useState(false);
  const byKey = useRef(false);
  const opener = useRef<HTMLImageElement>(null);

  const open = (event: MouseEvent<HTMLImageElement>) => {
    // A picture that's also a link goes where it links to.
    if (event.currentTarget.closest('a, [data-vault-preview]')) return;
    setHost(event.currentTarget.closest('[data-vault-shell]') ?? document.body);
  };

  const close = () => {
    setHost(null);
    setQuiet(!byKey.current);
    byKey.current = false;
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
        data-quiet={quiet || undefined}
        onBlur={() => setQuiet(false)}
        onClick={open}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          byKey.current = true;
          event.currentTarget.click();
        }}
      />
      {host && src && <Lightbox src={src} alt={alt} host={host} onClose={close} />}
    </>
  );
}
