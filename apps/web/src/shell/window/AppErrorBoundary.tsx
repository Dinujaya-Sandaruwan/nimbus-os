import { Component, type ErrorInfo, type ReactNode } from 'react';

import styles from './AppErrorBoundary.module.css';

interface Props {
  /** The app's name, for the message. */
  name: string;
  /** Loads the app again; the window remounts this boundary to do so. */
  onRetry: () => void;
  onClose: () => void;
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Keeps an app that crashes, or fails to load, inside its own window: the
 * window shows what went wrong while the rest of the desktop carries on.
 */
export class AppErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`${this.props.name} crashed`, error, info.componentStack);
  }

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    const { name, onRetry, onClose } = this.props;
    return (
      <div className={styles.crash} role="alert">
        <h2 className={styles.title}>{name} quit unexpectedly</h2>
        <p className={styles.message}>The rest of Nimbus is still running.</p>
        <details className={styles.details}>
          <summary>Details</summary>
          <pre>{error.message}</pre>
        </details>
        <div className={styles.buttons}>
          <button type="button" className={styles.button} onClick={onClose}>
            Close
          </button>
          <button type="button" className={styles.button} data-role="default" onClick={onRetry}>
            Reopen
          </button>
        </div>
      </div>
    );
  }
}
