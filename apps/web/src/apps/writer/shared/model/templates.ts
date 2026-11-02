import type { Node as PMNode } from 'prosemirror-model';

import { createDocument, docAttrs, type NewDocument } from './document';
import { addList, bulletLevels, numberLevels } from './numbering';
import { textWidth } from './page';
import { schema } from './schema';
import type { NumRef, ParaProps, RunProps } from './types';

/**
 * File › New's templates: a document with the shape of a report, a letter
 * or a CV, in the app's own styles, its wording there to be typed over.
 */

export interface Template {
  id: string;
  name: string;
  build: (options?: NewDocument) => PMNode;
}

const ACCENT = 'accent1-25';

type Inline = string | { text: string; bold?: boolean; italic?: boolean; color?: string };

function runs(content: Inline | readonly Inline[]): PMNode[] {
  const list = typeof content === 'string' || !('length' in content) ? [content] : content;
  return (list).flatMap((run) => {
    if (typeof run === 'string') return run ? [schema.text(run)] : [];
    const marks = [];
    if (run.bold) marks.push(schema.marks.bold.create());
    if (run.italic) marks.push(schema.marks.italic.create());
    if (run.color) marks.push(schema.marks.color.create({ value: run.color }));
    return [schema.text(run.text, marks)];
  });
}

interface ParaOptions {
  style?: string;
  props?: ParaProps;
  num?: NumRef;
  mark?: RunProps;
}

const para = (content: Inline | readonly Inline[] = '', options: ParaOptions = {}) =>
  schema.nodes.paragraph.create(
    { style: options.style ?? 'Normal', props: options.props ?? {}, num: options.num ?? null },
    runs(content),
  );

const heading = (text: string, level = 1, props: ParaProps = {}) =>
  para(text, { style: `Heading${String(level)}`, props });

const tight: ParaProps = { spaceAfter: 0 };

/** Plain boxed table, its first row shaded as a header when `header` says so. */
function grid(rows: readonly (readonly string[])[], widths: readonly number[], header = true) {
  return schema.nodes.table.create(
    { style: 'TableGrid' },
    rows.map((row, r) =>
      schema.nodes.table_row.create(
        { header: header && r === 0 },
        row.map((text, c) =>
          schema.nodes.table_cell.create(
            {
              colwidth: [widths[c] ?? 100],
              background: header && r === 0 ? 'accent1+80' : null,
            },
            para(header && r === 0 ? { text, bold: true } : text, { props: tight }),
          ),
        ),
      ),
    ),
  );
}

/** A document of `content`, with the lists it asks for, on a new blank one's page and styles. */
function assemble(
  options: NewDocument | undefined,
  build: (lists: { bullets: () => NumRef; numbers: () => NumRef }) => PMNode[],
): PMNode {
  const base = createDocument(options);
  let { numbering } = docAttrs(base);
  const lists = {
    bullets: () => {
      const added = addList(numbering, bulletLevels());
      numbering = added.numbering;
      return { numId: added.numId, level: 0 };
    },
    numbers: () => {
      const added = addList(numbering, numberLevels());
      numbering = added.numbering;
      return { numId: added.numId, level: 0 };
    },
  };
  const content = build(lists);
  return schema.nodes.doc.create({ ...base.attrs, numbering }, content);
}

const report: Template = {
  id: 'report',
  name: 'Report',
  build: (options) =>
    assemble(options, ({ bullets }) => {
      const points = bullets();
      return [
        para('Report Title', { style: 'Title' }),
        para('A one-line description of what this report covers', { style: 'Subtitle' }),
        para([{ text: 'Prepared by ', bold: true }, 'Your Name, Your Organization'], {
          props: tight,
        }),
        para([{ text: 'Date ', bold: true }, 'Month Year'], { props: { spaceAfter: 18 } }),
        heading('Summary'),
        para(
          'State the report’s conclusion here in a few sentences, for the reader who goes no further: what was looked at, what was found, and what should happen next.',
        ),
        heading('Background'),
        para(
          'Explain why this work was done and what was already known. Click on any of this text and type to replace it; the headings feed Insert a Table of Contents on the References tab.',
        ),
        heading('Findings'),
        para('Set out what you found, most important first.'),
        para('A first finding, in a sentence', { num: points }),
        para('A second finding, in a sentence', { num: points }),
        para('A third finding, in a sentence', { num: points }),
        heading('Figures', 2),
        grid(
          [
            ['Measure', 'Last year', 'This year', 'Change'],
            ['First measure', '0', '0', '0%'],
            ['Second measure', '0', '0', '0%'],
            ['Third measure', '0', '0', '0%'],
          ],
          [220, 130, 130, 130],
        ),
        heading('Recommendations', 1, { spaceBefore: 18 }),
        para('Say what you recommend, who should do it, and by when.'),
      ];
    }),
};

const letter: Template = {
  id: 'letter',
  name: 'Letter',
  build: (options) =>
    assemble(options, () => [
      para('Your Name', { props: tight }),
      para('Your Street Address', { props: tight }),
      para('Your City, Postcode', { props: { spaceAfter: 24 } }),
      para('Month Day, Year', { props: { spaceAfter: 24 } }),
      para('Recipient Name', { props: tight }),
      para('Recipient Title', { props: tight }),
      para('Organization', { props: tight }),
      para('Street Address', { props: tight }),
      para('City, Postcode', { props: { spaceAfter: 24 } }),
      para('Dear Recipient Name,', { props: { spaceAfter: 12 } }),
      para(
        'Begin with why you’re writing. Click on any of this text and type to replace it with your own.',
      ),
      para('Use the paragraphs after it to give the details the reader needs.'),
      para('Close by saying what you’d like to happen next.', { props: { spaceAfter: 24 } }),
      para('Yours sincerely,', { props: { spaceAfter: 48 } }),
      para('Your Name'),
    ]),
};

const CV_HEADING: ParaProps = {
  spaceBefore: 14,
  spaceAfter: 6,
  borders: { bottom: { style: 'single', width: 0.75, color: ACCENT, space: 2 } },
};

/** A job or a course: what and where on the left, when out at the right margin. */
const dated = (what: string, when: string, column: number) =>
  schema.nodes.paragraph.create(
    {
      props: {
        spaceAfter: 2,
        keepNext: true,
        tabs: [{ pos: column, align: 'right', leader: 'none' }],
      } satisfies ParaProps,
    },
    [schema.text(what, [schema.marks.bold.create()]), schema.nodes.tab.create(), schema.text(when)],
  );

const resume: Template = {
  id: 'resume',
  name: 'Résumé',
  build: (options) =>
    assemble(options, ({ bullets }) => {
      const points = bullets();
      const column = textWidth(docAttrs(createDocument(options)).page);
      const line = (what: string, when: string) => dated(what, when, column);
      return [
        para('Your Name', { style: 'Title', props: { align: 'center' } }),
        para('City, Country  |  phone number  |  email address  |  website', {
          props: { align: 'center', spaceAfter: 6 },
        }),
        heading('Summary', 1, CV_HEADING),
        para('Two or three sentences on who you are, what you’re good at and what you’re after.'),
        heading('Experience', 1, CV_HEADING),
        line('Job Title, Company', 'Year – Present'),
        para('What you were responsible for, and a result you can put a number on', { num: points }),
        para('Another achievement, starting with a strong verb', { num: points }),
        line('Previous Job Title, Company', 'Year – Year'),
        para('What you were responsible for, and a result you can put a number on', { num: points }),
        para('Another achievement, starting with a strong verb', { num: points }),
        heading('Education', 1, CV_HEADING),
        line('Degree or Qualification, Institution', 'Year'),
        para('Honours, relevant courses or a thesis title, if they help', { num: points }),
        heading('Skills', 1, CV_HEADING),
        para('A skill', { num: points }),
        para('Another skill', { num: points }),
        para('A language, and how well you speak it', { num: points }),
      ];
    }),
};

const coverLetter: Template = {
  id: 'cover-letter',
  name: 'Cover Letter',
  build: (options) =>
    assemble(options, () => [
      para('Your Name', { style: 'Title' }),
      para('phone number  |  email address', {
        props: {
          spaceAfter: 24,
          borders: { bottom: { style: 'single', width: 0.75, color: ACCENT, space: 6 } },
        },
      }),
      para('Month Day, Year', { props: { spaceAfter: 12 } }),
      para('Hiring Manager', { props: tight }),
      para('Company', { props: { spaceAfter: 12 } }),
      para('Dear Hiring Manager,', { props: { spaceAfter: 12 } }),
      para(
        'Say which job you’re applying for and, in a sentence, why you’d be good at it. Click on any of this text and type to replace it.',
      ),
      para(
        'Pick the two or three things in your experience that matter most for this job, and say what you did and what came of it.',
      ),
      para('Say why this company in particular, and that you’d welcome the chance to talk.', {
        props: { spaceAfter: 24 },
      }),
      para('Yours sincerely,', { props: { spaceAfter: 36 } }),
      para('Your Name'),
    ]),
};

const minutes: Template = {
  id: 'minutes',
  name: 'Meeting Minutes',
  build: (options) =>
    assemble(options, ({ bullets, numbers }) => {
      const agenda = numbers();
      const notes = bullets();
      return [
        para('Meeting Minutes', { style: 'Title' }),
        para('Name of the meeting', { style: 'Subtitle' }),
        grid(
          [
            ['Date', 'Month Day, Year'],
            ['Time', 'Start – End'],
            ['Place', 'Room or call link'],
            ['Present', 'Names'],
            ['Apologies', 'Names'],
          ],
          [130, 480],
          false,
        ),
        heading('Agenda', 1, { spaceBefore: 18 }),
        para('First item', { num: agenda }),
        para('Second item', { num: agenda }),
        para('Third item', { num: agenda }),
        heading('Discussion'),
        para('What was said on the first item, and what was decided', { num: notes }),
        para('What was said on the second item, and what was decided', { num: notes }),
        heading('Actions'),
        grid(
          [
            ['Action', 'Owner', 'Due'],
            ['What needs doing', 'Name', 'Date'],
            ['What needs doing', 'Name', 'Date'],
          ],
          [340, 140, 130],
        ),
        heading('Next meeting', 1, { spaceBefore: 18 }),
        para('Date, time and place'),
      ];
    }),
};

export const TEMPLATES: readonly Template[] = [report, letter, resume, coverLetter, minutes];

/** A new document from the template named `id`; a blank one for any other. */
export function documentFromTemplate(id: string | null, options?: NewDocument): PMNode {
  const template = TEMPLATES.find((candidate) => candidate.id === id);
  return template ? template.build(options) : createDocument(options);
}
