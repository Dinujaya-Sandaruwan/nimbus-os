import { useEffect, useState } from 'react';

import { Avatar } from '@/components/avatar/Avatar';
import { useWindow } from '@/shell/window/WindowContext';
import { showDialog } from '@/stores/dialogs';
import { notify } from '@/stores/notifications';
import { useSessionStore } from '@/stores/session';
import { logOut } from '@/system/power';
import {
  getAccount,
  isValidFullName,
  setFullName,
  setPassword,
  verifyPassword,
  type UserAccount,
} from '@/system/users';

import { Button, Group, Row } from '../controls';
import styles from '../Settings.module.css';

function PasswordForm({ account, onDone }: { account: UserAccount; onDone: () => void }) {
  const window = useWindow();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (next !== confirm) {
      setError('The new passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      if (account.hasPassword && !(await verifyPassword(account.name, current))) {
        setError('The current password is not correct.');
        return;
      }
      if (!next) {
        const ok = await showDialog({
          title: 'Remove the password?',
          message: 'Anyone using this browser will be able to log in and use sudo-like tools.',
          windowId: window.id,
          buttons: [
            { label: 'Cancel', value: false, role: 'cancel' },
            { label: 'Remove Password', value: true, role: 'destructive' },
          ],
        });
        if (!ok) return;
      }
      await setPassword(account.name, next);
      notify({ appId: 'settings', title: next ? 'Password changed' : 'Password removed' });
      onDone();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={styles.form} onSubmit={(event) => void submit(event)}>
      {account.hasPassword && (
        <label>
          Current password
          <input
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
            autoFocus
          />
        </label>
      )}
      <label>
        New password
        <input
          type="password"
          autoComplete="new-password"
          value={next}
          onChange={(event) => setNext(event.target.value)}
          autoFocus={!account.hasPassword}
        />
      </label>
      <label>
        Verify
        <input
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
        />
      </label>
      {error && (
        <p className={styles.formError} role="alert">
          {error}
        </p>
      )}
      <div className={styles.formButtons}>
        <Button onClick={onDone}>Cancel</Button>
        <Button type="submit" kind="primary" disabled={busy}>
          {next || !account.hasPassword ? 'Change Password' : 'Remove Password'}
        </Button>
      </div>
    </form>
  );
}

export function UsersPane() {
  const user = useSessionStore((s) => s.user);
  const displayName = useSessionStore((s) => s.displayName);
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [name, setName] = useState(displayName);
  const [changingPassword, setChangingPassword] = useState(false);
  const [version, setVersion] = useState(0);
  const [nameError, setNameError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getAccount(user).then((result) => !cancelled && setAccount(result));
    return () => {
      cancelled = true;
    };
  }, [user, version]);

  const saveName = async () => {
    setNameError(null);
    if (!isValidFullName(name)) {
      setNameError('Names cannot be empty or contain “:”, “,” or “\\”.');
      return;
    }
    try {
      await setFullName(user, name);
      useSessionStore.getState().setUser(user, name.trim());
    } catch (error) {
      setNameError(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <>
      <div className={styles.profile}>
        <Avatar name={displayName} size={72} />
        <div>
          <strong>{displayName}</strong>
          <small>
            {user}
            {account?.groups.includes(10) ? ' · Administrator' : ''}
          </small>
        </div>
      </div>
      <Group>
        <Row label="Full name" htmlFor="settings-full-name">
          <div className={styles.inline}>
            <input
              id="settings-full-name"
              className={styles.textField}
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void saveName();
              }}
            />
            <Button disabled={name.trim() === displayName} onClick={() => void saveName()}>
              Save
            </Button>
          </div>
        </Row>
        {nameError && <p className={styles.formError}>{nameError}</p>}
        <Row label="Account name" description="Used in the Terminal and for your home folder.">
          <code>{user}</code>
        </Row>
      </Group>
      <Group title="Login">
        {changingPassword && account ? (
          <PasswordForm
            account={account}
            onDone={() => {
              setChangingPassword(false);
              setVersion((v) => v + 1);
            }}
          />
        ) : (
          <Row
            label="Password"
            description={
              account?.hasPassword
                ? 'Required to log in and unlock the screen.'
                : 'No password is set; anyone can log in.'
            }
          >
            <Button disabled={!account} onClick={() => setChangingPassword(true)}>
              {account?.hasPassword ? 'Change…' : 'Set Password…'}
            </Button>
          </Row>
        )}
        <Row label="Log out" description="Closes your apps and returns to the login screen.">
          <Button onClick={() => void logOut()}>Log Out…</Button>
        </Row>
      </Group>
    </>
  );
}
