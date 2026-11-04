import type { MermaidConfig } from 'mermaid';

/** A diagram keeps the size it's drawn at, however narrow the page: too wide, and it scrolls. */
const KEEP_SIZE = { useMaxWidth: false };

/** The width a Gantt chart gets. Mermaid would stretch it to the whole desktop's. */
const GANTT_WIDTH = 760;

/** What Vault sets on Mermaid for this theme, safety aside. */
export function diagramLook(dark: boolean): MermaidConfig {
  return {
    theme: dark ? 'dark' : 'default',
    flowchart: KEEP_SIZE,
    class: KEEP_SIZE,
    state: KEEP_SIZE,
    er: KEEP_SIZE,
    journey: KEEP_SIZE,
    timeline: KEEP_SIZE,
    gitGraph: KEEP_SIZE,
    requirement: KEEP_SIZE,
    mindmap: KEEP_SIZE,
    sankey: KEEP_SIZE,
    block: KEEP_SIZE,
    sequence: {
      ...KEEP_SIZE,
      width: 110,
      height: 38,
      actorMargin: 36,
      boxMargin: 8,
      messageMargin: 28,
      noteMargin: 8,
      mirrorActors: false,
      diagramMarginX: 8,
      diagramMarginY: 8,
      actorFontSize: 14,
      messageFontSize: 14,
      noteFontSize: 14,
    },
    gantt: {
      ...KEEP_SIZE,
      useWidth: GANTT_WIDTH,
      barHeight: 22,
      barGap: 5,
      topPadding: 42,
      fontSize: 12,
      sectionFontSize: 12,
    },
  };
}
