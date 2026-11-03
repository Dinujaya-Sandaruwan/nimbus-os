/** Page field, position, and zoom along the foot of a PDF. */
import { MoveHorizontal, Maximize, Minus, Plus, Undo2 } from 'lucide-react';
import { useState, type Ref } from 'react';

import chrome from '../../shared/chrome.module.css';
import { Scrubber } from '../../shared/reader/Scrubber';
import type { PdfZoom } from '../../shared/types';
import { IconButton } from '../../shared/ui';

import styles from './pdf.module.css';

/** Shows the page being read; type a number and press Return to go there. */
function PageField({
  ref,
  page,
  count,
  onGo,
  onDone,
}: {
  ref: Ref<HTMLInputElement>;
  page: number;
  count: number;
  onGo: (page: number) => void;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <label className={styles.pageField}>
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        aria-label="Page number"
        spellCheck={false}
        value={draft ?? String(page)}
        style={{ width: `${String(String(count).length + 1)}ch` }}
        onFocus={(event) => {
          setDraft(String(page));
          event.target.select();
        }}
        onBlur={() => {
          setDraft(null);
        }}
        onChange={(event) => {
          setDraft(event.target.value.replace(/\D/g, ''));
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Enter') {
            const wanted = Number(draft);
            if (wanted >= 1) onGo(Math.min(count, wanted));
            onDone();
          } else if (event.key === 'Escape') onDone();
        }}
      />
      <span> / {count}</span>
    </label>
  );
}

export function PdfBottomBar({
  fieldRef: field,
  page,
  count,
  progress,
  scale,
  zoom,
  canReturn,
  tip,
  onReturn,
  onPage,
  onSeek,
  onFieldDone,
  onZoomBy,
  onFit,
}: {
  fieldRef: Ref<HTMLInputElement>;
  page: number;
  count: number;
  progress: number;
  scale: number;
  zoom: PdfZoom;
  canReturn: boolean;
  tip: (fraction: number) => string;
  onReturn: () => void;
  onPage: (page: number) => void;
  onSeek: (fraction: number) => void;
  onFieldDone: () => void;
  onZoomBy: (factor: number) => void;
  onFit: (fit: 'width' | 'page') => void;
}) {
  return (
    <>
      {canReturn && (
        <button
          type="button"
          className={chrome.returnButton}
          title="Return to where you were (⌥[)"
          onClick={onReturn}
        >
          <Undo2 size={13} />
          Return
        </button>
      )}
      <PageField ref={field} page={page} count={count} onGo={onPage} onDone={onFieldDone} />
      <Scrubber value={progress} tip={tip} onSeek={onSeek} />
      <div className={styles.zoom}>
        <IconButton
          label="Zoom out"
          onClick={() => {
            onZoomBy(1 / 1.2);
          }}
        >
          <Minus size={14} />
        </IconButton>
        <span className={styles.zoomValue}>{Math.round(scale * 100)}%</span>
        <IconButton
          label="Zoom in"
          onClick={() => {
            onZoomBy(1.2);
          }}
        >
          <Plus size={14} />
        </IconButton>
        <span className={`${chrome.toolDivider} ${styles.zoomExtra}`} />
        <span className={styles.zoomExtra}>
          <IconButton
            label="Fit width"
            active={zoom.fit === 'width'}
            onClick={() => {
              onFit('width');
            }}
          >
            <MoveHorizontal size={15} />
          </IconButton>
        </span>
        <span className={styles.zoomExtra}>
          <IconButton
            label="Fit page"
            active={zoom.fit === 'page'}
            onClick={() => {
              onFit('page');
            }}
          >
            <Maximize size={14} />
          </IconButton>
        </span>
      </div>
    </>
  );
}
