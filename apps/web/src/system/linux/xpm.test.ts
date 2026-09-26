import { describe, expect, it } from 'vitest';

import { decodeXpm } from './xpm';

const IMAGE = `/* XPM */
static char * test_xpm[] = {
"3 2 4 1",
"  c None",
". c #ff0000",
"+ c #0F0",
"@ m white c gray50",
" .+",
"@@ "};
`;

describe('decodeXpm', () => {
  it('decodes colours, including None, short hex and grey levels', () => {
    const image = decodeXpm(IMAGE);
    expect(image?.width).toBe(3);
    expect(image?.height).toBe(2);
    expect([...(image?.data ?? [])]).toEqual([
      0, 0, 0, 0, 255, 0, 0, 255, 0, 255, 0, 255, 128, 128, 128, 255, 128, 128, 128, 255, 0, 0, 0,
      0,
    ]);
  });

  it('rejects truncated images', () => {
    expect(decodeXpm('"4 4 1 1", "  c None", "    "')).toBeNull();
  });
});
