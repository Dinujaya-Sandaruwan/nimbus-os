/** The timeline tools, as in Premiere's Tools panel. */
export type ToolId =
  | 'selection'
  | 'track-select-forward'
  | 'track-select-backward'
  | 'ripple'
  | 'rolling'
  | 'rate-stretch'
  | 'razor'
  | 'slip'
  | 'slide'
  | 'pen'
  | 'hand'
  | 'zoom'
  | 'type';

export interface ToolInfo {
  id: ToolId;
  name: string;
  /** The key that picks it, as Premiere binds it. */
  key: string;
  shift?: boolean;
}

export const TOOLS: ToolInfo[] = [
  { id: 'selection', name: 'Selection Tool', key: 'v' },
  { id: 'track-select-forward', name: 'Track Select Forward Tool', key: 'a' },
  { id: 'track-select-backward', name: 'Track Select Backward Tool', key: 'a', shift: true },
  { id: 'ripple', name: 'Ripple Edit Tool', key: 'b' },
  { id: 'rolling', name: 'Rolling Edit Tool', key: 'n' },
  { id: 'rate-stretch', name: 'Rate Stretch Tool', key: 'r' },
  { id: 'razor', name: 'Razor Tool', key: 'c' },
  { id: 'slip', name: 'Slip Tool', key: 'y' },
  { id: 'slide', name: 'Slide Tool', key: 'u' },
  { id: 'pen', name: 'Pen Tool', key: 'p' },
  { id: 'hand', name: 'Hand Tool', key: 'h' },
  { id: 'zoom', name: 'Zoom Tool', key: 'z' },
  { id: 'type', name: 'Type Tool', key: 't' },
];

export function toolInfo(id: ToolId): ToolInfo {
  const info = TOOLS.find((t) => t.id === id);
  if (!info) throw new Error(`Unknown tool ${id}`);
  return info;
}
