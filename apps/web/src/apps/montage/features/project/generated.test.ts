import { describe, expect, it } from 'vitest';

import { createProject, createSequence } from '../../shared/model/create';
import { defaultSpec, newGenerated } from './generated';

describe('generated items', () => {
  it('start out matching the sequence being edited', () => {
    const sequence = { ...createSequence('Vertical'), width: 1080, height: 1920 };
    const project = {
      ...createProject({
        stillDuration: 4,
        videoTransitionDuration: 1,
        audioTransitionDuration: 1,
      }),
      items: { [sequence.id]: sequence },
    };
    expect(defaultSpec(project, sequence.id, 'color-matte')).toEqual({
      width: 1080,
      height: 1920,
      rate: sequence.rate,
      duration: 4,
      color: '#ffffff',
    });
    expect(defaultSpec(project, null, 'counting-leader')).toMatchObject({
      width: 1920,
      height: 1080,
      duration: 8,
    });
  });

  it('are added to the bin with a name of their own and a sane size', () => {
    const spec = defaultSpec(createProject(), null, 'black-video');
    const first = newGenerated(createProject(), 'black-video', 'Black Video', spec, null);
    const second = newGenerated(first.project, 'black-video', ' ', { ...spec, width: 3 }, null);
    expect(second.item).toMatchObject({
      kind: 'generated',
      generator: 'black-video',
      name: 'Black Video 2',
      width: 16,
      height: 1080,
      binId: null,
    });
    expect(Object.keys(second.project.items)).toHaveLength(2);
  });
});
