// Release gate: build → full test suite → publish site/ only if every test passed.  usage: npm run release
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync, spawnSync } from 'node:child_process';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'); const SLUG = process.env.SLUG || 'bagbulshops';
execFileSync('node', [path.join(root, 'tools/build.mjs')], { stdio: 'inherit', cwd: root });
const files = fs.readdirSync(path.join(root, 'test')).filter((f) => f.endsWith('.test.mjs')).map((f) => path.join('test', f));
const r = spawnSync('node', ['--test', '--test-reporter=tap', ...files], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
const num = (k) => Number((new RegExp('^# ' + k + ' (\\d+)$', 'm').exec(r.stdout) || [])[1]);
console.log(`tests ${num('tests')} · pass ${num('pass')} · fail ${num('fail')}`);
if (r.status !== 0 || num('fail') || num('pass') !== num('tests')) { console.error(r.stdout.split('\n').filter((l) => /not ok|error|Error/.test(l)).slice(0, 40).join('\n')); console.error('RELEASE REFUSED: not every test passed'); process.exit(1); }
if (process.argv.includes('--dry-run')) process.exit(0);
const out = execFileSync('node', ['tools/publish-cli.mjs', 'site.publish', JSON.stringify({ slug: SLUG, source_dir: path.join(root, 'site'), title: 'Dokanly' })], { encoding: 'utf8', maxBuffer: 1 << 26 });
const j = JSON.parse(out); fs.mkdirSync(path.join(root, 'release'), { recursive: true });
fs.appendFileSync(path.join(root, 'release/history.jsonl'), JSON.stringify({ at: new Date().toISOString(), tests: num('tests'), ok: j.ok, status: j.result && j.result.status, url: j.result && j.result.url }) + '\n');
console.log(j.ok ? `published: ${j.result.url} · ${j.result.status}` : 'PUBLISH FAILED: ' + out.slice(0, 1500)); process.exit(j.ok ? 0 : 1);
