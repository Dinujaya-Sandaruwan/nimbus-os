/** The type faces offered for text, as CSS font stacks. */
export const FONT_CHOICES: { value: string; label: string }[] = [
  { value: 'Inter, system-ui, sans-serif', label: 'Inter' },
  { value: 'system-ui, sans-serif', label: 'System UI' },
  { value: 'Helvetica, Arial, sans-serif', label: 'Helvetica' },
  { value: 'Arial, sans-serif', label: 'Arial' },
  { value: 'Verdana, sans-serif', label: 'Verdana' },
  { value: 'Trebuchet MS, sans-serif', label: 'Trebuchet MS' },
  { value: 'Georgia, serif', label: 'Georgia' },
  { value: 'Times New Roman, Times, serif', label: 'Times New Roman' },
  { value: 'Palatino, Palatino Linotype, serif', label: 'Palatino' },
  { value: 'Garamond, serif', label: 'Garamond' },
  { value: 'Courier New, Courier, monospace', label: 'Courier New' },
  { value: 'ui-monospace, Menlo, monospace', label: 'Monospace' },
  { value: 'Impact, Haettenschweiler, sans-serif', label: 'Impact' },
  { value: 'Comic Sans MS, cursive', label: 'Comic Sans MS' },
  { value: 'Brush Script MT, cursive', label: 'Brush Script' },
];

/** The choices, with `font` added if it isn't one of them. */
export function fontChoices(font: string): { value: string; label: string }[] {
  if (FONT_CHOICES.some((choice) => choice.value === font)) return FONT_CHOICES;
  return [...FONT_CHOICES, { value: font, label: font.split(',')[0] ?? font }];
}

/** The weights offered for text. */
export const TEXT_WEIGHTS: { value: string; label: string }[] = [
  { value: '300', label: 'Light' },
  { value: '400', label: 'Regular' },
  { value: '500', label: 'Medium' },
  { value: '600', label: 'Semibold' },
  { value: '700', label: 'Bold' },
  { value: '900', label: 'Black' },
];
