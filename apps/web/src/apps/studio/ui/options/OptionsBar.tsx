/**
 * The bar under the title bar with the active tool's options, and a
 * button that puts them back as they started. While Free Transform runs
 * it says what to do instead, with the way out of it.
 */
import { Check, RotateCcw, X } from 'lucide-react';

import { runHeavy } from '../../commands/busy';
import { useStudio } from '../../state/store';
import { TOOLS } from '../../state/tools';
import { cancelTransform, commitTransform } from '../../tools/transform';
import type { ToolApi } from '../../tools/types';
import { Spinner } from '../Spinner';
import { TOOL_ICONS } from '../tool-icons';
import { resetToolSettings, settingsKeyOf } from './option-keys';
import styles from './OptionsBar.module.css';
import { ToolOptions } from './ToolOptions';

function TransformOptions({ api }: { api: ToolApi }) {
  const busy = useStudio((s) => s.busy !== null);
  return (
    <>
      <span className={styles.hint}>Drag a handle to resize, or outside the box to rotate</span>
      <span className={styles.trailing}>
        <button
          type="button"
          className={styles.action}
          aria-label="Cancel transform"
          title="Cancel transform (Esc)"
          disabled={busy}
          onClick={() => cancelTransform(api)}
        >
          <X size={15} />
        </button>
        <button
          type="button"
          className={styles.action}
          aria-label="Apply transform"
          title="Apply transform (Enter)"
          disabled={busy}
          onClick={() => runHeavy(api.store, 'Applying transform', () => commitTransform(api))}
        >
          {busy ? <Spinner /> : <Check size={15} />}
        </button>
      </span>
    </>
  );
}

export function OptionsBar({ api }: { api: ToolApi }) {
  const tool = useStudio((s) => s.tool);
  const transforming = useStudio((s) => s.interaction?.kind === 'transform');
  const setSettings = useStudio((s) => s.setSettings);
  const Icon = TOOL_ICONS[tool];
  const name = TOOLS[tool].name;
  return (
    <div className={styles.bar} role="toolbar" aria-label={`${name} options`}>
      <span className={styles.tool} title={name}>
        <Icon size={16} />
        <button
          type="button"
          className={styles.reset}
          aria-label={`Reset ${name} options`}
          title="Reset tool options"
          disabled={!settingsKeyOf(tool)}
          onClick={() => resetToolSettings(tool, setSettings)}
        >
          <RotateCcw size={11} />
        </button>
      </span>
      <span className={styles.divider} aria-hidden />
      {transforming ? <TransformOptions api={api} /> : <ToolOptions api={api} tool={tool} />}
    </div>
  );
}
