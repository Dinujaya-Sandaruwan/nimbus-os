import { describe, expect, it } from 'vitest';

import { decodeLut, encodeLut, lutFrom, lutName, lutTable, parseCube, sampleLut } from './cube';

/** A 2-level 3D LUT that swaps red and blue. */
const SWAP = `# swap
TITLE "Swap"
LUT_3D_SIZE 2
0 0 0
0 0 1
0 1 0
0 1 1
1 0 0
1 0 1
1 1 0
1 1 1
`;

describe('cube LUTs', () => {
  it('reads a 3D .cube file with its title', () => {
    const lut = parseCube(SWAP);
    expect(lut.name).toBe('Swap');
    expect(lut.size).toBe(2);
    expect(sampleLut(lut, 1, 0, 0)).toEqual([0, 0, 1]);
    expect(sampleLut(lut, 0.5, 0.5, 0).map((v) => Number(v.toFixed(3)))).toEqual([0, 0.5, 0.5]);
  });

  it('makes a 1D LUT 3D and maps a wider domain onto 0–1', () => {
    const inverted = parseCube('LUT_1D_SIZE 2\n1 1 1\n0 0 0\n', 'Invert');
    expect(inverted.name).toBe('Invert');
    expect(sampleLut(inverted, 0.25, 0, 1).map((v) => Number(v.toFixed(3)))).toEqual([0.75, 1, 0]);
    const wide = parseCube(
      'LUT_3D_SIZE 2\nDOMAIN_MIN -1 -1 -1\nDOMAIN_MAX 1 1 1\n' +
        '0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1\n',
    );
    // Input 0 sits halfway through the domain, so it comes out halfway.
    expect(sampleLut(wide, 0, 0, 0).map((v) => Number(v.toFixed(3)))).toEqual([0.5, 0.5, 0.5]);
  });

  it('says why a file is not a LUT', () => {
    expect(() => parseCube('hello')).toThrow(/LUT_3D_SIZE/);
    expect(() => parseCube('LUT_3D_SIZE 2\n0 0 0\n')).toThrow(/1 colours, not 8/);
    expect(() => parseCube('LUT_3D_SIZE 2\n0 x 0\n')).toThrow(/isn’t a colour/);
  });

  it('keeps a look as text and gets it back', () => {
    const warm = lutFrom('Warm; “film”', 5, (r, g, b) => [Math.min(1, r * 1.1), g, b * 0.9]);
    const kept = encodeLut(warm);
    expect(lutName(kept)).toBe('Warm; “film”');
    const back = decodeLut(kept);
    expect(back?.size).toBe(5);
    back?.data.forEach((v, i) => {
      expect(v).toBeCloseTo(warm.data[i] ?? 0, 4);
    });
    expect(decodeLut('nonsense')).toBeNull();
    expect(lutName('')).toBe('');
  });

  it('resamples big LUTs down to 33 levels', () => {
    const big = lutFrom('Big', 40, (r, g, b) => [r, g, b]);
    const text = `LUT_3D_SIZE 40\n${Array.from({ length: 40 ** 3 }, (_, i) =>
      Array.from(big.data.subarray(i * 3, i * 3 + 3)).join(' '),
    ).join('\n')}`;
    const lut = parseCube(text);
    expect(lut.size).toBe(33);
    expect(sampleLut(lut, 0.3, 0.6, 0.9)[1]).toBeCloseTo(0.6, 4);
  });

  it('lays a look out for the shader, blue slices side by side', () => {
    const kept = encodeLut(parseCube(SWAP));
    const table = lutTable(kept);
    expect(table?.size).toBe(2);
    // Texel (r + b·size, g) holds the output for (r, g, b): red in, blue out.
    const texel = (r: number, g: number, b: number) =>
      Array.from(table?.data.subarray((g * 4 + b * 2 + r) * 4, (g * 4 + b * 2 + r) * 4 + 4) ?? []);
    expect(texel(1, 0, 0)).toEqual([0, 0, 1, 1]);
    expect(texel(0, 1, 1)).toEqual([1, 1, 0, 1]);
    expect(lutTable(kept)).toBe(table);
  });
});
