import { describe, expect, it } from 'vitest';

import { createValidation } from '../../../shared/model/validation';

import { alertFor, alertOutcome, DEFAULT_ALERT_MESSAGE, inputMessageFor } from './alerts';

const base = createValidation([]);

describe('alerts', () => {
  it('fills in Excel’s title and message, with each style’s buttons', () => {
    expect(alertFor(base)).toEqual({
      style: 'stop',
      title: 'Microsoft Excel',
      message: DEFAULT_ALERT_MESSAGE,
      buttons: ['retry', 'cancel'],
    });
    expect(alertFor({ ...base, errorStyle: 'warning', errorTitle: 'Hm', error: 'Odd' })).toEqual({
      style: 'warning',
      title: 'Hm',
      message: 'Odd',
      question: 'Continue?',
      buttons: ['yes', 'no', 'cancel'],
    });
    expect(alertFor({ ...base, errorStyle: 'information' })?.buttons).toEqual(['ok', 'cancel']);
    expect(alertFor({ ...base, showErrorMessage: false })).toBeUndefined();
  });

  it('maps buttons to keeping, re-editing or restoring the value', () => {
    expect(['retry', 'cancel', 'yes', 'no', 'ok'].map((b) => alertOutcome(b as never))).toEqual([
      'edit',
      'discard',
      'accept',
      'edit',
      'accept',
    ]);
  });

  it('shows an input message only when there is text to show', () => {
    expect(inputMessageFor(base)).toBeUndefined();
    expect(inputMessageFor({ ...base, prompt: 'Pick one' })).toEqual({
      title: '',
      message: 'Pick one',
    });
    expect(
      inputMessageFor({ ...base, prompt: 'Pick one', showInputMessage: false }),
    ).toBeUndefined();
  });
});
