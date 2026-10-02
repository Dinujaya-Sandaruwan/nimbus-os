import type { Command, EditorState } from 'prosemirror-state';

import { colorLabel } from '@/components/office/color';

import { docAttrs } from '../../shared/model/document';
import { fontLabel } from '../../shared/model/fontBoxes';
import {
  displayName,
  mergePara,
  mergeRun,
  resolveCharacterStyle,
  resolveParagraphStyle,
  styleChain,
} from '../../shared/model/resolve';
import type { ParaProps, RunProps, StyleDef, Styles, Theme } from '../../shared/model/types';

import { matched, nameProblem, owner, restyle, startParagraph, withStyle } from './edit';

/**
 * Word's Create New Style from Formatting and Modify Style dialogs: a
 * draft of a style's name, type, relations and formatting, and saving it.
 */

/** The style dialog's name in the store; its target is the style Modify changes, none to create. */
export const STYLE_DIALOG = 'style';

/** The Style type box. A linked style is a paragraph style with a character half. */
export type StyleKind = 'paragraph' | 'character' | 'linked';

export interface StyleDraft {
  name: string;
  kind: StyleKind;
  /** A style's id, or '' for (no style). */
  basedOn: string;
  /** The following paragraph's style, or '' for this style itself. */
  next: string;
  para: ParaProps;
  run: RunProps;
  quick: boolean;
}

/** The base of every character style, which the lists call Default Paragraph Font. */
export const CHARACTER_BASE = 'DefaultParagraphFont';

/** The first free "Style1", "Style2", … as Word offers. */
export function freeName(styles: Styles): string {
  for (let n = 1; ; n++) if (!nameProblem(styles, '', `Style${n}`)) return `Style${n}`;
}

/** An id for a new style, from its name. */
export function styleId(styles: Styles, name: string): string {
  const stem = name.replace(/[^\p{L}\p{N}]/gu, '') || 'Style';
  let id = stem;
  for (let n = 1; id in styles.byId || `${id}Char` in styles.byId; n++) id = `${stem}${n}`;
  return id;
}

/** Create a Style: a linked style of the formatting at the selection, on its paragraph's style. */
export function newDraft(state: EditorState): StyleDraft {
  const { styles } = docAttrs(state.doc);
  const basedOn = String(startParagraph(state).attrs.style);
  const style = matched(state, styles, { id: '', name: '', type: 'paragraph', basedOn });
  return {
    name: freeName(styles),
    kind: 'linked',
    basedOn,
    next: '',
    para: style.para ?? {},
    run: style.run ?? {},
    quick: true,
  };
}

/** Modify Style: the style as it is. */
export function draftOf(styles: Styles, id: string): StyleDraft | null {
  const style = owner(styles, id);
  if (!style || (style.type !== 'paragraph' && style.type !== 'character')) return null;
  return {
    name: displayName(style),
    kind: style.type === 'character' ? 'character' : style.link ? 'linked' : 'paragraph',
    basedOn: style.basedOn ?? '',
    next: style.next && style.next !== style.id ? style.next : '',
    para: style.para ?? {},
    run: style.run ?? {},
    quick: Boolean(style.quick),
  };
}

const byName = (a: StyleDef, b: StyleDef) => displayName(a).localeCompare(displayName(b));

/** Styles a draft can be based on: its own type, and none based on it, which would loop. */
export function baseChoices(styles: Styles, kind: StyleKind, id: string | null): StyleDef[] {
  const type = kind === 'character' ? 'character' : 'paragraph';
  return Object.values(styles.byId)
    .filter(
      (style) =>
        style.type === type &&
        (!id || !styleChain(styles, style.id).some((link) => link.id === id)),
    )
    .sort(byName);
}

/** Styles the paragraph after one in this style can take. */
export function nextChoices(styles: Styles): StyleDef[] {
  return Object.values(styles.byId)
    .filter((style) => style.type === 'paragraph')
    .sort(byName);
}

/** The draft's full formatting, over what it is based on, for the preview. */
export function draftFormat(styles: Styles, draft: StyleDraft): { para: ParaProps; run: RunProps } {
  if (draft.kind === 'character') {
    const { para, run } = resolveParagraphStyle(styles, 'Normal');
    const text = mergeRun(resolveCharacterStyle(styles, draft.basedOn), draft.run);
    return { para, run: mergeRun(run, text) };
  }
  const base = draft.basedOn ? resolveParagraphStyle(styles, draft.basedOn) : styles.defaults;
  return { para: mergePara(base.para, draft.para), run: mergeRun(base.run, draft.run) };
}

const pt = (value: number) => `${Math.round(value * 10) / 10} pt`;

const ALIGN_TEXT = { left: 'Left', center: 'Centered', right: 'Right', justify: 'Justified' };

function lineText(para: ParaProps): string | null {
  if (para.line === undefined) return null;
  if (para.lineRule === 'exact') return `Line spacing: Exactly ${pt(para.line)}`;
  if (para.lineRule === 'atLeast') return `Line spacing: At least ${pt(para.line)}`;
  const named: Record<number, string> = { 1: 'single', 1.5: '1.5 lines', 2: 'double' };
  return `Line spacing: ${named[para.line] ?? `Multiple ${para.line} li`}`;
}

/** What the draft sets, as Word describes a style under its preview. */
export function describeDraft(styles: Styles, theme: Theme, draft: StyleDraft): string[] {
  const { run, para } = draft;
  const settings: string[] = [];
  const font: string[] = [];
  if (run.font) font.push(fontLabel(run.font, theme));
  if (run.size) font.push(pt(run.size));
  if (run.bold !== undefined) font.push(run.bold ? 'Bold' : 'Not Bold');
  if (run.italic !== undefined) font.push(run.italic ? 'Italic' : 'Not Italic');
  if (run.underline) font.push(run.underline === 'none' ? 'No underline' : 'Underline');
  if (font.length) settings.push(`Font: ${font.join(', ')}`);
  if (run.color) settings.push(`Font color: ${colorLabel(run.color)}`);
  if (draft.kind !== 'character') {
    if (para.align) settings.push(ALIGN_TEXT[para.align]);
    const indent = [
      para.indentLeft !== undefined && `Left: ${pt(para.indentLeft)}`,
      para.indentRight !== undefined && `Right: ${pt(para.indentRight)}`,
      para.indentFirst !== undefined &&
        (para.indentFirst < 0
          ? `Hanging: ${pt(-para.indentFirst)}`
          : `First line: ${pt(para.indentFirst)}`),
    ].filter(Boolean);
    if (indent.length) settings.push(`Indent: ${indent.join(', ')}`);
    const line = lineText(para);
    if (line) settings.push(line);
    if (para.spaceBefore !== undefined) settings.push(`Space Before: ${pt(para.spaceBefore)}`);
    if (para.spaceAfter !== undefined) settings.push(`After: ${pt(para.spaceAfter)}`);
    if (para.keepNext) settings.push('Keep with next');
    if (para.keepLines) settings.push('Keep lines together');
    if (para.pageBreakBefore) settings.push('Page break before');
    if (para.outlineLevel !== undefined && para.outlineLevel < 9)
      settings.push(`Level ${para.outlineLevel + 1}`);
  }
  const kind = draft.kind === 'linked' ? ['Linked'] : [];
  if (draft.quick) kind.push('Show in the Styles gallery');
  if (kind.length) settings.push(`Style: ${kind.join(', ')}`);
  const lines = [settings.join(', ')];
  const name = (id: string) => {
    const style = styles.byId[id];
    return style ? displayName(style) : id;
  };
  if (draft.basedOn) lines.push(`Based on: ${name(draft.basedOn)}`);
  if (draft.kind !== 'character')
    lines.push(`Following style: ${draft.next ? name(draft.next) : draft.name.trim()}`);
  return lines.filter(Boolean);
}

/** Why the draft can't be saved, or null when it can. */
export function draftProblem(styles: Styles, draft: StyleDraft, id: string | null): string | null {
  return nameProblem(styles, id ? (owner(styles, id)?.id ?? id) : '', draft.name);
}

/**
 * Saves the draft: Modify changes the style, and Create adds it and puts
 * it on the selection, as Word does.
 */
export function saveStyle(draft: StyleDraft, id: string | null): Command {
  return (state, dispatch) => {
    const { styles } = docAttrs(state.doc);
    const existing = id ? owner(styles, id) : undefined;
    if ((id && !existing) || draftProblem(styles, draft, id)) return false;
    if (!dispatch) return true;
    const name = draft.name.trim();
    const newId = existing?.id ?? styleId(styles, name);
    const paragraph = draft.kind !== 'character';
    const link = draft.kind === 'linked' ? (existing?.link ?? `${newId}Char`) : undefined;
    const basedOn = draft.basedOn || (paragraph ? undefined : CHARACTER_BASE);
    const style: StyleDef = {
      ...existing,
      id: newId,
      name,
      type: paragraph ? 'paragraph' : 'character',
      run: draft.run,
      quick: draft.quick,
      ...(paragraph ? { para: draft.para, next: draft.next || newId } : {}),
      ...(link ? { link } : {}),
      ...(existing ? {} : { custom: true }),
    };
    if (basedOn) style.basedOn = basedOn;
    else delete style.basedOn;
    let next = withStyle(styles, style);
    if (link) {
      const half: StyleDef = {
        ...next.byId[link],
        id: link,
        name: `${name} Char`,
        type: 'character',
        basedOn: CHARACTER_BASE,
        link: newId,
        run: draft.run,
        ...(existing ? {} : { custom: true }),
      };
      next = { ...next, byId: { ...next.byId, [link]: half } };
    }
    dispatch(existing ? state.tr.setDocAttribute('styles', next) : restyle(state, next, newId));
    return true;
  };
}
