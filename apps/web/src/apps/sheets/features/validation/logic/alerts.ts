import type { DataValidation } from '../../../shared/model/validation';

/** The Error Alert's buttons, and what each does to the value typed. */
export type AlertButton = 'retry' | 'cancel' | 'yes' | 'no' | 'ok';

/** Accept keeps the value, edit returns to editing it, discard restores the cell. */
export type AlertOutcome = 'accept' | 'edit' | 'discard';

export const DEFAULT_ALERT_TITLE = 'Microsoft Excel';
export const DEFAULT_ALERT_MESSAGE =
  "This value doesn't match the data validation restrictions defined for this cell.";

export interface ValidationAlert {
  style: DataValidation['errorStyle'];
  title: string;
  message: string;
  /** Warning asks "Continue?" under the message. */
  question?: string;
  buttons: AlertButton[];
}

/** The alert a value breaking `rule` raises, or undefined when the rule shows none and keeps the value. */
export function alertFor(rule: DataValidation): ValidationAlert | undefined {
  if (!rule.showErrorMessage) return undefined;
  const title = rule.errorTitle?.trim() ? rule.errorTitle : DEFAULT_ALERT_TITLE;
  const message = rule.error?.trim() ? rule.error : DEFAULT_ALERT_MESSAGE;
  switch (rule.errorStyle) {
    case 'stop':
      return { style: 'stop', title, message, buttons: ['retry', 'cancel'] };
    case 'warning':
      return {
        style: 'warning',
        title,
        message,
        question: 'Continue?',
        buttons: ['yes', 'no', 'cancel'],
      };
    case 'information':
      return { style: 'information', title, message, buttons: ['ok', 'cancel'] };
  }
}

const OUTCOMES: Record<AlertButton, AlertOutcome> = {
  retry: 'edit',
  no: 'edit',
  cancel: 'discard',
  yes: 'accept',
  ok: 'accept',
};

export function alertOutcome(button: AlertButton): AlertOutcome {
  return OUTCOMES[button];
}

/** The Input Message shown beside a selected cell, or undefined when there's none to show. */
export function inputMessageFor(
  rule: DataValidation | undefined,
): { title: string; message: string } | undefined {
  if (!rule?.showInputMessage) return undefined;
  const title = rule.promptTitle ?? '';
  const message = rule.prompt ?? '';
  return title || message ? { title, message } : undefined;
}
