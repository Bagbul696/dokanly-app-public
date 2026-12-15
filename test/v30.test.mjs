import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, signup, item, setShop } from './helpers.mjs';

// Calculator Billing (Bagbul 2026-12-08: "Calculator Biling") — amount lines instead of products,
// real bills in the same series: History, day-close, reports and baki include them; stock never moves.

const calc = (c, body) => c.req('/api/app/bills', { method: 'POST', body });

test('calc math: expressions evaluate safely, labels read like the bill', async () => {
  const b = await bootPlatform();
  const { calcEval, calcLabel } = b.I;
  assert.equal(calcEval('120'), 120);
  assert.equal(calcEval('3×50'), 150);
  assert.equal(calcEval('120+80'), 200);
  assert.equal(calcEval('200−30'), 170);
  assert.equal(calcEval('2+3×4'), 14, '× before +');
  assert.equal(calcEval('10.5+2.25'), 12.75);
  assert.equal(calcEval('100-250'), -150);
  for (const bad of ['', '12+', 'abc', '1..2', '5++3', '3×', '+5', '5;drop', '999999999999999999999999999999999999999999999999999999999999999']) assert.equal(calcEval(bad), null, JSON.stringify(bad));
  assert.equal(calcLabel('3x50'), '3 × 50');
  assert.equal(calcLabel('120'), '', 'plain amount has no expression label');
});

test('calculator bill (cash): real bill, amount lines, stock untouched, history + day-close include it', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v30-calc' });
  const pid = await item(c, { name: 'Stock Widget', stock: 7 });
  const r = await calc(c, { calc_lines: [{ amount: 120 }, { amount: 80 }, { expr: '3×50' }], pay_mode: 'cash' });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.subtotal, 350); assert.equal(r.json.total, 350); assert.equal(r.json.paid, 350); assert.equal(r.json.due, 0);
  assert.equal(r.json.calc, true);
  const det = (await c.req('/api/app/bills/' + r.json.id)).json;
  assert.equal(det.bill.channel, 'calc');
  assert.deepEqual(det.items.map((i) => i.name), ['Amount ₹120', 'Amount ₹80', '3 × 50']);
  assert.ok(det.items.every((i) => !i.product_id), 'amount lines carry no product');
  const it = (await c.req('/api/app/items/' + pid)).json;
  assert.equal(it.item.stock, 7, 'stock untouched');
  const hist = (await c.req('/api/app/bills')).json;
  assert.ok(hist.bills.some((x) => x.id === r.json.id && x.no === r.json.no), 'bill is in History list');
  const dc = (await c.req('/api/app/day-close')).json;
  assert.equal(dc.cash, 350, 'day-close cash includes the calculator bill');
  assert.equal(dc.sales, 350); assert.equal(dc.bills, 1);
  const rep = (await c.req('/api/app/reports?range=today')).json;
  assert.equal(rep.report.counter.sales, 350, 'reports include it');
  // public bill page renders the amount lines
  const page = await b.client().req('/b/' + r.json.token);
  assert.equal(page.status, 200); assert.match(page.text, /3 × 50/); assert.match(page.text, /Amount ₹120/);
});

test('calculator bill: discount, due goes to baki, split parts land in the right buckets', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v30-due' });
  const r = await calc(c, { calc_lines: [{ amount: 200 }, { amount: 100 }], discount: 50, pay_mode: 'due', paid: 100, customer_name: 'Rahim Uddin', phone: '9800012345' });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.total, 250); assert.equal(r.json.paid, 100); assert.equal(r.json.due, 150);
  const parties = (await c.req('/api/app/parties?type=customer')).json;
  const p = parties.parties.find((x) => x.phone === '9800012345');
  assert.ok(p, 'customer created for baki'); assert.equal(p.balance, 150, 'baki balance is the due');
  const s = await calc(c, { calc_lines: [{ amount: 300 }], split: { cash: 100, upi: 150, due: 50 }, customer_name: 'Rahim Uddin', phone: '9800012345' });
  assert.equal(s.status, 200, s.text);
  assert.equal(s.json.total, 300); assert.equal(s.json.paid, 250); assert.equal(s.json.due, 50);
  const rep = (await c.req('/api/app/reports?range=today')).json;
  assert.equal(rep.report.counter.sales, 550, 'both calculator bills count in sales');
  assert.equal(rep.report.counter.cash, 100, 'split cash part counted as cash (due-bill paid-now stays in the due bucket, same as item bills)');
  assert.equal(rep.report.counter.upi, 150, 'split UPI part counted as UPI');
  assert.equal(rep.report.counter.due, 200);
  const parties2 = (await c.req('/api/app/parties?type=customer')).json;
  assert.equal(parties2.parties.find((x) => x.phone === '9800012345').balance, 200, 'baki now 150 + 50');
});

test('calculator bill: offline retry with the same client_ref returns the same bill (no duplicate)', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v30-idem' });
  const body = { calc_lines: [{ amount: 250 }], pay_mode: 'cash', client_ref: 'abcdef0123456789abcdef0123456789' };
  const r1 = await calc(c, body); assert.equal(r1.status, 200, r1.text);
  const r2 = await calc(c, body); assert.equal(r2.status, 200, r2.text);
  assert.equal(r2.json.id, r1.json.id); assert.equal(r2.json.existing, true);
  const hist = (await c.req('/api/app/bills')).json;
  assert.equal(hist.bills.length, 1, 'only one bill after retry');
});

test('calculator bill: void works and never touches stock; bad amounts are refused', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v30-void' });
  const pid = await item(c, { name: 'Void Widget', stock: 4 });
  const r = await calc(c, { calc_lines: [{ amount: 90 }], pay_mode: 'cash' });
  assert.equal(r.status, 200, r.text);
  const v = await c.req('/api/app/bills/' + r.json.id + '/void', { method: 'POST', body: {} });
  assert.equal(v.status, 200, v.text);
  const it = (await c.req('/api/app/items/' + pid)).json;
  assert.equal(it.item.stock, 4, 'stock still untouched after void');
  const dc = (await c.req('/api/app/day-close')).json;
  assert.equal(dc.sales, 0, 'voided bill leaves day totals');
  for (const badBody of [{ calc_lines: [], pay_mode: 'cash' }, { calc_lines: [{ amount: 0 }], pay_mode: 'cash' }, { calc_lines: [{ amount: -5 }], pay_mode: 'cash' }, { calc_lines: [{ expr: '3×' }], pay_mode: 'cash' }, { calc_lines: [{ amount: 100 }], pay_mode: 'due' }]) {
    const x = await calc(c, badBody);
    assert.equal(x.status, 400, JSON.stringify(badBody) + ' -> ' + x.text);
  }
});

test('calculator bill: GST applies the same as item bills when GST is on', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v30-gst' });
  await setShop(c, { gst_on: '1', gst_rate: '18', gst_inclusive: '1', gstin: '19ABCDE1234F1Z5' });
  const r = await calc(c, { calc_lines: [{ amount: 118 }], pay_mode: 'cash' });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.total, 118, 'inclusive GST keeps the total');
  assert.ok(r.json.tax && r.json.tax.tax === 18, 'tax split recorded: ' + JSON.stringify(r.json.tax));
  assert.ok(r.json.invoice_no, 'GST invoice number issued');
});

test('calculator screen ships: keypad, entries, offline queue and help', async () => {
  const b = await bootPlatform();
  const js = (await b.client().req('/app.js')).text;
  assert.match(js, /vCalcBill/);
  assert.match(js, /calcbill/);
  assert.match(js, /Calculator Bill/);
  assert.match(js, /calc_lines/);
  assert.match(js, /calckeys/);
  assert.match(js, /Add amount/);
  assert.match(js, /dk_calc_draft/);
  assert.match(js, /Calc Bill/, 'Home quick action');
  assert.match(js, /Calculator Bill\?/, 'Help entry');
  assert.match(js, /doneqr/, 'UPI QR on the saved-bill screen');
  const css = (await b.client().req('/app.css')).text;
  assert.match(css, /\.calckeys\{/);
  assert.match(css, /\.calcdisp\{/);
});
