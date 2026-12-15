import test from 'node:test'; import assert from 'node:assert/strict';
import { boot } from './helpers.mjs';

// v1.10 — every main screen opens with the copy saved on this phone (stale-while-revalidate), reads have a deadline, copies never cross shops
test('app script: main screens paint saved copies first and refresh behind them', async () => {
  const b = await boot(); const r = await b.client().req('/app.js');
  assert.equal(r.status, 200);
  assert.match(r.text, /async function swr\(key, path, paint, alive\)/);
  for (const k of ["swr('dashboard'", "swr(key, 'history?'", "swr('dues', 'dues'", "swr('parties:' + type", "swr('reports:' + rg", "swr('bills:' + d0"]) assert.ok(r.text.includes(k), 'screen wired: ' + k);
  assert.match(r.text, /function paintHome\(d, right, mark\)/);
  assert.match(r.text, /saved\.shop === ME\.shop\.id/, 'a copy saved for another shop is never shown');
  assert.match(r.text, /v\.shop === ME\.shop\.id \? v\.data : undefined/);
  assert.match(r.text, /Showing what was saved on this phone/);
});

test('app script: reads have a 20s deadline, writes a generous 60s one; a dead session clears saved copies', async () => {
  const b = await boot(); const r = await b.client().req('/app.js');
  assert.match(r.text, /new AbortController\(\)/); assert.match(r.text, /setTimeout\(\(\) => ac\.abort\(\), opt\.timeout \|\| \(read \? 20000 : 60000\)\)/);
  assert.match(r.text, /const read = init\.method === 'GET'/);
  assert.match(r.text, /if \(r\.status === 401\) \{ if \(to\) clearTimeout\(to\); clearSaved\(\);/);
  assert.match(r.text, /Slow or no connection right now\./);
  assert.match(r.text, /function clearSaved\(\)/);
});

test('service worker: pages-v18 is live and pages-v17 is dropped', async () => {
  const b = await boot(); const r = await b.client().req('/sw.js');
  if (r.status === 200) { assert.match(r.text, /const PC = 'pages-v18'/); assert.match(r.text, /k === 'pages-v17'/); assert.doesNotMatch(r.text, /const PC = 'pages-v17'/); }
});

test('stylesheet: the quiet updating line and the slow-connection note are styled, light and dark', async () => {
  const b = await boot(); const r = await b.client().req('/app.css');
  assert.equal(r.status, 200);
  assert.match(r.text, /\.swrh\{/); assert.match(r.text, /\.swrh\.warn\{/); assert.match(r.text, /\[data-theme=dark\] \.swrh/);
});
