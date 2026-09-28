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
  Circle,
  Hand,
  MousePointer2,
  MoveHorizontal,
  PenTool,
  RectangleHorizontal,
  Scissors,
  SquareSplitHorizontal,
  Type,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react';

import { useMontage, useMontageStore } from '../../shared/store/store';
import { toolKey, TOOLS, type ToolId } from '../../shared/store/tools';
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
  rectangle: RectangleHorizontal,
  ellipse: Circle,
};

export function ToolsPanel() {
  const store = useMontageStore();
  const current = useMontage((s) => s.tool);
  return (
    <div className={styles.panel} role="toolbar" aria-label="Tools" aria-orientation="vertical">
      {TOOLS.map((tool) => {
        const Icon = ICONS[tool.id];
        const key = toolKey(tool);
        return (
          <button
            key={tool.id}
            type="button"
            className={styles.tool}
            aria-label={tool.name}
            aria-pressed={current === tool.id}
            title={key ? `${tool.name} (${key})` : tool.name}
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
