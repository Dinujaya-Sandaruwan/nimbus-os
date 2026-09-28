/**
 * Creative › Look: None, a built-in look, or a .cube file browsed for in
 * Files. A browsed look is copied into the clip, so it keeps grading if
 * the file moves; its name stays in the list while it's chosen.
 */
import { useWindow } from '@/shell/window/WindowContext';
import { showDialog } from '@/stores/dialogs';
import { showOpenDialog } from '@/stores/file-dialogs';
import { fs } from '@/system/fs';
import { basename } from '@/system/fs/paths';
import { encodeLut, lutName, parseCube } from '../../shared/effects/video/cube';
import type { ParamValue } from '../../shared/model/types';
import styles from './LumetriColor.module.css';
import { builtInLooks } from './looks';

interface Props {
  value: ParamValue;
  onSet: (value: string) => void;
}

const BROWSE = 'browse';
const CURRENT = 'current';

export function LookField({ value, onSet }: Props) {
  const { id: windowId } = useWindow();
  const look = typeof value === 'string' ? value : '';
  const looks = builtInLooks();
  const builtIn = looks.findIndex((l) => l.look === look);
  const chosen = !look ? '' : builtIn >= 0 ? String(builtIn) : CURRENT;

  const browse = async () => {
    const path = await showOpenDialog({
      windowId,
      title: 'Browse for a Look',
      accept: (entry) => entry.name.toLowerCase().endsWith('.cube'),
      acceptLabel: 'Open',
    });
    if (!path) return;
    try {
      const name = basename(path).replace(/\.cube$/i, '');
      onSet(encodeLut(parseCube(await fs.readText(path), name)));
    } catch (error) {
      await showDialog({
        title: `“${basename(path)}” can’t be used as a look`,
        message: error instanceof Error ? error.message : String(error),
        windowId,
        buttons: [{ label: 'OK', value: undefined, role: 'default' }],
      });
    }
  };

  return (
    <label className={styles.slider}>
      <span className={styles.name}>Look</span>
      <select
        className={styles.look}
        value={chosen}
        onChange={(event) => {
          const picked = event.target.value;
          if (picked === BROWSE) void browse();
          else if (picked === '') onSet('');
          else if (picked !== CURRENT) onSet(looks[Number(picked)]?.look ?? '');
        }}
      >
        <option value="">None</option>
        {looks.map((l, i) => (
          <option key={l.name} value={String(i)}>
            {l.name}
          </option>
        ))}
        {chosen === CURRENT && <option value={CURRENT}>{lutName(look) || 'Custom'}</option>}
        <option value={BROWSE}>Browse…</option>
      </select>
    </label>
  );
}
