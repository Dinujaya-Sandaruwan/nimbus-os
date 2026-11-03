/** The one reader window both book formats share: bars that fade, panels, a stage. */
import { ChevronLeft } from 'lucide-react';
import type { KeyboardEvent, PointerEvent, ReactNode, Ref } from 'react';

import { useWindow } from '@/shell/window/WindowContext';

import styles from '../chrome.module.css';
import { themeTokens, type ReaderTheme } from '../themes';

interface Props {
  theme: ReaderTheme;
  title: string;
  subtitle?: string;
  chromeShown: boolean;
  focusMode: boolean;
  onBack: () => void;
  leftTools?: ReactNode;
  rightTools?: ReactNode;
  leftPanel?: ReactNode;
  rightPanel?: ReactNode;
  bottom?: ReactNode;
  /** Takes the bottom bar's place and stays there, for something going on that must stay in reach. */
  dock?: ReactNode;
  /** A quiet note of where the reader is, showing only once the bars have gone. */
  folio?: ReactNode;
  /** Above the stage, not clipped by it: popovers and floating controls. */
  overlays?: ReactNode;
  container?: Ref<HTMLDivElement>;
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
  /** The pointer moved; `edge` is true when it's near the top or bottom. */
  onPoke?: (edge: boolean) => void;
  children: ReactNode;
}

const EDGE = 64;

export function ReaderFrame({ container, ...props }: Props) {
  const win = useWindow();
  const onBarPointer = (event: PointerEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (!target.closest('button, input, select')) win.startDrag(event);
  };
  return (
    <div
      className={styles.reader}
      style={themeTokens(props.theme)}
      data-chrome={props.chromeShown ? 'shown' : 'hidden'}
      data-focus={props.focusMode || undefined}
      ref={container}
      tabIndex={-1}
      onKeyDown={props.onKeyDown}
      onPointerMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        const y = event.clientY - box.top;
        props.onPoke?.(y < EDGE || y > box.height - EDGE);
      }}
    >
      <div className={styles.body}>
        {props.leftPanel}
        <div className={styles.stage}>{props.children}</div>
        {props.rightPanel}
      </div>
      <header
        className={styles.topBar}
        onPointerDown={onBarPointer}
        onDoubleClick={(event) => {
          if (!(event.target as HTMLElement).closest('button')) win.toggleMaximize();
        }}
      >
        <div className={styles.toolGroup}>{props.leftTools}</div>
        <div className={styles.titleBlock}>
          <div className={styles.bookTitle}>{props.title}</div>
          {props.subtitle && <div className={styles.bookSub}>{props.subtitle}</div>}
        </div>
        <div className={styles.toolGroup}>{props.rightTools}</div>
      </header>
      {props.dock ?? (props.bottom && <footer className={styles.bottomBar}>{props.bottom}</footer>)}
      {props.folio && !props.dock && <div className={styles.folio}>{props.folio}</div>}
      {/* Outside the bar, so it can stay findable after the bar has faded. */}
      <button
        type="button"
        className={styles.backButton}
        title="Back to Library (Esc)"
        onClick={props.onBack}
      >
        <ChevronLeft size={15} strokeWidth={2.25} />
        <span className={styles.backLabel}>Library</span>
      </button>
      {props.overlays}
    </div>
  );
}
