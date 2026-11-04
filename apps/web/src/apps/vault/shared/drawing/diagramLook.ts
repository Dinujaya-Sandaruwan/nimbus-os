import type { MermaidConfig } from 'mermaid';

/**
 * How Mermaid's pictures are made to sit on a page of notes: quiet neutrals, thin lines and
 * ordinary text sizes, rather than its own look. These are plain values and not the desktop's
 * tokens because Mermaid works out shades from them, and it can't read a CSS variable.
 */

/**
 * The first colours of a chart. They're the graph's eight: every pair stays apart in normal
 * vision and in red-green colour blindness, and each reads on both the light and dark page.
 */
const SERIES = [
  '#30aff8',
  '#a7611b',
  '#249c74',
  '#ad215f',
  '#b3a90f',
  '#2e64a6',
  '#f070be',
  '#9867e1',
];
/** Past eight, slices can only be told apart by their labels anyway. */
const MORE_SERIES = ['#8a8f98', '#6c7079', '#a6aab3', '#565a63'];

const numbered = (name: string, colours: readonly string[]) =>
  Object.fromEntries(colours.map((colour, at) => [`${name}${String(at)}`, colour]));

function themeOf(dark: boolean) {
  const page = dark ? '#1c1d22' : '#f6f7fb';
  const raised = dark ? '#26272e' : '#ffffff';
  const sunken = dark ? '#16171b' : '#eceef4';
  const text = dark ? '#e4e5e8' : '#2c2e35';
  const soft = dark ? '#a4a7af' : '#6a6d76';
  const line = dark ? '#7d818b' : '#8f939d';
  const edge = dark ? '#494c56' : '#c8cbd4';
  const barText = dark ? '#16171b' : '#ffffff';
  const [bar = '', done = ''] = dark ? ['#7fa6e8', '#5c6270'] : ['#4f79c4', '#a9adb7'];
  const crit = dark ? '#ea7d8e' : '#c8455c';

  return {
    darkMode: dark,
    background: page,
    dropShadow: 'none',
    useGradient: false,
    fontFamily: "'Inter Variable', Inter, system-ui, sans-serif",
    fontSize: '14px',

    primaryColor: raised,
    primaryBorderColor: edge,
    primaryTextColor: text,
    secondaryColor: sunken,
    secondaryBorderColor: edge,
    secondaryTextColor: text,
    tertiaryColor: sunken,
    tertiaryBorderColor: edge,
    tertiaryTextColor: text,
    textColor: text,
    titleColor: text,
    lineColor: line,
    mainBkg: raised,
    nodeBorder: edge,
    nodeTextColor: text,
    clusterBkg: sunken,
    clusterBorder: edge,
    // The page's own colour, so a label breaks its line without a box showing.
    edgeLabelBackground: page,

    actorBkg: raised,
    actorBorder: edge,
    actorTextColor: text,
    actorLineColor: edge,
    signalColor: line,
    signalTextColor: text,
    labelBoxBkgColor: sunken,
    labelBoxBorderColor: edge,
    labelTextColor: text,
    loopTextColor: soft,
    noteBkgColor: sunken,
    noteBorderColor: edge,
    noteTextColor: text,
    activationBkgColor: sunken,
    activationBorderColor: edge,

    sectionBkgColor: sunken,
    altSectionBkgColor: page,
    sectionBkgColor2: sunken,
    gridColor: edge,
    taskBkgColor: bar,
    taskBorderColor: bar,
    taskTextColor: barText,
    taskTextLightColor: barText,
    taskTextDarkColor: text,
    taskTextOutsideColor: text,
    taskTextClickableColor: text,
    activeTaskBkgColor: bar,
    activeTaskBorderColor: text,
    doneTaskBkgColor: done,
    doneTaskBorderColor: done,
    critBkgColor: crit,
    critBorderColor: crit,
    todayLineColor: crit,

    // Slices take the series' colours and a line of the page's, so they look cut apart.
    ...Object.fromEntries(
      [...SERIES, ...MORE_SERIES].map((colour, at) => [`pie${String(at + 1)}`, colour]),
    ),
    pieStrokeColor: page,
    pieStrokeWidth: '1.5px',
    pieOuterStrokeColor: page,
    pieOuterStrokeWidth: '0',
    pieOpacity: '1',
    pieTitleTextSize: '15px',
    pieTitleTextColor: text,
    pieSectionTextSize: '13px',
    pieSectionTextColor: '#ffffff',
    pieLegendTextSize: '13px',
    pieLegendTextColor: text,

    ...numbered('cScale', [...SERIES, ...MORE_SERIES]),
    ...numbered('git', SERIES),
    ...numbered(
      'gitBranchLabel',
      SERIES.map(() => '#ffffff'),
    ),
    gitInv0: page,
    commitLabelColor: text,
    commitLabelBackground: sunken,
    tagLabelColor: text,
    tagLabelBackground: sunken,
    tagLabelBorder: edge,

    quadrant1Fill: sunken,
    quadrant2Fill: page,
    quadrant3Fill: sunken,
    quadrant4Fill: page,
    quadrant1TextFill: soft,
    quadrant2TextFill: soft,
    quadrant3TextFill: soft,
    quadrant4TextFill: soft,
    quadrantPointFill: SERIES[0],
    quadrantPointTextFill: text,
    quadrantXAxisTextFill: text,
    quadrantYAxisTextFill: text,
    quadrantTitleFill: text,
    quadrantInternalBorderStrokeFill: edge,
    quadrantExternalBorderStrokeFill: edge,

    xyChart: {
      backgroundColor: page,
      titleColor: text,
      xAxisLabelColor: soft,
      xAxisTitleColor: soft,
      xAxisTickColor: edge,
      xAxisLineColor: edge,
      yAxisLabelColor: soft,
      yAxisTitleColor: soft,
      yAxisTickColor: edge,
      yAxisLineColor: edge,
      plotColorPalette: SERIES.join(','),
    },
  };
}

/** What Mermaid doesn't let a theme set: thin lines, the Gantt's grid, the percentages on a slice. */
const LOOK_CSS = `
  .node rect, .node circle, .node ellipse, .node polygon, .node path,
  .cluster rect, .actor, .note, rect.task { stroke-width: 1px; }
  .flowchart-link, .messageLine0, .messageLine1, .relation { stroke-width: 1px; }
  .grid .tick line { stroke: inherit; }
  .slice { paint-order: stroke; stroke: rgb(0 0 0 / 0.5); stroke-width: 2.5px; stroke-linejoin: round; }
`;

/** A diagram keeps the size it's drawn at, however narrow the page: too wide, and it scrolls. */
const KEEP_SIZE = { useMaxWidth: false };

/** The width a Gantt chart gets. Mermaid would stretch it to the whole desktop's. */
const GANTT_WIDTH = 760;

/** Everything Vault sets on Mermaid for this theme, safety aside. */
export function diagramLook(dark: boolean): MermaidConfig {
  return {
    theme: 'base',
    look: 'classic',
    themeVariables: themeOf(dark),
    themeCSS: LOOK_CSS,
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
