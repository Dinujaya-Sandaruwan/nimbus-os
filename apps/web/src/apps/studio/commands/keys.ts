/**
 * Single keys and shortcuts that aren't menu commands: picking tools,
 * brush size, colours, and Enter/Escape for what a tool is doing.
 */
import type { StudioStore } from '../state/store';
import { sizeKey, TOOLS, type ToolId } from '../state/tools';
import { activeTool } from '../tools';
import type { ToolApi } from '../tools/types';
import { runHeavy } from './busy';

const ALL_TOOLS = Object.values(TOOLS);

/** The last tool picked for each letter, so the letter brings it back. */
const lastForKey = new WeakMap<StudioStore, Record<string, ToolId>>();

function pickByLetter(api: ToolApi, letter: string, cycle: boolean): boolean {
  const matches = ALL_TOOLS.filter((t) => t.key === letter);
  if (matches.length === 0) return false;
  const { store } = api;
  const state = store.getState();
  const remembered = lastForKey.get(store) ?? {};
  let next: ToolId;
  const index = matches.findIndex((t) => t.id === state.tool);
  if (cycle && index >= 0) next = matches[(index + 1) % matches.length]?.id ?? state.tool;
  else next = remembered[letter] ?? matches[0]?.id ?? state.tool;
  lastForKey.set(store, { ...remembered, [letter]: next });
  if (next !== state.tool) {
    activeTool(state).deactivate?.(api);
    state.setTool(next);
  }
  return true;
}

/** [ and ] change the brush size; with Shift, its hardness. */
function resize(api: ToolApi, grow: boolean, hardness: boolean): boolean {
  const state = api.store.getState();
  const key = sizeKey(state.tool);
  if (!key) return false;
  const current = state.settings[key];
  if (hardness) {
    const next = Math.min(1, Math.max(0, current.hardness + (grow ? 0.25 : -0.25)));
    state.setSettings(key, { hardness: next });
    return true;
  }
  const size = current.size;
  const step = size < 10 ? 1 : size < 50 ? 5 : size < 100 ? 10 : size < 300 ? 25 : 50;
  state.setSettings(key, { size: Math.min(2500, Math.max(1, size + (grow ? step : -step))) });
  return true;
}

/** Number keys set the painting opacity: 1 is 10%, 0 is 100%. */
function opacity(api: ToolApi, digit: number): boolean {
  const state = api.store.getState();
  const value = digit === 0 ? 1 : digit / 10;
  const tool = state.tool;
  if (tool === 'brush' || tool === 'pencil' || tool === 'eraser' || tool === 'clone') {
    state.setSettings(tool, { opacity: value });
  } else if (tool === 'bucket' || tool === 'gradient') {
    state.setSettings(tool, { opacity: value });
  } else {
    return false;
  }
  return true;
}

/** Handles a key press on the canvas; true when it was used. */
export function handleToolKey(api: ToolApi, event: KeyboardEvent): boolean {
  const state = api.store.getState();
  const tool = activeTool(state);
  if (tool.key?.(api, event)) return true;
  if (event.key === 'Enter' && tool.commit) {
    const { commit } = tool;
    if (state.interaction?.kind === 'transform') {
      runHeavy(api.store, 'Applying transform', () => commit(api));
    } else commit(api);
    return true;
  }
  if (event.key === 'Escape') {
    if (tool.cancel) tool.cancel(api);
    else if (state.interaction) state.setInteraction(null);
    else return false;
    return true;
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  if (event.code === 'BracketLeft' || event.code === 'BracketRight') {
    return resize(api, event.code === 'BracketRight', event.shiftKey);
  }
  if (/^Digit\d$/.test(event.code) && !event.shiftKey) {
    return opacity(api, Number(event.code.slice(5)));
  }
  if (!/^Key[A-Z]$/.test(event.code)) return false;
  const letter = event.code.slice(3);
  if (letter === 'X' && !event.shiftKey) {
    state.swapColors();
    return true;
  }
  if (letter === 'D' && !event.shiftKey) {
    state.resetColors();
    return true;
  }
  return pickByLetter(api, letter, event.shiftKey);
}
