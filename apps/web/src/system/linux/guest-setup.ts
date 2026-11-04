/**
 * Brings a machine up to date as it starts: the shell's prompt, greeting and
 * messages, and the name of its account. A saved machine keeps the files it
 * was created with when a newer image changes them, so these are put in place
 * from here, on fresh and saved machines alike. The copies in the image's
 * overlay are the originals.
 */
import commandHelp from '../../../../../tools/image/overlay/usr/local/libexec/nimbus/command-help?raw';
import welcome from '../../../../../tools/image/overlay/usr/local/libexec/nimbus/welcome?raw';
import services from '../../../../../tools/image/overlay/usr/local/lib/nimbus/command-help/services.sh?raw';
import profile from '../../../../../tools/image/overlay/etc/profile.d/nimbus.sh?raw';

import { enforceLocks } from '../locks';
import { getAccount, type UserAccount } from '../users';
import { machine } from '../vm/machine';

/** The machine's account. */
export const OWNER = { name: 'dinujaya', fullName: 'Dinujaya' } as const;
/** What images built before the account had a name called it. */
const OLD_NAME = 'user';
const OLD_FULL_NAME = 'Nimbus User';

const STAMP = '/etc/nimbus/shell-files';
const SYSTEM_STAMP = '/etc/nimbus/system-files';
const PROJECTS_STAMP = '/etc/nimbus/projects';
const BOOKS_STAMP = '/etc/nimbus/books';
const DOCUMENTS_STAMP = '/etc/nimbus/documents';
const VIDEOS_STAMP = '/etc/nimbus/videos';
const MUSIC_STAMP = '/etc/nimbus/music';

/** The machine's name, and what images built before the OS was renamed call it. */
const HOST = 'pepol';
const OLD_HOST = 'nimbus';
const OLD_WELCOME_TITLE = '# Welcome to Nimbus OS';
const SAMPLES = 'Pepol Sessions';
const OLD_SAMPLES = 'Nimbus Sessions';

interface GuestFile {
  path: string;
  mode: string;
  text: string;
}

export const SHELL_FILES: GuestFile[] = [
  { path: '/etc/profile.d/nimbus.sh', mode: '644', text: profile },
  { path: '/usr/local/libexec/nimbus/welcome', mode: '755', text: welcome },
  { path: '/usr/local/libexec/nimbus/command-help', mode: '755', text: commandHelp },
  { path: '/usr/local/lib/nimbus/command-help/services.sh', mode: '644', text: services },
];

/** Changes when any of the files does, so a machine is only written to once per version. */
export function shellFilesStamp(files: GuestFile[]): string {
  let hash = 0x811c9dc5;
  for (const { path, mode, text } of files) {
    for (const char of `${path}\0${mode}\0${text}\0`) {
      hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 0x01000193);
    }
  }
  return (hash >>> 0).toString(16);
}

async function installShellFiles(): Promise<void> {
  const stamp = shellFilesStamp(SHELL_FILES);
  const { stdout } = await machine.agent.exec(`cat ${STAMP} 2>/dev/null`);
  if (stdout.trim() === stamp) return;
  for (const { path, mode, text } of SHELL_FILES) {
    const folder = path.slice(0, path.lastIndexOf('/'));
    const { code, stderr } = await machine.agent.exec(
      `mkdir -p ${folder} && cat > ${path} && chmod ${mode} ${path}`,
      { stdin: text },
    );
    if (code !== 0) throw new Error(stderr);
  }
  await machine.agent.exec(`mkdir -p ${STAMP.slice(0, STAMP.lastIndexOf('/'))} && cat > ${STAMP}`, {
    stdin: `${stamp}\n`,
  });
}

/**
 * The shell script that renames the old account, keeping its id, files and any
 * full name its owner chose. Does nothing once done or if there's no such
 * account. The old home folder stays as a link, for paths apps have saved.
 */
export function renameAccountScript(): string {
  const { name, fullName } = OWNER;
  return [
    `grep -q '^${name}:' /etc/passwd && exit 0`,
    `grep -q '^${OLD_NAME}:' /etc/passwd || exit 0`,
    `sed -i -E -e 's|^${OLD_NAME}:(.*):/home/${OLD_NAME}:|${name}:\\1:/home/${name}:|' -e '/^${name}:/s|:${OLD_FULL_NAME}(,[^:]*)?:|:${fullName}:|' /etc/passwd`,
    `sed -i 's|^${OLD_NAME}:|${name}:|' /etc/shadow`,
    `sed -i -E -e 's/^${OLD_NAME}:/${name}:/' -e 's/([:,])${OLD_NAME}(,|$)/\\1${name}\\2/' /etc/group`,
    `if [ -d /home/${OLD_NAME} ] && [ ! -e /home/${name} ]; then mv /home/${OLD_NAME} /home/${name} && ln -s ${name} /home/${OLD_NAME}; fi`,
  ].join('\n');
}

/**
 * The shell script that gives a machine the OS's name, in the shell's prompt
 * and on the next start. A name its owner chose instead stays.
 */
export function renameHostScript(): string {
  return [
    `[ "$(cat /etc/hostname 2>/dev/null)" = ${OLD_HOST} ] || exit 0`,
    `echo ${HOST} > /etc/hostname`,
    `sed -i 's/ ${OLD_HOST}$/ ${HOST}/' /etc/hosts`,
    `hostname ${HOST}`,
  ].join('\n');
}

/** Retitles the welcome note, only while its title is the one the image gave it. */
export function retitleWelcomeScript(home: string): string {
  const note = `${home}/Documents/Welcome.md`;
  return [
    `[ "$(head -n 1 ${note} 2>/dev/null)" = '${OLD_WELCOME_TITLE}' ] || exit 0`,
    `sed -i '1s/Nimbus OS/Pepol OS/' ${note}`,
  ].join('\n');
}

/** Renames the system in the login message. A message its owner rewrote stays as it is. */
export function renameMotdScript(): string {
  return "sed -i 's/Welcome to Nimbus OS/Welcome to Pepol OS/' /etc/motd 2>/dev/null || exit 0";
}

/** Moves the sample songs to the folder they're now made in, unless that name is taken. */
export function renameSamplesScript(home: string): string {
  const from = `${home}/Music/${OLD_SAMPLES}`;
  const to = `${home}/Music/${SAMPLES}`;
  return `[ -d '${from}' ] && [ ! -e '${to}' ] && mv '${from}' '${to}' || exit 0`;
}

/** Runs a step that only needs doing once per version, recording the version in the guest. */
async function onceForVersion(
  stamp: string,
  step: (installed: string) => Promise<string | null>,
): Promise<void> {
  const { stdout } = await machine.agent.exec(`cat ${stamp} 2>/dev/null`);
  const version = await step(stdout.trim());
  if (version) await machine.agent.exec(`cat > ${stamp}`, { stdin: `${version}\n` });
}

/**
 * Brings the deployment's tools, projects, books and documents to this machine.
 * Trouble with one says nothing about the next, so each gets its own try.
 */
export async function addDeployedFiles(account: UserAccount): Promise<void> {
  try {
    await onceForVersion(SYSTEM_STAMP, (installed) => machine.call('addSystemFiles', installed));
    await onceForVersion(PROJECTS_STAMP, (installed) =>
      machine.call('installProjects', installed, account.home),
    );
  } catch (error) {
    console.warn('Could not add the projects', error);
  }
  try {
    await onceForVersion(BOOKS_STAMP, (installed) =>
      machine.call('installBooks', installed, account.home),
    );
  } catch (error) {
    console.warn('Could not add the books', error);
  }
  try {
    await onceForVersion(DOCUMENTS_STAMP, (installed) =>
      machine.call('installDocuments', installed, account.home),
    );
  } catch (error) {
    console.warn('Could not add the documents', error);
  }
  try {
    await onceForVersion(VIDEOS_STAMP, (installed) =>
      machine.call('installVideos', installed, account.home),
    );
  } catch (error) {
    console.warn('Could not add the films', error);
  }
  try {
    await onceForVersion(MUSIC_STAMP, (installed) =>
      machine.call('installMusic', installed, account.home),
    );
  } catch (error) {
    console.warn('Could not add the music', error);
  }
  try {
    // The packs may have just added some of the protected folders.
    await enforceLocks(account.home);
  } catch (error) {
    console.warn('Could not lock the protected folders', error);
  }
}

/**
 * Puts the files and account right, and returns the account to sign in to.
 * Null when that fails: a machine that can't be updated must still start.
 */
export async function prepareGuest(): Promise<UserAccount | null> {
  try {
    await installShellFiles();
    await machine.agent.exec(renameHostScript());
    await machine.agent.exec(renameMotdScript());
    await machine.agent.exec(renameAccountScript());
    const account = await getAccount(OWNER.name);
    if (account) {
      await enforceLocks(account.home);
      await machine.agent.exec(retitleWelcomeScript(account.home), { user: account.name });
      await machine.agent.exec(renameSamplesScript(account.home), { user: account.name });
    }
    // In the background, so that a start never waits for them.
    if (account) void addDeployedFiles(account);
    return account;
  } catch (error) {
    console.warn('Could not update the machine', error);
    return null;
  }
}
