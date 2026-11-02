import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';

import {
  colorHex,
  isEmptyText,
  isSlide,
  levelStyle,
  masterOf,
  promptOf,
  textContext,
  type TextContext,
} from '../model/resolve';
import type {
  BodyProps,
  Deck,
  Master,
  Para,
  Placeholder,
  Run,
  Surface,
  TextBody,
} from '../model/types';

import styles from './slide.module.css';
import { bulletTexts, paraCss, runCss } from './textStyle';

export const DEFAULT_INSETS = { l: 7.2, t: 3.6, r: 7.2, b: 3.6 };

/** The box text sits in: its insets, anchoring and wrapping. */
export function bodyCss(body: BodyProps): CSSProperties {
  const insets = body.insets ?? DEFAULT_INSETS;
  const css: CSSProperties = {
    padding: `${insets.t}px ${insets.r}px ${insets.b}px ${insets.l}px`,
    justifyContent:
      body.anchor === 'ctr' ? 'center' : body.anchor === 'b' ? 'flex-end' : 'flex-start',
  };
  if (body.wrap === false) css.whiteSpace = 'nowrap';
  if (body.vert === 'vert270') {
    css.writingMode = 'vertical-rl';
    css.transform = 'rotate(180deg)';
  } else if (body.vert && body.vert !== 'horz') {
    css.writingMode = 'vertical-rl';
  }
  return css;
}

/**
 * What shrink-on-overflow scales `inner` to inside `box`. Stepped, as
 * PowerPoint is, so a line more or less doesn't make the text creep.
 */
export function fitText(inner: HTMLElement, box: HTMLElement): number {
  inner.style.setProperty('zoom', '1');
  const room = () => {
    const css = getComputedStyle(box);
    return box.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
  };
  const available = room();
  if (available <= 0 || inner.offsetHeight <= available + 1) return 1;
  for (let scale = 0.9; scale > 0.25; scale -= 0.05) {
    inner.style.setProperty('zoom', String(scale));
    if (inner.offsetHeight <= available + 1) return Math.round(scale * 100) / 100;
  }
  return 0.25;
}

interface ParaViewProps {
  para: Para;
  context: TextContext;
  master: Master;
  first: boolean;
  bullet: string | undefined;
  number: number;
  lineReduction: number | undefined;
}

export function fieldText(run: Run, number: number): string {
  if (run.field === 'slidenum') return number > 0 ? String(number) : '‹#›';
  return run.text;
}

function RunView({ run, master, number }: { run: Run; master: Master; number: number }) {
  const parts = fieldText(run, number).split('\n');
  return (
    <span style={runCss(run, master)} {...(run.link ? { 'data-link': run.link } : {})}>
      {parts.map((part, index) => (
        <span key={index}>
          {index > 0 && <br />}
          {part}
        </span>
      ))}
    </span>
  );
}

function ParaView({ para, context, master, first, bullet, number, lineReduction }: ParaViewProps) {
  const style = levelStyle(context, para.level ?? 0);
  const { css, bullet: kind } = paraCss(para, style, master, first, lineReduction);
  const lead = para.runs[0] ?? para.end ?? {};
  const leadCss = runCss(lead, master);
  const bulletStyle = {
    ...leadCss,
    ...(css['--bullet-font'] ? { fontFamily: css['--bullet-font'] } : {}),
    ...(css['--bullet-color'] ? { color: css['--bullet-color'] } : {}),
    ...(kind?.type === 'char' && kind.size
      ? { fontSize: `${((lead.size ?? style.size ?? 18) * kind.size) / 100}px` }
      : {}),
    fontStyle: 'normal',
    fontWeight: 400,
    textDecoration: 'none',
    ...(css['--bullet-width'] === undefined ? {} : { minWidth: css['--bullet-width'] }),
  } as CSSProperties;
  const empty = para.runs.length === 0 || para.runs.every((run) => run.text === '' && !run.field);
  return (
    <p className={styles.para} style={css}>
      {bullet !== undefined && !empty && (
        <span className={styles.bullet} style={bulletStyle}>
          {bullet}
        </span>
      )}
      {empty ? (
        <span style={runCss(para.end ?? para.runs[0] ?? {}, master)}>
          <br />
        </span>
      ) : (
        para.runs.map((run, index) => (
          <RunView key={index} run={run} master={master} number={number} />
        ))
      )}
    </p>
  );
}

export function ParasView({
  paras,
  context,
  master,
  number,
  lineReduction,
}: {
  paras: readonly Para[];
  context: TextContext;
  master: Master;
  number: number;
  lineReduction?: number | undefined;
}) {
  const bullets = bulletTexts(
    paras.map((para) => {
      const level = para.level ?? 0;
      const bullet = para.bullet ?? levelStyle(context, level).bullet;
      return { level, bullet: bullet?.type === 'none' ? undefined : bullet };
    }),
  );
  return (
    <>
      {paras.map((para, index) => (
        <ParaView
          key={index}
          para={para}
          context={context}
          master={master}
          first={index === 0}
          bullet={bullets[index]}
          number={number}
          lineReduction={lineReduction}
        />
      ))}
    </>
  );
}

export interface TextViewProps {
  deck: Deck;
  surface: Surface;
  ph: Placeholder | undefined;
  text: TextBody | undefined;
  /** Shows a placeholder's "Click to add" while it's empty. */
  showPrompt: boolean;
  number: number;
  /** Table cells always grow rather than scale. */
  noFit?: boolean;
  style?: CSSProperties;
}

/** A shape's or a table cell's text, as read-only drawn text. */
export function TextView({
  deck,
  surface,
  ph,
  text,
  showPrompt,
  number,
  noFit,
  style,
}: TextViewProps) {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const master = masterOf(deck, surface);
  const context = textContext(deck, surface, ph ? { ph } : {}, text);
  const { body } = context;
  const shrink = body.autofit === 'shrink' && !noFit;

  // Fonts arriving late can overflow what fitted, so it's measured again then.
  useLayoutEffect(() => {
    if (!shrink || !box.current || !inner.current) return;
    fitText(inner.current, box.current);
    let live = true;
    void document.fonts.ready.then(() => {
      if (live && box.current && inner.current) fitText(inner.current, box.current);
    });
    return () => {
      live = false;
    };
  });

  const empty = isEmptyText(text);
  let content: ReactNode = null;
  if (empty && ph && isSlide(surface)) {
    if (showPrompt && !['dt', 'ftr', 'sldNum'].includes(ph.type)) {
      const prompt: Para = { runs: [{ text: promptOf(deck, surface, ph) }] };
      content = (
        <div className={styles.prompt}>
          <ParasView paras={[prompt]} context={context} master={master} number={number} />
        </div>
      );
    }
  } else if (text) {
    content = (
      <ParasView
        paras={text.paras}
        context={context}
        master={master}
        number={number}
        lineReduction={body.lineReduction}
      />
    );
  }
  return (
    <div ref={box} className={styles.text} style={{ ...bodyCss(body), ...style }}>
      <div ref={inner} className={styles.textInner}>
        {content}
      </div>
    </div>
  );
}

export { colorHex };
