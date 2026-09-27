/**
 * The bar under the title bar with the active tool's options, and a
 * button that puts them back as they started.
 */
import { RotateCcw } from 'lucide-react';

import { useStudio } from '../../state/store';
import { TOOLS } from '../../state/tools';
import type { ToolApi } from '../../tools/types';
import { TOOL_ICONS } from '../tool-icons';
import { resetToolSettings, settingsKeyOf } from './option-keys';
import styles from './OptionsBar.module.css';
import { ToolOptions } from './ToolOptions';

export function OptionsBar({ api }: { api: ToolApi }) {
  const tool = useStudio((s) => s.tool);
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
      <ToolOptions api={api} tool={tool} />
    </div>
  );
}
