/**
 * Along the bottom: zoom, document size, where the pointer is, and the
 * latest message from a tool or command.
 */
import { useEffect, useState } from 'react';

import { useStudio } from '../state/store';
import { clampZoom, formatZoom } from '../state/view';
import { Spinner } from './Spinner';
import styles from './Workspace.module.css';

const MESSAGE_TIME = 4000;

function ZoomField({ onZoom }: { onZoom: (zoom: number) => void }) {
  const zoom = useStudio((s) => s.view.zoom);
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      className={styles.zoomField}
      aria-label="Zoom"
      value={text ?? formatZoom(zoom)}
      onFocus={(event) => {
        setText(formatZoom(zoom));
        event.currentTarget.select();
      }}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => setText(null)}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') {
          const value = Number.parseFloat(text ?? '');
          if (Number.isFinite(value) && value > 0) onZoom(clampZoom(value / 100));
          event.currentTarget.blur();
        } else if (event.key === 'Escape') {
          event.currentTarget.blur();
        }
      }}
    />
  );
}

export function StatusBar({ onZoom }: { onZoom: (zoom: number) => void }) {
  const width = useStudio((s) => s.doc.width);
  const height = useStudio((s) => s.doc.height);
  const resolution = useStudio((s) => s.doc.resolution);
  const pointer = useStudio((s) => s.pointer);
  const status = useStudio((s) => s.status);
  const setStatus = useStudio((s) => s.setStatus);

  useEffect(() => {
    if (!status || status.endsWith('…')) return;
    const timer = setTimeout(() => setStatus(null), MESSAGE_TIME);
    return () => clearTimeout(timer);
  }, [status, setStatus]);

  const inside =
    pointer && pointer.x >= 0 && pointer.y >= 0 && pointer.x < width && pointer.y < height;
  return (
    <div className={styles.status}>
      <ZoomField onZoom={onZoom} />
      <span className={styles.statusItem}>
        {width} × {height} px · {resolution} ppi
      </span>
      {inside && (
        <span className={styles.statusItem}>
          X {Math.floor(pointer.x)} · Y {Math.floor(pointer.y)}
        </span>
      )}
      <span className={styles.message} role="status">
        {status?.endsWith('…') && <Spinner />} {status}
      </span>
    </div>
  );
}
