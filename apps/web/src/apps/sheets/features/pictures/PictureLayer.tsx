import { Maximize, Trash2 } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';

import type { PaneGeometry } from '../../shared/grid/contracts';
import {
  dragRect,
  HANDLES,
  inPane,
  paneRect,
  sheetRect,
  SLOP,
  type Handle,
} from '../../shared/grid/floating';
import type { PixelRect } from '../../shared/model/anchor';
import type { SheetPicture } from '../../shared/model/pictures';
import { useSheets, useSheetsStore } from '../../shared/store/store';
import {
  deletePicture,
  deselectPicture,
  movePicture,
  nudgePicture,
  resetPictureSize,
  selectPicture,
} from './commands';
import styles from './PictureLayer.module.css';
import { pictureUrl } from './pictureUrl';

interface Drag {
  handle: Handle | 'move';
  pointer: { x: number; y: number };
  start: PixelRect;
  moved: boolean;
}

/** One picture over the cells: a click picks it, a drag moves or sizes it. */
function SheetPictureFrame({ pane, picture }: { pane: PaneGeometry; picture: SheetPicture }) {
  const store = useSheetsStore();
  const active = useSheets(
    (state) => state.drawing?.sheetId === pane.sheet.id && state.drawing.id === picture.id,
  );
  const [drag, setDrag] = useState<Drag | null>(null);
  const [live, setLive] = useState<PixelRect | null>(null);
  const [broken, setBroken] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const image = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (active && !frame.current?.contains(document.activeElement))
      frame.current?.focus({ preventScroll: true });
  }, [active]);

  const rect = paneRect(pane, picture.anchor);
  const box = live ?? rect;
  if (!live && !inPane(pane, rect)) return null;

  const begin = (event: PointerEvent<HTMLElement>, handle: Handle | 'move') => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ handle, pointer: { x: event.clientX, y: event.clientY }, start: rect, moved: false });
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!drag) return;
    const dx = event.clientX - drag.pointer.x;
    const dy = event.clientY - drag.pointer.y;
    if (!drag.moved && Math.hypot(dx, dy) < SLOP) return;
    if (!drag.moved) setDrag({ ...drag, moved: true });
    // Corners keep the picture's proportions, as Excel's do; the edges stretch it.
    setLive(dragRect(drag.start, drag.handle, dx, dy, true));
  };
  const onPointerUp = () => {
    if (drag?.moved && live) movePicture(store, picture.id, sheetRect(pane, live));
    setDrag(null);
    setLive(null);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      deletePicture(store, picture.id);
    } else if (event.key.startsWith('Arrow')) {
      event.preventDefault();
      const step = event.shiftKey ? 10 : 1;
      const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
      const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
      nudgePicture(store, picture.id, dx, dy);
    }
  };
  const onContextMenu = (event: MouseEvent) => {
    event.preventDefault();
    selectPicture(store, picture.id);
    const own = image.current;
    openContextMenu(event, [
      {
        label: 'Reset Size',
        icon: <Maximize size={14} />,
        disabled: !own?.naturalWidth,
        onSelect: () =>
          own && resetPictureSize(store, picture.id, own.naturalWidth, own.naturalHeight),
      },
      { type: 'separator' },
      {
        label: 'Delete',
        icon: <Trash2 size={14} />,
        onSelect: () => deletePicture(store, picture.id),
      },
    ]);
  };

  return (
    <div
      ref={frame}
      className={styles.frame}
      data-active={active || undefined}
      data-dragging={drag?.moved || undefined}
      style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
      tabIndex={0}
      role="img"
      aria-label={picture.description ?? picture.name}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        selectPicture(store, picture.id);
        frame.current?.focus({ preventScroll: true });
        begin(event, 'move');
      }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onContextMenu={onContextMenu}
    >
      {broken ? (
        <div className={styles.broken}>{picture.name}</div>
      ) : (
        <img
          ref={image}
          className={styles.image}
          src={pictureUrl(picture)}
          alt=""
          draggable={false}
          onError={() => setBroken(true)}
        />
      )}
      {active &&
        HANDLES.map((handle) => (
          <div
            key={handle}
            className={styles.handle}
            data-handle={handle}
            aria-hidden
            onPointerDown={(event) => {
              event.stopPropagation();
              begin(event, handle);
            }}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
          />
        ))}
    </div>
  );
}

/** The sheet's pictures, floating over the cells of a pane. A GridOverlay: the app hands it to the grid. */
export function PictureLayer({ pane }: { pane: PaneGeometry }) {
  const store = useSheetsStore();
  // The pictures change on the sheet in place; the revision says they have.
  useSheets((state) => state.revision);
  const pictures = pane.sheet.pictures ?? [];
  if (pictures.length === 0) return null;
  return (
    <div
      className={styles.layer}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (!event.ctrlKey && !event.metaKey) event.stopPropagation();
        if (event.key === 'Escape') deselectPicture(store);
      }}
    >
      {pictures.map((picture) => (
        <SheetPictureFrame key={picture.id} pane={pane} picture={picture} />
      ))}
    </div>
  );
}
