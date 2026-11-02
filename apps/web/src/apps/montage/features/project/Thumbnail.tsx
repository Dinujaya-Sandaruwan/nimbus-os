/**
 * An item's picture in the Project panel: a video frame or still, a
 * waveform for audio, or an icon for bins, sequences and generated items.
 */
import { Folder, Film, FileWarning, Music } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { drawPicture, drawWaveform } from '../../shared/media/draw';
import { getThumbnail } from '../../shared/media/thumbnails';
import { getPeaks } from '../../shared/media/waveform';
import type { ProjectItem } from '../../shared/model/types';
import { useDocumentTheme } from '../../shared/ui/useDocumentTheme';
import styles from './Project.module.css';

interface Props {
  item: ProjectItem;
  /** Seconds into the media to show. */
  time: number;
  width: number;
  height: number;
  offline: boolean;
}

export function Thumbnail({ item, time, width, height, offline }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  const path = item.kind === 'media' && !offline ? item.path : null;
  const audioOnly = item.kind === 'media' && !item.info.hasVideo;
  const scale = window.devicePixelRatio || 1;
  const theme = useDocumentTheme();

  useEffect(() => {
    const target = canvas.current;
    if (!path || !target) return;
    let live = true;
    if (audioOnly) {
      void getPeaks(path).then((peaks) => {
        if (!live || !peaks) return;
        drawWaveform(target, peaks);
        setDrawn(true);
      });
    } else {
      void getThumbnail(path, time, Math.round(width * scale)).then((picture) => {
        if (!live || !picture) return;
        drawPicture(target, picture);
        setDrawn(true);
      });
    }
    return () => {
      live = false;
    };
  }, [path, audioOnly, time, width, scale, theme]);

  let icon = null;
  if (offline) icon = <FileWarning size={Math.min(28, height / 2)} />;
  else if (item.kind === 'bin') icon = <Folder size={Math.min(40, height / 2)} />;
  else if (item.kind === 'sequence') icon = <Film size={Math.min(32, height / 2)} />;
  else if (audioOnly && !drawn) icon = <Music size={Math.min(28, height / 2)} />;

  return (
    <div
      className={styles.thumbnail}
      data-kind={item.kind}
      data-audio={audioOnly || undefined}
      data-offline={offline || undefined}
      style={{
        width,
        height,
        background: item.kind === 'generated' ? item.color : undefined,
      }}
    >
      {path && (
        <canvas
          ref={canvas}
          className={styles.picture}
          width={Math.round(width * scale)}
          height={Math.round(height * scale)}
        />
      )}
      {icon && <span className={styles.thumbnailIcon}>{icon}</span>}
      {offline && <span className={styles.offlineText}>Media Offline</span>}
    </div>
  );
}
