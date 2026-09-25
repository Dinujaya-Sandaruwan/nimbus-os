import { beforeEach, describe, expect, it } from 'vitest';

import { answerDialog, confirm, dismissDialogsFor, showDialog, useDialogStore } from './dialogs';

beforeEach(() => useDialogStore.setState({ queue: [] }));

describe('dialogs', () => {
  it('resolves with the chosen button', async () => {
    const result = showDialog({
      title: 'Save changes?',
      buttons: [
        { label: 'Don’t Save', value: 'discard' },
        { label: 'Cancel', value: 'cancel', role: 'cancel' },
        { label: 'Save', value: 'save', role: 'default' },
      ],
    });
    const [dialog] = useDialogStore.getState().queue;
    answerDialog(dialog?.id ?? 0, 'save');
    expect(await result).toBe('save');
    expect(useDialogStore.getState().queue).toEqual([]);
  });

  it('queues dialogs in order', () => {
    void confirm({ title: 'First' });
    void confirm({ title: 'Second' });
    expect(useDialogStore.getState().queue.map((d) => d.title)).toEqual(['First', 'Second']);
  });

  it('cancels a window’s dialogs when it goes away', async () => {
    const answer = confirm({ title: 'Quit?', windowId: 'w1' });
    void confirm({ title: 'Other', windowId: 'w2' });
    dismissDialogsFor('w1');
    expect(await answer).toBe(false);
    expect(useDialogStore.getState().queue.map((d) => d.title)).toEqual(['Other']);
  });
});
