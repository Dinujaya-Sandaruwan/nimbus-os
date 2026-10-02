import { Dialog, DialogButton } from '@/components/office/Dialog';

import type { AlertButton, ValidationAlert } from '../logic/alerts';

import styles from './Validation.module.css';

const LABELS: Record<AlertButton, string> = {
  retry: 'Retry',
  cancel: 'Cancel',
  yes: 'Yes',
  no: 'No',
  ok: 'OK',
};

const ICON_NAMES: Record<ValidationAlert['style'], string> = {
  stop: 'Stop',
  warning: 'Warning',
  information: 'Information',
};

function AlertIcon({ style }: { style: ValidationAlert['style'] }) {
  return (
    <svg
      className={styles.alertIcon}
      width="32"
      height="32"
      viewBox="0 0 32 32"
      role="img"
      aria-label={ICON_NAMES[style]}
    >
      {style === 'stop' && (
        <>
          <circle cx="16" cy="16" r="15" fill="#e81123" />
          <path d="M10.5 10.5l11 11M21.5 10.5l-11 11" stroke="#ffffff" strokeWidth="2.6" />
        </>
      )}
      {style === 'warning' && (
        <>
          <path d="M16 2.5L30.5 28.5H1.5Z" fill="#fcd116" stroke="#c19c00" strokeLinejoin="round" />
          <path d="M16 11v9" stroke="#000000" strokeWidth="2.6" />
          <circle cx="16" cy="24" r="1.6" fill="#000000" />
        </>
      )}
      {style === 'information' && (
        <>
          <circle cx="16" cy="16" r="15" fill="#0063b1" />
          <circle cx="16" cy="9.5" r="1.9" fill="#ffffff" />
          <path d="M16 14v11" stroke="#ffffff" strokeWidth="3" />
        </>
      )}
    </svg>
  );
}

/**
 * The message box a value breaking a rule raises (Stop, Warning or
 * Information), or any other Excel message box with an alert's icon. Enter
 * presses the first button, Escape and the title bar's X press Cancel (or
 * the only button).
 */
export function ValidationAlertDialog({
  alert,
  onButton,
}: {
  alert: ValidationAlert;
  onButton: (button: AlertButton) => void;
}) {
  const [first = 'ok'] = alert.buttons;
  const dismiss = alert.buttons.includes('cancel') ? 'cancel' : first;
  return (
    <Dialog
      title={alert.title}
      width={380}
      onOk={() => onButton(first)}
      onCancel={() => onButton(dismiss)}
      buttons={
        <>
          {alert.buttons.map((button) => (
            <DialogButton key={button} primary={button === first} onClick={() => onButton(button)}>
              {LABELS[button]}
            </DialogButton>
          ))}
        </>
      }
    >
      <div className={styles.alert} role="alert">
        <AlertIcon style={alert.style} />
        <div className={styles.alertText}>
          {alert.message}
          {alert.question && <div>{alert.question}</div>}
        </div>
      </div>
    </Dialog>
  );
}
