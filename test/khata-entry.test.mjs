import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, signup } from './helpers.mjs';

// Khata manual entries (Khatabook-style gave/got) on parties/:id/entry.
// Balance = SUM(ledger.amount); + = customer owes us / we owe supplier.
// gave/got are from the shop's side: customer gave +amt, got -amt;
// supplier gave -amt (we paid them), got +amt (goods/money taken from them).
const DAY = 86400e3;
async function party(c, body) {
  const r = await c.req('/api/app/parties', { method: 'POST', body });
  assert.equal(r.status, 200, r.text); return r.json.id;
}
const entry = (c, pid, body) => c.req(`/api/app/parties/${pid}/entry`, { method: 'POST', body });
const getParty = async (c, pid) => { const r = await c.req(`/api/app/parties/${pid}`); assert.equal(r.status, 200, r.text); return r.json; };

test('khata customer: gave increases due, got decreases, running balance chronological (incl. backdated)', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'khata-cust' });
  const pid = await party(c, { name: 'Rahim', phone: '9876543210', type: 'customer' });
  const t0 = Date.now() - 10 * DAY;
  const e1 = await entry(c, pid, { kind: 'gave', amount: 500, at: t0, note: 'Rice bag' });
  assert.equal(e1.status, 200, e1.text); assert.equal(e1.json.balance, 500); assert.ok(e1.json.id);
  const e2 = await entry(c, pid, { kind: 'gave', amount: 200, at: t0 + 2 * DAY });
  assert.equal(e2.json.balance, 700);
  const e3 = await entry(c, pid, { kind: 'got', amount: 300, at: t0 + 3 * DAY, note: 'Cash' });
  assert.equal(e3.json.balance, 400);
  // backdated entry between e1 and e2: balance drops, running must follow date order, not insert order
  const e4 = await entry(c, pid, { kind: 'got', amount: 100, at: t0 + DAY });
  assert.equal(e4.json.balance, 300);

  const g = await getParty(c, pid);
  assert.equal(g.balance, 300);
  assert.equal(g.ledger.length, 4);
  const byId = Object.fromEntries(g.ledger.map((x) => [x.id, x]));
  assert.equal(byId[e1.json.id].amount, 500); assert.equal(byId[e1.json.id].running, 500);
  assert.equal(byId[e4.json.id].amount, -100); assert.equal(byId[e4.json.id].running, 400);
  assert.equal(byId[e2.json.id].amount, 200); assert.equal(byId[e2.json.id].running, 600);
  assert.equal(byId[e3.json.id].amount, -300); assert.equal(byId[e3.json.id].running, 300);
  assert.equal(byId[e1.json.id].note, 'Rice bag');
  // newest first by date
  assert.deepEqual(g.ledger.map((x) => x.id), [e3.json.id, e2.json.id, e4.json.id, e1.json.id]);
  // existing fields still present
  for (const k of ['id', 'amount', 'kind', 'ref', 'note', 'at', 'running']) assert.ok(k in g.ledger[0], k);
  assert.ok(g.party && 'coins' in g && 'coin_ledger' in g);

  // got more than due = advance (negative balance), allowed like Khatabook
  const e5 = await entry(c, pid, { kind: 'got', amount: 500, at: t0 + 4 * DAY });
  assert.equal(e5.json.balance, -200);
  const list = await c.req('/api/app/parties?type=customer');
  assert.equal(list.json.parties.find((x) => x.id === pid).balance, -200);
});

test('khata supplier: got increases what we owe, gave (paid) decreases it', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'khata-supp' });
  const pid = await party(c, { name: 'Wholesale Co', phone: '9876543211', type: 'supplier', opening: 900 });
  assert.equal((await getParty(c, pid)).balance, 900); // we owe 900
  const g1 = await entry(c, pid, { kind: 'got', amount: 100, note: 'Goods taken' });
  assert.equal(g1.json.balance, 1000);
  const g2 = await entry(c, pid, { kind: 'gave', amount: 400, note: 'Paid cash' });
  assert.equal(g2.json.balance, 600);
  const g = await getParty(c, pid);
  const byId = Object.fromEntries(g.ledger.map((x) => [x.id, x]));
  assert.equal(byId[g1.json.id].amount, 100); // + : owe more
  assert.equal(byId[g2.json.id].amount, -400); // - : owe less
  const list = await c.req('/api/app/parties?type=supplier');
  assert.equal(list.json.parties.find((x) => x.id === pid).balance, 600);
  const money = await c.req('/api/app/money?range=today');
  assert.equal(money.json.dues.pay, 600);
});

test('khata edit + delete manual entries (gave/got/opening/payment/paid), balance after each', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'khata-edit' });
  const pid = await party(c, { name: 'Karim', phone: '9876543212', type: 'customer', opening: 1000 });
  const openingId = (await getParty(c, pid)).ledger[0].id;
  const gave = await entry(c, pid, { kind: 'gave', amount: 500 }); assert.equal(gave.json.balance, 1500);
  const got = await entry(c, pid, { kind: 'got', amount: 200 }); assert.equal(got.json.balance, 1300);

  let r = await c.req(`/api/app/parties/${pid}/entry/${gave.json.id}`, { method: 'PUT', body: { amount: 600 } });
  assert.equal(r.status, 200, r.text); assert.equal(r.json.balance, 1400);
  r = await c.req(`/api/app/parties/${pid}/entry/${got.json.id}`, { method: 'PUT', body: { kind: 'gave' } }); // flip got -> gave, same amount
  assert.equal(r.json.balance, 1800);
  r = await c.req(`/api/app/parties/${pid}/entry/${got.json.id}`, { method: 'PUT', body: { note: 'Fixed note', at: Date.now() - DAY } }); // note/date only
  assert.equal(r.json.balance, 1800);
  let g = await getParty(c, pid);
  assert.equal(g.ledger.find((x) => x.id === got.json.id).note, 'Fixed note');
  r = await c.req(`/api/app/parties/${pid}/entry/${openingId}`, { method: 'PUT', body: { amount: 800 } }); // opening is manual
  assert.equal(r.json.balance, 1600);
  r = await c.req(`/api/app/parties/${pid}/entry/${got.json.id}`, { method: 'DELETE' });
  assert.equal(r.status, 200, r.text); assert.equal(r.json.balance, 1400);
  assert.equal((await getParty(c, pid)).ledger.length, 2);

  // payment entry made by the old /pay route is manual too
  r = await c.req(`/api/app/parties/${pid}/pay`, { method: 'POST', body: { amount: 300 } });
  assert.equal(r.status, 200, r.text); assert.equal(r.json.balance, 1100);
  g = await getParty(c, pid);
  const payId = g.ledger.find((x) => x.kind === 'payment').id;
  r = await c.req(`/api/app/parties/${pid}/entry/${payId}`, { method: 'PUT', body: { amount: 400 } });
  assert.equal(r.json.balance, 1000);
  r = await c.req(`/api/app/parties/${pid}/entry/${payId}`, { method: 'DELETE' });
  assert.equal(r.json.balance, 1400);

  // supplier 'paid' entry keeps its negative sign when edited
  const sid2 = await party(c, { name: 'Supp B', phone: '9876543213', type: 'supplier', opening: 500 });
  r = await c.req(`/api/app/parties/${sid2}/pay`, { method: 'POST', body: { amount: 200 } });
  assert.equal(r.json.balance, 300);
  const paidId = (await getParty(c, sid2)).ledger.find((x) => x.kind === 'paid').id;
  r = await c.req(`/api/app/parties/${sid2}/entry/${paidId}`, { method: 'PUT', body: { amount: 100 } });
  assert.equal(r.json.balance, 400);

  // audit log recorded add/edit/delete
  const actions = b.env.DB.raw.prepare(`SELECT action FROM audit WHERE action LIKE 'khata-%'`).all().map((x) => x.action);
  assert.ok(actions.includes('khata-add') && actions.includes('khata-edit') && actions.includes('khata-delete'), actions.join(','));
});

test('khata refuses edit/delete of bill/order/purchase/settlement-linked entries', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'khata-linked' });
  const pid = await party(c, { name: 'Linked', phone: '9876543214', type: 'customer' });
  const shopId = b.env.DB.raw.prepare(`SELECT shop_id FROM parties WHERE id=?`).get(pid).shop_id;
  const ins = b.env.DB.raw.prepare(`INSERT INTO ledger (shop_id, party_id, amount, kind, ref, note, at) VALUES (?, ?, ?, ?, ?, ?, ?)`);
  for (const kind of ['bill', 'bill-void', 'bill-restore', 'purchase', 'settlement']) {
    const id = ins.run(shopId, pid, 250, kind, 'bill:1', 'linked', Date.now()).lastInsertRowid;
    const put = await c.req(`/api/app/parties/${pid}/entry/${id}`, { method: 'PUT', body: { amount: 1 } });
    assert.equal(put.status, 409, kind + ' ' + put.text); assert.match(put.json.error, /bill\/order/);
    const del = await c.req(`/api/app/parties/${pid}/entry/${id}`, { method: 'DELETE' });
    assert.equal(del.status, 409, kind + ' ' + del.text);
    assert.equal(b.env.DB.raw.prepare(`SELECT amount FROM ledger WHERE id=?`).get(id).amount, 250);
  }
  // changing a manual entry INTO a linked kind is refused too
  const e = await entry(c, pid, { kind: 'gave', amount: 10 });
  const r = await c.req(`/api/app/parties/${pid}/entry/${e.json.id}`, { method: 'PUT', body: { kind: 'bill' } });
  assert.equal(r.status, 400);
});

test('khata cross-shop / cross-party entry access refused (IDOR)', async () => {
  const b = await bootPlatform();
  const a = await signup(b, { slug: 'khata-shop-a' });
  const pidA = await party(a, { name: 'A Cust', phone: '9876543215', type: 'customer' });
  const pidA2 = await party(a, { name: 'A Cust 2', phone: '9876543216', type: 'customer' });
  const e = await entry(a, pidA, { kind: 'gave', amount: 700 });
  assert.equal(e.json.balance, 700);

  const other = await signup(b, { slug: 'khata-shop-b' });
  const pidB = await party(other, { name: 'B Cust', phone: '9876543217', type: 'customer' });
  // other shop cannot touch A's entry, under its own party or A's party id
  for (const [client, pid] of [[other, pidB], [other, pidA], [a, pidA2]]) {
    const put = await client.req(`/api/app/parties/${pid}/entry/${e.json.id}`, { method: 'PUT', body: { amount: 1 } });
    assert.equal(put.status, 404, put.text);
    const del = await client.req(`/api/app/parties/${pid}/entry/${e.json.id}`, { method: 'DELETE' });
    assert.equal(del.status, 404, del.text);
  }
  const post = await entry(other, pidA, { kind: 'gave', amount: 1 });
  assert.equal(post.status, 404);
  const get = await other.req(`/api/app/parties/${pidA}`);
  assert.equal(get.status, 404);
  assert.equal((await getParty(a, pidA)).balance, 700); // untouched
});

test('khata validation errors leave balance unchanged', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'khata-valid' });
  const pid = await party(c, { name: 'Valid', phone: '9876543218', type: 'customer', opening: 100 });
  const badBodies = [
    { amount: 10 }, { kind: 'paid', amount: 10 }, { kind: 'GAVE', amount: 10 },
    { kind: 'gave' }, { kind: 'gave', amount: 0 }, { kind: 'gave', amount: -5 },
    { kind: 'gave', amount: 'abc' }, { kind: 'gave', amount: null }, { kind: 'gave', amount: true },
    { kind: 'gave', amount: 10000001 },
    { kind: 'gave', amount: 10, note: 'x'.repeat(201) }, { kind: 'gave', amount: 10, note: 123 },
    { kind: 'gave', amount: 10, at: Date.now() + 2 * DAY },
    { kind: 'gave', amount: 10, at: Date.UTC(2019, 11, 31) },
    { kind: 'gave', amount: 10, at: 'not-a-date' },
  ];
  for (const body of badBodies) {
    const r = await entry(c, pid, body);
    assert.equal(r.status, 400, JSON.stringify(body) + ' -> ' + r.text);
    assert.equal(r.json.ok, false);
  }
  assert.equal((await getParty(c, pid)).balance, 100);

  const e = await entry(c, pid, { kind: 'gave', amount: 50, note: 'x'.repeat(200), at: Date.now() + 3600e3 }); // boundary ok
  assert.equal(e.status, 200, e.text); assert.equal(e.json.balance, 150);
  for (const body of [{ amount: 0 }, { amount: -1 }, { kind: 'nope' }, { note: 'y'.repeat(201) }, { at: Date.now() + 2 * DAY }]) {
    const r = await c.req(`/api/app/parties/${pid}/entry/${e.json.id}`, { method: 'PUT', body });
    assert.equal(r.status, 400, JSON.stringify(body) + ' -> ' + r.text);
  }
  assert.equal((await getParty(c, pid)).balance, 150);
  assert.equal((await c.req(`/api/app/parties/${pid}/entry/999999`, { method: 'DELETE' })).status, 404);
  assert.equal((await c.req(`/api/app/parties/${pid}/entry/abc`, { method: 'DELETE' })).status, 404);
  assert.equal((await entry(c, 999999, { kind: 'gave', amount: 10 })).status, 404);
});

test('khata running balance + total stay correct beyond the 200-row window', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'khata-long' });
  const pid = await party(c, { name: 'Long Khata', phone: '9876543219', type: 'customer' });
  const shopId = b.env.DB.raw.prepare(`SELECT shop_id FROM parties WHERE id=?`).get(pid).shop_id;
  const ins = b.env.DB.raw.prepare(`INSERT INTO ledger (shop_id, party_id, amount, kind, note, at) VALUES (?, ?, 1, 'gave', 'You gave', ?)`);
  const t0 = Date.now() - 300 * DAY;
  for (let i = 0; i < 205; i++) ins.run(shopId, pid, t0 + i * DAY);
  const g = await getParty(c, pid);
  assert.equal(g.balance, 205);
  assert.equal(g.ledger.length, 200);
  assert.equal(g.ledger[0].running, 205); // newest
  assert.equal(g.ledger[199].running, 6); // oldest returned = 5 older rows folded into base + itself
});
