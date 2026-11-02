import { describe, expect, it } from 'vitest';

import { docAttrs } from './document';
import { documentFromTemplate, TEMPLATES } from './templates';

describe('templates', () => {
  it.each(TEMPLATES.map((template) => [template.id, template] as const))(
    '%s is a valid document in styles it has, with lists it has',
    (_, template) => {
      const doc = template.build({ locale: 'en-GB' });
      doc.check();
      const { styles, numbering } = docAttrs(doc);
      doc.descendants((node) => {
        const style = node.attrs.style as string | undefined;
        if (style) expect(styles.byId[style], style).toBeDefined();
        const num = node.attrs.num as { numId: string } | null | undefined;
        if (num) expect(numbering.nums[num.numId], num.numId).toBeDefined();
      });
    },
  );

  it('gives a blank document for no template', () => {
    expect(documentFromTemplate(null, { locale: 'en-US' }).textContent).toBe('');
    expect(documentFromTemplate('nope', { locale: 'en-US' }).textContent).toBe('');
  });

  it('builds the template asked for', () => {
    expect(documentFromTemplate('resume', { locale: 'en-US' }).textContent).toContain('Experience');
  });
});
