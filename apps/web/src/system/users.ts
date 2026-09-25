/**
 * Linux user accounts, read and changed through the guest agent so that
 * the desktop and the shell always agree on who exists and which password
 * is valid.
 */
import { machine } from './vm/machine';

export interface UserAccount {
  name: string;
  fullName: string;
  uid: number;
  gid: number;
  /** Every group the user belongs to, primary group first. */
  groups: number[];
  home: string;
  shell: string;
  hasPassword: boolean;
}

const USER_NAME = /^[a-z_][a-z0-9_-]{0,31}$/;

export function isValidUserName(name: string): boolean {
  return USER_NAME.test(name);
}

function assertUserName(name: string): void {
  if (!isValidUserName(name)) throw new Error(`Invalid user name: ${name}`);
}

/** Parses one /etc/passwd line plus the matching /etc/shadow hash field. */
export function parseAccount(
  passwdLine: string,
  shadowHash: string,
  groupIds = '',
): UserAccount | null {
  const [name, , uid, gid, gecos, home, shell] = passwdLine.split(':');
  if (!name || uid === undefined || home === undefined) return null;
  const primary = Number(gid ?? uid);
  const groups = [
    primary,
    ...groupIds
      .split(/\s+/)
      .filter(Boolean)
      .map(Number)
      .filter((group) => group !== primary),
  ];
  const fullName = gecos?.split(',')[0] ?? '';
  return {
    name,
    fullName: fullName === '' ? name : fullName,
    uid: Number(uid),
    gid: primary,
    groups,
    home,
    shell: shell ?? '/bin/sh',
    hasPassword: shadowHash !== '' && !shadowHash.startsWith('!') && shadowHash !== '*',
  };
}

export async function getAccount(name: string): Promise<UserAccount | null> {
  assertUserName(name);
  const { code, stdout } = await machine.agent.exec(
    `grep "^${name}:" /etc/passwd; grep "^${name}:" /etc/shadow | cut -d: -f2; id -G ${name}`,
  );
  if (code !== 0) return null;
  const [passwd = '', hash = '', groups = ''] = stdout.split('\n');
  return parseAccount(passwd, hash, groups);
}

/**
 * Checks a password against /etc/shadow inside the guest. The password is
 * passed on stdin so it never shows up in a process list.
 */
export async function verifyPassword(name: string, password: string): Promise<boolean> {
  assertUserName(name);
  const script = [
    `hash=$(grep "^${name}:" /etc/shadow | cut -d: -f2)`,
    '[ -z "$hash" ] && exit 0',
    'case "$hash" in \\$6\\$*) algo=sha512;; \\$5\\$*) algo=sha256;; \\$1\\$*) algo=md5;; *) exit 1;; esac',
    'salt=$(echo "$hash" | cut -d\\$ -f3)',
    '[ "$(cryptpw -m "$algo" -S "$salt")" = "$hash" ]',
  ].join('\n');
  const { code } = await machine.agent.exec(script, { stdin: `${password}\n` });
  return code === 0;
}

/** Sets (or with an empty string removes) a user's password. */
export async function setPassword(name: string, password: string): Promise<void> {
  assertUserName(name);
  const { code, stderr } = password
    ? await machine.agent.exec('chpasswd', { stdin: `${name}:${password}\n` })
    : await machine.agent.exec(`passwd -d ${name}`);
  if (code !== 0) throw new Error(stderr.trim() || 'Could not change the password');
}
