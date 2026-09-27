/**
 * The column of tools down the left, with the colour swatches under it.
 * Tools that share a slot show the last one used; right-click or hold a
 * slot to pick another.
 */
import { ArrowLeftRight, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { toCss } from '../engine/color';
import { useStudio } from '../state/store';
import { TOOL_GROUPS, TOOLS, type ToolId } from '../state/tools';
import { TOOL_ICONS } from './tool-icons';
import styles from './Toolbox.module.css';

function Flyout({
  tools,
  current,
  onPick,
  onClose,
}: {
  tools: ToolId[];
  current: ToolId;
  onPick: (tool: ToolId) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const away = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('keydown', escape, true);
    };
  }, [onClose]);
  return (
    <div ref={ref} className={styles.flyout} role="menu">
      {tools.map((id) => {
        const Icon = TOOL_ICONS[id];
        return (
          <button
            key={id}
            type="button"
            role="menuitemradio"
            aria-checked={id === current}
            className={styles.flyoutItem}
            onClick={() => onPick(id)}
          >
            <Icon size={15} strokeWidth={1.75} />
            <span>{TOOLS[id].name}</span>
            <kbd>{TOOLS[id].key}</kbd>
          </button>
        );
      })}
    </div>
  );
}

export function Toolbox({
  onEditColor,
}: {
  onEditColor: (target: 'foreground' | 'background') => void;
}) {
  const tool = useStudio((s) => s.tool);
  const setTool = useStudio((s) => s.setTool);
  const foreground = useStudio((s) => s.foreground);
  const background = useStudio((s) => s.background);
  const swapColors = useStudio((s) => s.swapColors);
  const resetColors = useStudio((s) => s.resetColors);
  const [shown, setShown] = useState<Record<number, ToolId>>({});
  const [open, setOpen] = useState<number | null>(null);
  const hold = useRef(0);

  // Remember the last tool of each slot, however it was picked.
  const slot = TOOL_GROUPS.findIndex((group) => group.includes(tool));
  if (slot >= 0 && shown[slot] !== tool) setShown({ ...shown, [slot]: tool });

  const pick = (id: ToolId) => {
    setTool(id);
    setOpen(null);
  };

  return (
    <div className={styles.toolbox}>
      <div className={styles.tools} role="toolbar" aria-label="Tools" aria-orientation="vertical">
        {TOOL_GROUPS.map((group, index) => {
          const id = shown[index] ?? group[0] ?? 'move';
          const Icon = TOOL_ICONS[id];
          const info = TOOLS[id];
          const many = group.length > 1;
          return (
            <div key={index} className={styles.slot}>
              <button
                type="button"
                className={styles.tool}
                aria-pressed={group.includes(tool)}
                aria-label={info.name}
                title={`${info.name} (${info.key})`}
                onPointerDown={() => {
                  if (!many) return;
                  clearTimeout(hold.current);
                  hold.current = window.setTimeout(() => setOpen(index), 450);
                }}
                onPointerUp={() => clearTimeout(hold.current)}
                onPointerLeave={() => clearTimeout(hold.current)}
                onClick={() => {
                  if (open !== index) pick(id);
                }}
                onContextMenu={(event) => {
                  event.preventDefault();
                  if (many) setOpen(index);
                }}
              >
                <Icon size={17} strokeWidth={1.75} />
                {many && <span className={styles.more} aria-hidden />}
              </button>
              {open === index && (
                <Flyout tools={group} current={tool} onPick={pick} onClose={() => setOpen(null)} />
              )}
            </div>
          );
        })}
      </div>

      <div className={styles.colors}>
        <button
          type="button"
          className={styles.background}
          style={{ background: toCss(background) }}
          aria-label="Background colour"
          title="Background colour"
          onClick={() => onEditColor('background')}
        />
        <button
          type="button"
          className={styles.foreground}
          style={{ background: toCss(foreground) }}
          aria-label="Foreground colour"
          title="Foreground colour"
          onClick={() => onEditColor('foreground')}
        />
        <button
          type="button"
          className={styles.swap}
          aria-label="Swap colours"
          title="Swap colours (X)"
          onClick={swapColors}
        >
          <ArrowLeftRight size={10} />
        </button>
        <button
          type="button"
          className={styles.reset}
          aria-label="Default colours"
          title="Default colours (D)"
          onClick={resetColors}
        >
          <RotateCcw size={9} />
        </button>
      </div>
    </div>
  );
}
