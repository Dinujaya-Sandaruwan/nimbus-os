/**
 * Every tool, by id.
 */
import type { Studio } from '../state/store';
import type { ToolId } from '../state/tools';
import { eyedropper, hand, zoom } from './navigate';
import { PAINT_TOOLS } from './paint';
import { SELECT_TOOLS } from './select';
import type { Tool } from './types';

const IDLE: Tool = { down: () => null };

const TOOL_HANDLERS: Partial<Record<ToolId, Tool>> = {
  ...PAINT_TOOLS,
  ...SELECT_TOOLS,
  hand,
  zoom,
  eyedropper,
};

export function toolFor(id: ToolId): Tool {
  return TOOL_HANDLERS[id] ?? IDLE;
}

/** The tool that gets pointer events now. */
export function activeTool(state: Pick<Studio, 'tool'>): Tool {
  return toolFor(state.tool);
}
