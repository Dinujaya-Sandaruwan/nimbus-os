import { Component, type ErrorInfo, type ReactNode, useState } from 'react';

import { dismissPreboot } from './bootFailure';
import { resetSavedState } from './resetSavedState';

type Pending = 'restart' | 'reset' | null;

function CrashScreen({ error }: { error: Error }) {
  const [pending, setPending] = useState<Pending>(null);
  return (
    <div className="boot-screen" role="alert">
      <h1 className="boot-title">Nimbus ran into a problem</h1>
      <p className="boot-text">
        Restarting usually clears it. If it comes back, resetting forgets your desktop settings and
        icon positions, which can be what&apos;s stuck. Your files stay as they are.
      </p>
      <div className="boot-buttons">
        <button
          type="button"
          className={pending === 'reset' ? 'boot-button is-pending' : 'boot-button'}
          disabled={pending !== null}
          onClick={() => {
            setPending('reset');
            void resetSavedState();
          }}
        >
          Reset settings and restart
        </button>
        <button
          type="button"
          className={
            pending === 'restart'
              ? 'boot-button boot-button-primary is-pending'
              : 'boot-button boot-button-primary'
          }
          disabled={pending !== null}
          onClick={() => {
            setPending('restart');
            window.location.reload();
          }}
        >
          Restart Nimbus
        </button>
      </div>
      <details className="boot-details">
        <summary>Details</summary>
        <pre>{error.message}</pre>
      </details>
    </div>
  );
}

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * The last line of defence: a crash in the desktop itself, which no window's
 * own boundary can catch, shows a way back instead of leaving a blank page.
 */
export class RootBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    dismissPreboot();
    console.error('The desktop crashed', error, info.componentStack);
  }

  override render(): ReactNode {
    const { error } = this.state;
    return error ? <CrashScreen error={error} /> : this.props.children;
  }
}
