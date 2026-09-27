/**
 * Every tool, by id.
 */
import type { Studio } from '../state/store';
import type { ToolId } from '../state/tools';
import { cropTool } from './crop';
import { FILL_TOOLS } from './fill';
import { moveTool } from './move';
import { eyedropper, hand, zoom } from './navigate';
import { PAINT_TOOLS } from './paint';
import { SELECT_TOOLS } from './select';
import { shapeTool } from './shape';
import { textTool } from './text';
import { transformTool } from './transform';
import type { Tool } from './types';

const IDLE: Tool = { down: () => null };

const TOOL_HANDLERS: Partial<Record<ToolId, Tool>> = {
  ...PAINT_TOOLS,
  ...SELECT_TOOLS,
  ...FILL_TOOLS,
  crop: cropTool,
  shape: shapeTool,
  text: textTool,
  move: moveTool,
  hand,
  zoom,
  eyedropper,
};

export function toolFor(id: ToolId): Tool {
  return TOOL_HANDLERS[id] ?? IDLE;
}

/** The tool that gets pointer events now: Free Transform takes over while it runs. */
export function activeTool(state: Pick<Studio, 'tool' | 'interaction'>): Tool {
  if (state.interaction?.kind === 'transform') return transformTool;
  return toolFor(state.tool);
}
