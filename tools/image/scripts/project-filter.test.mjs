import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  isAlwaysSkipped,
  isPrivateData,
  isSecretFile,
  redactCredentials,
  removeBrowserProfiles,
} from './project-filter.mjs';

const redact = (name, text) => redactCredentials(name, Buffer.from(text));

test('leaves out files that hold credentials, but not their templates', () => {
  for (const name of [
    '.env',
    '.env.local',
    'release.jks',
    'site.pem',
    'google-services.json',
    '.npmrc',
  ]) {
    assert.equal(isSecretFile(name), true, name);
  }
  for (const name of [
    '.env.example',
    'keyboard.js',
    'README.md',
    'monkey.png',
    'secrets.md.template',
  ]) {
    assert.equal(isSecretFile(name), false, name);
  }
});

test('never carries dependencies or macOS files', () => {
  for (const name of ['node_modules', '.DS_Store', 'Icon\r', '._photo.png']) {
    assert.equal(isAlwaysSkipped(name), true, name);
  }
  assert.equal(isAlwaysSkipped('modules'), false);
});

test('never carries folders of credentials or database dumps', () => {
  for (const name of ['.ssh', '.aws', 'secrets', 'raceDump', 'dump', 'Database Backup']) {
    assert.equal(isAlwaysSkipped(name), true, name);
  }
  assert.equal(isAlwaysSkipped('secret-file'), false);
  assert.equal(isAlwaysSkipped('dumps-parser'), false);
});

test('leaves out stored data, but not the code around it', () => {
  for (const name of [
    'vault.db',
    'sim.db-wal',
    'database.sqlite',
    'users.bson',
    'laravel.log',
    'capture.har',
    'firebase_dump.json',
    'test-accounts.xlsx',
    'settings.local.json',
    'caissa-db.archive.gz',
    'Archive.zip',
    'paper_trader.py.bak',
  ]) {
    assert.equal(isPrivateData(name), true, name);
  }
  for (const name of ['db.js', 'database.php', 'schema.sql', 'dump_firebase.py', 'logo.png']) {
    assert.equal(isPrivateData(name), false, name);
  }
});

test('removes browser profiles wherever they are, and nothing else', () => {
  const profile = () => ({ 'Local State': null, Default: { Preferences: null, Cookies: null } });
  const tree = {
    'main.py': null,
    Preferences: null,
    '.chrome_profile': profile(),
    tools: {
      whatsapp_profile: profile(),
      lonely: { Preferences: null, Cookies: null, History: null },
      Default: { 'index.js': null },
    },
    settings: { Preferences: null },
  };
  const removed = removeBrowserProfiles(tree);
  assert.deepEqual(removed.sort(), ['.chrome_profile', 'tools/lonely', 'tools/whatsapp_profile']);
  assert.deepEqual(Object.keys(tree).sort(), ['Preferences', 'main.py', 'settings', 'tools']);
  assert.deepEqual(Object.keys(tree.tools), ['Default']);
});

test('replaces known key formats and says what it found, without the value', () => {
  const key = `AIza${'x'.repeat(35)}`;
  const result = redact('firebase.js', `const firebase = { apiKey: "${key}" };`);
  assert.equal(result.text.includes(key), false);
  assert.ok(result.text.includes('REDACTED'));
  assert.ok(result.kinds.includes('Google key'));
  assert.equal(JSON.stringify(result.kinds).includes(key), false);
});

test('keeps the shape of a database URL and of an assignment', () => {
  const url = redact(
    'db.js',
    'connect("mongodb+srv://sam:hunter2hunter@cluster0.example.net/app")',
  );
  assert.equal(url.text, 'connect("mongodb+srv://sam:REDACTED@cluster0.example.net/app")');
  const php = redact('config.php', `$password = 'correct-horse';`);
  assert.equal(php.text, `$password = 'REDACTED';`);
});

test('removes tokens and the settings in scripts', () => {
  const jwt = `eyJ${'a'.repeat(20)}.${'b'.repeat(30)}.${'c'.repeat(20)}`;
  assert.equal(redact('client.ts', `const key = "${jwt}";`).text, 'const key = "REDACTED";');
  assert.equal(
    redact('deploy.sh', 'export DB_PASSWORD=hunter2hunter\nNAME=app').text,
    'export DB_PASSWORD=REDACTED\nNAME=app',
  );
  assert.equal(redact('deploy.sh', 'API_KEY=$FROM_THE_VAULT'), null);
});

test('keeps the demo passwords it is told about, and only those', () => {
  const text = `$password = 'mayura-admin';\n$pwd = 'correct-horse';`;
  const result = redactCredentials('c.php', Buffer.from(text), { keep: ['mayura-admin'] });
  assert.equal(result.text, `$password = 'mayura-admin';\n$pwd = 'REDACTED';`);
});

test('leaves values that name a setting or a version where a password would sit', () => {
  assert.equal(redact('config.php', "'DB_PASSWORD' => 'password',"), null);
  assert.equal(redact('config.php', "'ADMIN_PASSWORD' => 'admin_password',"), null);
  assert.equal(redact('package.json', '"passwd": "^1.0.0"'), null);
  assert.equal(redact('config.php', "'password' => 'Password1'").text, "'password' => 'REDACTED'");
});

test('removes a whole private key block', () => {
  const block = '-----BEGIN RSA PRIVATE KEY-----\nabc\ndef\n-----END RSA PRIVATE KEY-----';
  assert.equal(redact('deploy.sh', `before\n${block}\nafter`).text, 'before\nREDACTED\nafter');
});

test('leaves ordinary code, variables and binary files alone', () => {
  assert.equal(redact('login.js', 'const password = form.get("password");'), null);
  assert.equal(redact('config.php', '$password = $_ENV["DB_PASSWORD"];'), null);
  assert.equal(redact('input.html', '<input type="password" name="password">'), null);
  assert.equal(redactCredentials('photo.bin', Buffer.from([0x41, 0, 0x42])), null);
  assert.equal(redact('package-lock.json', '"password": "abcdefghij"'), null);
});
