import { describe, expect, it } from 'vitest';

import { effectDef } from '../effects/registry';
import { TEMPLATES, templateLayers, type GraphicTemplate } from './templates';

const bar: GraphicTemplate = {
  id: 'test',
  name: 'Test',
  description: '',
  layers: [
    { type: 'graphic-shape', values: { position: [960, 1010], width: 1920, height: 80 } },
    { type: 'graphic-text', values: { text: 'Hi', position: [140, 850], size: 60, align: 'left' } },
  ],
};

describe('templateLayers', () => {
  it('keeps a 1920×1080 template as it is', () => {
    expect(templateLayers(bar, { width: 1920, height: 1080 })).toEqual(bar.layers);
  });

  it('fits a template to a smaller picture', () => {
    const [shape, text] = templateLayers(bar, { width: 1280, height: 720 });
    expect(shape?.values).toEqual({ position: [640, 673.3], width: 1280, height: 53.3 });
    expect(text?.values).toEqual({ text: 'Hi', position: [93.3, 566.7], size: 40, align: 'left' });
  });

  it('sizes by the narrower side on a tall picture, keeping places across it', () => {
    const [shape, text] = templateLayers(bar, { width: 1080, height: 1920 });
    expect(shape?.values).toEqual({ position: [540, 1795.6], width: 1080, height: 45 });
    expect(text?.values?.size).toBe(33.8);
  });
});

describe('TEMPLATES', () => {
  it('only sets settings their layers have', () => {
    for (const template of TEMPLATES) {
      for (const layer of template.layers) {
        const keys = effectDef(layer.type)?.params.map((p) => p.key) ?? [];
        for (const key of Object.keys(layer.values ?? {})) expect(keys).toContain(key);
      }
    }
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
  });
});
