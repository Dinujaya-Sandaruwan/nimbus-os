/** The workspaces Montage ships with, laid out as Premiere lays them out. */
import type { PanelId } from '../../shared/panels';
import { column, frame, row, type LayoutNode } from './layout';

export type WorkspaceId =
  'editing' | 'assembly' | 'color' | 'effects' | 'audio' | 'captions-graphics';

export const WORKSPACES: { id: WorkspaceId; name: string }[] = [
  { id: 'editing', name: 'Editing' },
  { id: 'assembly', name: 'Assembly' },
  { id: 'color', name: 'Color' },
  { id: 'effects', name: 'Effects' },
  { id: 'audio', name: 'Audio' },
  { id: 'captions-graphics', name: 'Captions and Graphics' },
];

const TOOLS_WIDTH = 40;
const METERS_WIDTH = 64;

/**
 * The bottom of most workspaces: a frame of panels (usually the Project
 * panel), then Tools, the Timeline and the Audio Meters.
 */
function timelineRow(size: number, panels: PanelId[] = [], share = 30): LayoutNode {
  const left = panels.length ? [frame(panels, share)] : [];
  return row(
    [
      ...left,
      frame(['tools'], 0, TOOLS_WIDTH),
      frame(['timeline'], 100 - share),
      frame(['audio-meters'], 0, METERS_WIDTH),
    ],
    size,
  );
}

const PRESETS: Record<WorkspaceId, () => LayoutNode> = {
  editing: () =>
    column([
      row(
        [
          frame(['source', 'effect-controls', 'audio-clip-mixer', 'text'], 1),
          frame(['program'], 1),
        ],
        55,
      ),
      timelineRow(45, ['project', 'media-browser', 'effects', 'markers', 'history', 'info'], 32),
    ]),
  assembly: () =>
    row([
      frame(['project', 'media-browser', 'effects', 'history', 'info'], 40),
      column(
        [
          row([frame(['source', 'effect-controls'], 1), frame(['program'], 1)], 55),
          timelineRow(45),
        ],
        60,
      ),
    ]),
  color: () =>
    row([
      column(
        [
          row([frame(['lumetri-scopes', 'source'], 1), frame(['program'], 1)], 58),
          timelineRow(42, ['project', 'effects', 'history'], 30),
        ],
        74,
      ),
      frame(['lumetri-color', 'effect-controls'], 26),
    ]),
  effects: () =>
    row([
      column(
        [
          row([frame(['effect-controls', 'source'], 1), frame(['program'], 1)], 58),
          timelineRow(42, ['project', 'history', 'info'], 30),
        ],
        76,
      ),
      frame(['effects', 'essential-graphics'], 24),
    ]),
  audio: () =>
    row([
      column(
        [
          row(
            [frame(['audio-track-mixer', 'source', 'effect-controls'], 1), frame(['program'], 1)],
            55,
          ),
          timelineRow(45, ['project', 'effects', 'history'], 30),
        ],
        76,
      ),
      frame(['essential-sound', 'audio-clip-mixer'], 24),
    ]),
  'captions-graphics': () =>
    row([
      column(
        [
          row([frame(['text', 'source', 'effect-controls'], 1), frame(['program'], 1)], 55),
          timelineRow(45, ['project', 'effects', 'history'], 30),
        ],
        76,
      ),
      frame(['essential-graphics'], 24),
    ]),
};

/** A fresh copy of a workspace's layout. */
export function presetLayout(id: WorkspaceId): LayoutNode {
  return PRESETS[id]();
}
