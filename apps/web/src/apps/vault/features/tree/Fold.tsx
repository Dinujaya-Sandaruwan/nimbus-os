import { useState, type AnimationEvent, type CSSProperties, type ReactNode } from 'react';

import styles from './FileTree.module.css';

type Phase = 'closed' | 'opening' | 'open' | 'closing';

/** Whether a fold would be seen to run; without that, nothing would ever say it had finished. */
function animates(): boolean {
  return (
    'matchMedia' in window && window.matchMedia('(prefers-reduced-motion: no-preference)').matches
  );
}

interface FoldProps {
  open: boolean;
  style?: CSSProperties;
  /** Not drawn at all while closed, as a big vault has a lot of closed folders. */
  children: () => ReactNode;
}

/** A folder's rows, which slide open and shut, and don't move at all if motion's unwanted. */
export function Fold({ open, style, children }: FoldProps) {
  const [phase, setPhase] = useState<Phase>(open ? 'open' : 'closed');
  if (open && (phase === 'closed' || phase === 'closing')) {
    setPhase(animates() ? 'opening' : 'open');
  } else if (!open && (phase === 'open' || phase === 'opening')) {
    setPhase(animates() ? 'closing' : 'closed');
  }
  if (phase === 'closed') return null;
  // A row's own animation passes through here too. There's no cancel to catch: React has no
  // prop for it, and a panel hidden part way through runs the fold again when it's shown.
  const finish = (event: AnimationEvent<HTMLElement>) => {
    if (event.target === event.currentTarget) setPhase(open ? 'open' : 'closed');
  };
  return (
    <div
      role="group"
      className={`${styles.group} ${phase === 'opening' ? styles.opening : ''} ${phase === 'closing' ? styles.closing : ''}`}
      style={style}
      inert={phase === 'closing'}
      onAnimationEnd={finish}
    >
      <div className={styles.groupRows}>{children()}</div>
    </div>
  );
}
