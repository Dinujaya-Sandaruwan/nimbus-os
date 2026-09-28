/**
 * File › New items Montage makes itself, as Premiere's New Item: colour
 * mattes, bars and tone, black and transparent video, the counting leader
 * and adjustment layers.
 */
import { createGenerated, DEFAULT_SEQUENCE, type GeneratedSpec } from '../../shared/model/create';
import { addItems, uniqueName } from '../../shared/model/items';
import { getSequence } from '../../shared/model/lookup';
import type { GeneratedItem, GeneratorKind, Id, Project } from '../../shared/model/types';

export const GENERATORS: readonly { kind: GeneratorKind; name: string }[] = [
  { kind: 'adjustment-layer', name: 'Adjustment Layer' },
  { kind: 'bars-and-tone', name: 'Bars and Tone' },
  { kind: 'black-video', name: 'Black Video' },
  { kind: 'color-matte', name: 'Color Matte' },
  { kind: 'counting-leader', name: 'Universal Counting Leader' },
  { kind: 'transparent-video', name: 'Transparent Video' },
];

export const generatorName = (kind: GeneratorKind): string =>
  kind === 'graphic'
    ? 'Graphic'
    : (GENERATORS.find((g) => g.kind === kind)?.name ?? 'Generated Item');

/** The leader counts 8 to 2 a second at a time, then a second of black. */
const LEADER_SECONDS = 8;

/** A new item matches the sequence being edited, or the default sequence without one. */
export function defaultSpec(
  project: Project,
  activeSequenceId: Id | null,
  generator: GeneratorKind,
): GeneratedSpec {
  const sequence = getSequence(project, activeSequenceId);
  const { width, height, rate } = sequence ?? DEFAULT_SEQUENCE;
  return {
    width,
    height,
    rate: { ...rate },
    duration: generator === 'counting-leader' ? LEADER_SECONDS : project.settings.stillDuration,
    color: generator === 'color-matte' ? '#ffffff' : '#000000',
  };
}

/** Adds a generated item to `binId`, with a name no other item there has. */
export function newGenerated(
  project: Project,
  generator: GeneratorKind,
  name: string,
  spec: GeneratedSpec,
  binId: Id | null,
): { project: Project; item: GeneratedItem } {
  const item = createGenerated(
    generator,
    uniqueName(project, name.trim() || generatorName(generator), binId),
    {
      ...spec,
      width: Math.round(Math.min(8192, Math.max(16, spec.width))),
      height: Math.round(Math.min(8192, Math.max(16, spec.height))),
    },
    binId,
  );
  return { project: addItems(project, [item]), item };
}
