/**
 * The Tools panel: one button per timeline tool, the current one pressed.
 * Keys pick tools too (from the Sequence › Tools menu); this is the
 * pointer's way in.
 */
import {
  ArrowBigLeftDash,
  ArrowBigRightDash,
  ArrowLeftRight,
  ChevronsLeftRight,
  Columns2,
  Hand,
  MousePointer2,
  MoveHorizontal,
  PenTool,
  Scissors,
  SquareSplitHorizontal,
  Type,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react';

import { useMontage, useMontageStore } from '../../shared/store/store';
import { TOOLS, type ToolId } from '../../shared/store/tools';
import styles from './ToolsPanel.module.css';

const ICONS: Record<ToolId, LucideIcon> = {
  selection: MousePointer2,
  'track-select-forward': ArrowBigRightDash,
  'track-select-backward': ArrowBigLeftDash,
  ripple: SquareSplitHorizontal,
  rolling: Columns2,
  'rate-stretch': MoveHorizontal,
  razor: Scissors,
  slip: ArrowLeftRight,
  slide: ChevronsLeftRight,
  pen: PenTool,
  hand: Hand,
  zoom: ZoomIn,
  type: Type,
};

export function ToolsPanel() {
  const store = useMontageStore();
  const current = useMontage((s) => s.tool);
  return (
    <div className={styles.panel} role="toolbar" aria-label="Tools" aria-orientation="vertical">
      {TOOLS.map((tool) => {
        const Icon = ICONS[tool.id];
        const key = tool.shift ? `Shift+${tool.key.toUpperCase()}` : tool.key.toUpperCase();
        return (
          <button
            key={tool.id}
            type="button"
            className={styles.tool}
            aria-label={tool.name}
            aria-pressed={current === tool.id}
            title={`${tool.name} (${key})`}
            onClick={() => {
              store.getState().setTool(tool.id);
            }}
          >
            <Icon size={15} strokeWidth={1.75} />
          </button>
        );
      })}
    </div>
  );
}
