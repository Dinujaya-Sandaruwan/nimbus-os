/**
 * Typing in a shape: ProseMirror in the very spot the drawn text was, with
 * the same CSS, so text doesn't shift when it's clicked into.
 */
import { baseKeymap, splitBlockAs } from 'prosemirror-commands';
import { history, redo, redoDepth, undo, undoDepth } from 'prosemirror-history';
import { keymap } from 'prosemirror-keymap';
import { type Node as PMNode, type Schema } from 'prosemirror-model';
import { EditorState, Plugin, TextSelection, type Transaction } from 'prosemirror-state';
import { Decoration, DecorationSet, EditorView } from 'prosemirror-view';
import { useEffect, useRef, type CSSProperties } from 'react';

import { levelStyle, masterOf, textContext, type TextContext } from '../model/resolve';
import type {
  BodyProps,
  Deck,
  Master,
  Para,
  Placeholder,
  RunProps,
  Surface,
  TextBody,
} from '../model/types';
import { bodyCss, fitText } from '../render/text';
import slideStyles from '../render/slide.module.css';
import { bulletTexts, paraCss, runCss } from '../render/textStyle';
import { useSlidesApi } from '../store/store';

import { nextSize, type TextCommand, type TextFormat } from './commands';
import { createSchema, docToParas, marksOf, parasToDoc, propsOf } from './schema';
import styles from './TextEditor.module.css';

function cssText(css: CSSProperties): string {
  return Object.entries(css)
    .filter(([key, value]) => value !== undefined && !key.startsWith('--'))
    .map(([key, value]) => {
      const name = key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
      const text =
        typeof value === 'number' && !/line-height|font-weight|zoom/.test(name)
          ? `${value}px`
          : String(value);
      return `${name}:${text.replace(/"/g, "'")}`;
    })
    .join(';');
}

function paragraphDecorations(doc: PMNode, context: TextContext, master: Master): DecorationSet {
  const decorations: Decoration[] = [];
  const paras: { level: number; bullet: Para['bullet'] }[] = [];
  doc.forEach((node) => {
    const level = node.attrs.level as number;
    const bullet = (node.attrs.bullet as Para['bullet']) ?? levelStyle(context, level).bullet;
    paras.push({ level, bullet: bullet?.type === 'none' ? undefined : bullet });
  });
  const bullets = bulletTexts(paras);
  doc.forEach((node, offset, index) => {
    const attrs = node.attrs as Record<string, unknown>;
    const own: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(attrs))
      if (value !== null && key !== 'level' && key !== 'end') own[key] = value;
    const style = levelStyle(context, attrs.level as number);
    const { css, bullet } = paraCss(own, style, master, index === 0);
    const end = attrs.end as RunProps | null;
    const endCss = node.childCount === 0 && end ? runCss(end, master) : {};
    decorations.push(
      Decoration.node(offset, offset + node.nodeSize, {
        style: cssText({ ...css, ...endCss }),
        class: slideStyles.para ?? '',
      }),
    );
    const text = bullets[index];
    if (text !== undefined && bullet) {
      const first = node.firstChild;
      const lead = first ? propsOf(first.marks) : (end ?? {});
      const leadCss = runCss(lead, master);
      decorations.push(
        Decoration.widget(
          offset + 1,
          () => {
            const span = document.createElement('span');
            span.className = slideStyles.bullet ?? '';
            span.contentEditable = 'false';
            span.textContent = text;
            span.style.cssText = cssText({
              ...leadCss,
              fontStyle: 'normal',
              fontWeight: 400,
              textDecoration: 'none',
            });
            if (css['--bullet-width']) span.style.minWidth = String(css['--bullet-width']);
            if (css['--bullet-font']) span.style.fontFamily = String(css['--bullet-font']);
            if (css['--bullet-color']) span.style.color = String(css['--bullet-color']);
            return span;
          },
          { side: -1, key: `b${text}:${String(css['--bullet-width'])}:${JSON.stringify(leadCss)}` },
        ),
      );
    }
  });
  return DecorationSet.create(doc, decorations);
}

/** Runs a formatting command on the selection, the caret's next text or an empty paragraph. */
function runCommand(
  state: EditorState,
  command: TextCommand,
  schema: Schema,
  context: TextContext,
): Transaction {
  let tr = state.tr;
  const { from, to, empty, $from } = state.selection;
  const paragraphs: { node: PMNode; pos: number }[] = [];
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (node.type.name === 'paragraph') paragraphs.push({ node, pos });
    return false;
  });
  if (command.kind === 'para') {
    for (const { node, pos } of paragraphs) {
      const attrs: Record<string, unknown> = { ...node.attrs };
      for (const [key, value] of Object.entries(command.props as Record<string, unknown>))
        attrs[key] = value ?? null;
      tr = tr.setNodeMarkup(pos, undefined, attrs);
    }
    return tr;
  }
  if (command.kind === 'level') {
    for (const { node, pos } of paragraphs) {
      const level = Math.max(0, Math.min(8, (node.attrs.level as number) + command.delta));
      tr = tr.setNodeMarkup(pos, undefined, { ...node.attrs, level });
    }
    return tr;
  }
  const applyRun = (props: Record<string, unknown>) => {
    const entries = Object.entries(props);
    if (empty) {
      let marks = state.storedMarks ?? $from.marks();
      for (const [name, value] of entries) {
        const type = schema.marks[name];
        if (!type) continue;
        marks = type.removeFromSet(marks);
        if (value !== undefined) marks = type.create({ value }).addToSet(marks);
      }
      tr = tr.setStoredMarks([...marks]);
      if ($from.parent.childCount === 0) {
        const end: Record<string, unknown> = {
          ...($from.parent.attrs.end as object | null),
          ...Object.fromEntries(entries),
        };
        tr = tr.setNodeMarkup($from.before(), undefined, { ...$from.parent.attrs, end });
        tr = tr.setStoredMarks([...marks]);
      }
      return;
    }
    for (const [name, value] of entries) {
      const type = schema.marks[name];
      if (!type) continue;
      tr = tr.removeMark(from, to, type);
      if (value !== undefined) tr = tr.addMark(from, to, type.create({ value }));
    }
  };
  if (command.kind === 'run') {
    applyRun(command.props);
    return tr;
  }
  // Growing and shrinking moves each size in the selection along by one step.
  const sizeType = schema.marks.size;
  if (empty || !sizeType) {
    const paragraph = $from.parent;
    const base = levelStyle(context, paragraph.attrs.level as number).size ?? 18;
    const marks = state.storedMarks ?? $from.marks();
    const size =
      (marks.find((mark) => mark.type === sizeType)?.attrs.value as number | undefined) ?? base;
    applyRun({ size: nextSize(size, command.delta) });
    return tr;
  }
  state.doc.nodesBetween(from, to, (node, pos, parent) => {
    if (!node.isInline) return true;
    const base = levelStyle(context, (parent?.attrs.level as number | undefined) ?? 0).size ?? 18;
    const size =
      (node.marks.find((mark) => mark.type === sizeType)?.attrs.value as number | undefined) ??
      base;
    tr = tr.addMark(
      Math.max(pos, from),
      Math.min(pos + node.nodeSize, to),
      sizeType.create({ value: nextSize(size, command.delta) }),
    );
    return false;
  });
  return tr;
}

function formatAt(state: EditorState, context: TextContext): TextFormat {
  const { $from, empty, from, to } = state.selection;
  const paragraph = $from.parent;
  const level = (paragraph.attrs.level as number | undefined) ?? 0;
  const style = levelStyle(context, level);
  const own: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(paragraph.attrs))
    if (value !== null && key !== 'level' && key !== 'end') own[key] = value;
  let run: RunProps;
  if (empty) {
    run = propsOf(state.storedMarks ?? $from.marks());
    if (paragraph.childCount === 0) run = { ...(paragraph.attrs.end as RunProps | null), ...run };
  } else {
    let first = null as RunProps | null;
    state.doc.nodesBetween(from, to, (node) => {
      if (node.isInline && !first) first = propsOf(node.marks);
      return !first;
    });
    run = first ?? {};
  }
  return { ...style, ...own, ...run, level };
}

export interface TextEditorProps {
  deck: Deck;
  surface: Surface;
  ph?: Placeholder | undefined;
  text: TextBody;
  noFit?: boolean;
  /** Where the click that opened it landed, or `all` to select the lot. */
  caret?: { x: number; y: number } | 'all' | 'end' | undefined;
  onChange: (paras: Para[], fit: { fontScale?: number; contentHeight?: number }) => void;
  onDone: () => void;
  /** Tab in a table moves between cells. */
  onTab?: ((back: boolean) => void) | undefined;
  style?: CSSProperties;
}

/** Stops typing's keys reaching the window's shortcuts, apart from those that act on the file. */
const PASS = new Set(['s', 'o', 'p']);

export function TextEditor({
  deck,
  surface,
  ph,
  text,
  noFit,
  caret,
  onChange,
  onDone,
  onTab,
  style,
}: TextEditorProps) {
  const api = useSlidesApi();
  const box = useRef<HTMLDivElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onChange, onDone, onTab });
  useEffect(() => {
    callbacks.current = { onChange, onDone, onTab };
  });
  const master = masterOf(deck, surface);
  const context = textContext(deck, surface, ph ? { ph } : {}, text);
  const { body } = context;
  const initial = useRef({ text, context, master, caret, body, noFit });

  useEffect(() => {
    const host = mount.current;
    if (!host) return;
    const {
      text: first,
      context: ctx,
      master: mst,
      caret: where,
      body: props,
      noFit: fixed,
    } = initial.current;
    const schema = createSchema(mst);
    const shrink = (b: BodyProps) => b.autofit === 'shrink' && !fixed;
    const toggle = (name: 'bold' | 'italic' | 'underline') => () => {
      const view = viewRef.current;
      if (!view) return false;
      const format = formatAt(view.state, ctx);
      const on = !format[name];
      view.dispatch(
        runCommand(
          view.state,
          { kind: 'run', props: { [name]: on ? true : undefined } },
          schema,
          ctx,
        ),
      );
      return true;
    };
    const viewRef: { current: EditorView | null } = { current: null };
    const brType = schema.nodes.br;
    const state = EditorState.create({
      doc: parasToDoc(schema, first.paras),
      plugins: [
        history(),
        keymap({
          'Mod-z': undo,
          'Mod-y': redo,
          'Mod-Shift-z': redo,
          'Mod-b': toggle('bold'),
          'Mod-i': toggle('italic'),
          'Mod-u': toggle('underline'),
          Enter: splitBlockAs((node) => ({ type: node.type, attrs: { ...node.attrs } })),
          'Shift-Enter': (st, dispatch) => {
            if (!brType) return false;
            dispatch?.(st.tr.replaceSelectionWith(brType.create()).scrollIntoView());
            return true;
          },
          Tab: (st, dispatch) => {
            if (callbacks.current.onTab) {
              callbacks.current.onTab(false);
              return true;
            }
            dispatch?.(runCommand(st, { kind: 'level', delta: 1 }, schema, ctx));
            return true;
          },
          'Shift-Tab': (st, dispatch) => {
            if (callbacks.current.onTab) {
              callbacks.current.onTab(true);
              return true;
            }
            dispatch?.(runCommand(st, { kind: 'level', delta: -1 }, schema, ctx));
            return true;
          },
          Escape: () => {
            callbacks.current.onDone();
            return true;
          },
        }),
        keymap(baseKeymap),
        new Plugin({
          props: {
            decorations: (st) => paragraphDecorations(st.doc, ctx, mst),
          },
          appendTransaction: (_trs, _old, next) => {
            const { $from, empty } = next.selection;
            const end = $from.parent.attrs.end as RunProps | null;
            if (!empty || next.storedMarks || $from.parent.childCount || !end) return null;
            const marks = marksOf(schema, end);
            return marks.length ? next.tr.setStoredMarks(marks) : null;
          },
        }),
      ],
    });
    const measure = () => {
      const view = viewRef.current;
      if (!view || !box.current) return {};
      if (shrink(props)) return { fontScale: fitText(view.dom, box.current) };
      return {
        contentHeight: view.dom.offsetHeight + (props.insets?.t ?? 3.6) + (props.insets?.b ?? 3.6),
      };
    };
    const view = new EditorView(host, {
      state,
      attributes: { class: styles.editor ?? '', spellcheck: 'true', 'data-text-editor': 'true' },
      dispatchTransaction: (tr) => {
        const next = view.state.apply(tr);
        view.updateState(next);
        if (tr.docChanged) callbacks.current.onChange(docToParas(next.doc), measure());
        api.setState((sofar) => ({ caretTick: sofar.caretTick + 1 }));
      },
    });
    viewRef.current = view;
    const { doc } = view.state;
    if (where === 'all') {
      view.dispatch(
        view.state.tr.setSelection(TextSelection.create(doc, 1, Math.max(1, doc.content.size - 1))),
      );
    } else if (where === 'end' || !where) {
      view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(doc)));
    } else {
      const at = view.posAtCoords({ left: where.x, top: where.y });
      if (at) view.dispatch(view.state.tr.setSelection(TextSelection.near(doc.resolve(at.pos))));
    }
    view.focus();
    measure();
    api.setState({
      editor: {
        undo: () => undoDepth(view.state) > 0 && undo(view.state, view.dispatch),
        redo: () => redoDepth(view.state) > 0 && redo(view.state, view.dispatch),
        canUndo: () => undoDepth(view.state) > 0,
        canRedo: () => redoDepth(view.state) > 0,
        finish: () => callbacks.current.onDone(),
        focus: () => view.focus(),
        run: (command) => {
          view.dispatch(runCommand(view.state, command, schema, ctx));
          view.focus();
        },
        format: () => formatAt(view.state, ctx),
      },
    });
    return () => {
      api.setState({ editor: null });
      view.destroy();
    };
    // The editor opens once with what it's given; its changes flow out from there.
  }, [api]);

  return (
    <div
      ref={box}
      className={slideStyles.text}
      style={{ ...bodyCss(body), ...style }}
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if ((event.ctrlKey || event.metaKey) && PASS.has(event.key.toLowerCase())) return;
        if (event.key === 'F5' || event.key === 'F12') return;
        event.stopPropagation();
      }}
    >
      <div ref={mount} className={slideStyles.textInner} />
    </div>
  );
}
