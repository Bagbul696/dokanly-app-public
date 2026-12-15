// Test runner: builds the worker with TEST hashes (test/test-state, dummy codes
// that are safe to commit) and runs the full suite against that build, so
// `npm test` works on any machine and in CI with no local state files.
// Never deploy the build this produces — production builds set
// SETUP_CODE_SHA256 / BACKUP_KEY_SHA256 from the real codes.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ts = path.join(root, 'test/test-state');
const code = fs.readFileSync(path.join(ts, 'setup-code.txt'), 'utf8').trim();
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex');
const env = {
  ...process.env,
  SETUP_CODE_SHA256: hash(code),
  BACKUP_KEY_FILE: path.join(ts, 'backup-key.txt'),
  TEST_SETUP_CODE: code,
};
execFileSync('node', [path.join(root, 'tools/build.mjs')], { stdio: 'inherit', cwd: root, env });
const files = fs.readdirSync(path.join(root, 'test')).filter((f) => f.endsWith('.test.mjs')).map((f) => path.join('test', f));
const r = spawnSync('node', ['--test', ...files], { cwd: root, env, stdio: 'inherit' });
process.exit(r.status ?? 1);
