import test from 'node:test'; import assert from 'node:assert/strict';
import { boot } from './helpers.mjs';

// v1.9 — item photo studio (free, in the browser, lazy-loaded), skeletons and last-known screens for a fast app feel
test('photo studio is served and makes no outside call (no paid API, no new vendor)', async () => {
  const b = await boot(); const c = b.client();
  const r = await c.req('/photo.js'); assert.equal(r.status, 200);
  assert.match(r.text, /window\.dkPhoto/); assert.match(r.text, /Remove background/); assert.match(r.text, /Use photo/);
  assert.doesNotMatch(r.text, /fetch\(|XMLHttpRequest|https?:\/\//, 'the photo tools never leave the phone');
});

test('app script: item photos go through the studio with the plain upload as fallback; skeletons and last-known copies are wired', async () => {
  const b = await boot(); const r = await b.client().req('/app.js');
  assert.equal(r.status, 200);
  assert.match(r.text, /studioPhoto\(file\)/); assert.match(r.text, /dataset\.photo/);
  assert.match(r.text, /cget\('items'\)/); assert.match(r.text, /cget\('me'\)/); assert.match(r.text, /dkc:/);
  assert.doesNotMatch(r.text, /<p class="muted">Loading…<\/p>/, 'no bare Loading lines left');
});
