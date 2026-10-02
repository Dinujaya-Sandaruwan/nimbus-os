import {
  CASES,
  changeCase,
  partCost,
  runPart,
  select,
  selectorsFor,
  trim,
  type Extract,
  type Part,
  type Program,
  type Trim,
} from './flashParts';

/** A row Flash Fill learns from: its source cells' text and what was typed beside them. */
export interface FlashExample {
  row: readonly string[];
  target: string;
}

/** How many partial programs the search looks at before giving up. */
const SEARCH_LIMIT = 20000;

/**
 * What constant text pays for starting or ending inside a word or number
 * of the target: "@contoso.com" is one constant, not letters picked out
 * of the source with constant bits between them.
 */
const SPLIT_COST = 20;

const charClass = (char: string) => (/\p{L}/u.test(char) ? 1 : /\d/.test(char) ? 2 : 0);

function splitsRun(target: string, at: number): boolean {
  if (at <= 0 || at >= target.length) return false;
  const before = charClass(target.charAt(at - 1));
  return before !== 0 && before === charClass(target.charAt(at));
}

function trimsFor(length: number, whole: boolean): Trim[] {
  const trims: Trim[] = [{ kind: 'all' }];
  for (let n = 1; n < length; n++) trims.push({ kind: 'prefix', length: n });
  for (let n = 1; n < length; n++) trims.push({ kind: 'suffix', length: n });
  // Counting characters from inside a cell only makes sense of the whole cell.
  if (whole)
    for (let start = 1; start < length; start++)
      for (let n = 1; start + n < length; n++) trims.push({ kind: 'slice', start, length: n });
  return trims;
}

/** Every extract whose text on `example` is the target's next stretch from `at`. */
function extractsAt(example: FlashExample, at: number): Extract[] {
  const found: Extract[] = [];
  example.row.forEach((text, col) => {
    if (text === '') return;
    for (const selector of selectorsFor(text)) {
      const selected = select(text, selector);
      if (!selected) continue;
      for (const how of trimsFor(selected.length, selector.kind === 'whole')) {
        const kept = trim(selected, how);
        if (!kept) continue;
        for (const change of CASES) {
          const out = changeCase(kept, change);
          if (example.target.startsWith(out, at))
            found.push({ type: 'extract', col, selector, trim: how, change });
        }
      }
    }
  });
  return found;
}

interface Node {
  at: number[];
  cost: number;
  seq: number;
  from?: Node;
  part?: Part;
}

/**
 * The simplest program that turns every example's row into its target,
 * or undefined when none does. It searches the parts the first example
 * allows, in order of total cost, keeping only those that also build
 * the other examples' targets, so the choice is the same every time.
 */
export function learnProgram(examples: readonly FlashExample[]): Program | undefined {
  const [first] = examples;
  if (!first || examples.some((example) => example.target === '')) return undefined;
  const goal = examples.map((example) => example.target.length);
  const extracts = new Map<number, Extract[]>();
  const best = new Map<string, number>();
  const open: Node[] = [{ at: goal.map(() => 0), cost: 0, seq: 0 }];
  let seq = 0;
  for (let steps = 0; open.length && steps < SEARCH_LIMIT; steps++) {
    let index = 0;
    open.forEach((node, i) => {
      const lead = open[index];
      if (lead && (node.cost < lead.cost || (node.cost === lead.cost && node.seq < lead.seq)))
        index = i;
    });
    const node = open.splice(index, 1)[0];
    if (!node) break;
    const key = node.at.join(',');
    if ((best.get(key) ?? Infinity) < node.cost) continue;
    if (node.at.every((at, i) => at === goal[i])) {
      const program: Program = [];
      for (let step: Node | undefined = node; step?.part; step = step.from)
        program.unshift(step.part);
      return program;
    }
    const start = node.at[0] ?? 0;
    const push = (part: Part, outs: string[], extra = 0) => {
      const at = node.at.map((pos, i) => pos + (outs[i]?.length ?? 0));
      const cost = node.cost + partCost(part) + extra;
      const atKey = at.join(',');
      if ((best.get(atKey) ?? Infinity) <= cost) return;
      best.set(atKey, cost);
      open.push({ at, cost, seq: ++seq, from: node, part });
    };
    const fits = (part: Part): string[] | undefined => {
      const outs: string[] = [];
      for (const [i, example] of examples.entries()) {
        const out = runPart(part, example.row);
        if (out === undefined || !example.target.startsWith(out, node.at[i])) return undefined;
        outs.push(out);
      }
      return outs;
    };
    let candidates = extracts.get(start);
    if (!candidates) {
      candidates = extractsAt(first, start);
      extracts.set(start, candidates);
    }
    for (const part of candidates) {
      const outs = fits(part);
      if (outs) push(part, outs);
    }
    for (let end = start + 1; end <= first.target.length; end++) {
      const part: Part = { type: 'const', text: first.target.slice(start, end) };
      const outs = fits(part);
      if (outs)
        push(
          part,
          outs,
          (splitsRun(first.target, start) ? SPLIT_COST : 0) +
            (splitsRun(first.target, end) ? SPLIT_COST : 0),
        );
    }
  }
  return undefined;
}
