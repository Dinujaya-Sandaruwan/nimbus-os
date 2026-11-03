import { describe, expect, it } from 'vitest';

import { applyTemplate } from './apply';

const now = new Date(2026, 2, 4, 9, 30); // A Wednesday.
const fill = (text: string) => applyTemplate(text, { title: 'A note', now });

describe('applyTemplate', () => {
  it('fills in the title, date and time', () => {
    expect(fill('# {{title}}\n{{date}} {{time}}')).toBe('# A note\n2026-03-04 09:30');
  });

  it('takes a format, however it is spaced', () => {
    expect(fill('{{date:MMMM D}} {{ time : HH }} {{DATE:YYYY}}')).toBe('March 4 09 2026');
  });

  it('uses the given date format as the default', () => {
    expect(applyTemplate('{{date}}', { title: '', now, dateFormat: 'DD.MM' })).toBe('04.03');
  });

  it('knows the days around today', () => {
    expect(fill('{{yesterday}} {{tomorrow}}')).toBe('2026-03-03 2026-03-05');
    expect(fill('{{monday}} {{sunday:MM-DD}}')).toBe('2026-03-02 03-08');
  });

  it('leaves everything else alone', () => {
    expect(fill('{{unknown}} <% tp.date.now() %> { title }')).toBe(
      '{{unknown}} <% tp.date.now() %> { title }',
    );
  });
});
