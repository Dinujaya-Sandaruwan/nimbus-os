/**
 * Formatting text, which works the same on a whole shape when it's merely
 * selected as on the selection when it's being typed in.
 */
import { levelStyle, type TextContext } from '../model/resolve';
import type { ParaProps, RunProps, Run, TextBody } from '../model/types';

export type TextCommand =
  | { kind: 'run'; props: { [K in keyof RunProps]: RunProps[K] | undefined } }
  | { kind: 'para'; props: { [K in keyof ParaProps]: ParaProps[K] | undefined } }
  | { kind: 'level'; delta: number }
  | { kind: 'grow'; delta: number };

export type TextFormat = RunProps & ParaProps & { level: number };

/** The steps of the Increase and Decrease Font Size buttons. */
export const SIZE_STEPS = [
  8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 44, 48, 54, 60, 66, 72, 80, 88, 96,
];

export function nextSize(size: number, delta: number): number {
  if (delta > 0) return SIZE_STEPS.find((step) => step > size) ?? size + 8;
  return [...SIZE_STEPS].reverse().find((step) => step < size) ?? Math.max(1, size - 1);
}

const merge = <T extends object>(base: T, props: object): T => {
  const kept = Object.entries({ ...base, ...props }).filter(([, value]) => value !== undefined);
  return Object.fromEntries(kept) as T;
};

/** A body's text with a command applied to all of it. */
export function applyToText(text: TextBody, command: TextCommand, context: TextContext): TextBody {
  const paras = text.paras.map((para) => {
    switch (command.kind) {
      case 'run':
        return {
          ...para,
          runs: para.runs.map((run) => merge<Run>(run, command.props)),
          end: merge(para.end ?? {}, command.props),
        };
      case 'para':
        return merge(para, command.props);
      case 'level': {
        const level = Math.max(0, Math.min(8, (para.level ?? 0) + command.delta));
        const out = { ...para };
        if (level) out.level = level;
        else delete out.level;
        return out;
      }
      case 'grow': {
        const base = levelStyle(context, para.level ?? 0).size ?? 18;
        return {
          ...para,
          runs: para.runs.map((run) => ({
            ...run,
            size: nextSize(run.size ?? base, command.delta),
          })),
          end: { ...para.end, size: nextSize(para.end?.size ?? base, command.delta) },
        };
      }
    }
  });
  return { ...text, paras };
}

/** What the first of a shape's text looks like, with all it inherits. */
export function formatOfText(text: TextBody | undefined, context: TextContext): TextFormat {
  const para = text?.paras[0];
  const level = para?.level ?? 0;
  const style = levelStyle(context, level);
  const { runs, end, ...paraProps } = para ?? { runs: [], end: undefined };
  const run = runs[0] ?? end ?? {};
  const { text: _text, ...runProps } = run as Run;
  return { ...style, ...paraProps, ...runProps, level };
}
