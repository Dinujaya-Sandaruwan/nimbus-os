import type { OfficeTheme } from '@/components/office/theme';

import type { DiffFormat } from '../../../shared/model/conditionalFormat';

import { diffFormatStyle } from './diffFormatStyle';

/**
 * The New Formatting Rule dialog's Preview: sample text in the format, or
 * "No Format Set" when there is none.
 */
export function FormatPreview({
  format,
  theme,
}: {
  format: DiffFormat | undefined;
  theme: OfficeTheme;
}) {
  const empty = !format || Object.keys(format).length === 0;
  return (
    <div
      role="img"
      aria-label="Preview"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minWidth: 160,
        height: 26,
        border: '1px solid #C8C8C8',
        background: '#FFFFFF',
        color: '#000000',
        fontSize: 12,
        ...diffFormatStyle(format, theme),
      }}
    >
      {empty ? 'No Format Set' : 'AaBbCcYyZz'}
    </div>
  );
}
