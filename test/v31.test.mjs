import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import path from 'node:path';
import { boot, bootPlatform, signup, item, setShop } from './helpers.mjs';

// v2.0.4 — Maroon Gold redesign: Home/Tools/Users/Khata/Money/Quotation/Accounting/GST

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const appJs = fs.readFileSync(path.join(root, 'src/public/app.js'), 'utf8');
const appCss = fs.readFileSync(path.join(root, 'src/public/app.css'), 'utf8');

test('v2.0.4 pure rules: ageing FIFO, trial balance, HSN, users merge', async () => {
  const { I } = await boot();
  assert.equal(I.APP_VERSION, '2.3.0');
  const t = Date.now();
  const a = I.ageingBuckets([{ amount: 100, at: t - 100 * 86400e3, id: 1 }, { amount: 50, at: t - 10 * 86400e3, id: 2 }, { amount: -80, at: t - 5 * 86400e3, id: 3 }], t);
  assert.equal(a.balance, 70); assert.equal(a.buckets['90+'], 20); assert.equal(a.buckets['0-30'], 50);
  const tb = I.trialBalanceFromEntries([{ debit: 'Cash', credit: 'Sales', amount: 100 }, { debit: 'Expense: Rent', credit: 'Cash', amount: 30 }]);
  assert.equal(tb.total_debit, tb.total_credit); assert.equal(tb.rows.find((x) => x.account === 'Cash').balance, 70);
  const h = I.hsnSummaryCalc([{ hsn: '6109', qty: 2, amount: 236, rate: 18, inclusive: true }, { hsn: '', qty: 1, amount: 100, rate: 0, inclusive: true }]);
  assert.equal(h.find((x) => x.hsn === '6109').taxable, 200); assert.equal(h.find((x) => x.hsn === '6109').tax, 36); assert.equal(h.find((x) => x.hsn === '—').taxable, 100);
  const merged = I.mergeUsersCalc([{ party_id: 7, name: 'Rahim', phone: '9876543210', baki: 300, coins: 40 }], [{ customer_id: 9, name: 'Rahim Uddin', phone: '+91 98765 43210', orders: 3, coins: 55 }, { customer_id: 10, name: 'Web Only', phone: '9000000001', orders: 1 }]);
  assert.equal(merged.length, 2);
  const both = merged.find((x) => x.phone === '9876543210'); assert.equal(both.badge, 'Both · Khata'); assert.equal(both.party_id, 7); assert.equal(both.customer_id, 9); assert.equal(both.orders, 3); assert.equal(both.baki, 300); assert.equal(both.coins, 55);
  assert.equal(merged.find((x) => x.phone === '9000000001').badge, 'Website');
});

test('v2.0.4 UI contract: nav, Home, Tools groups, Khata/Users/Money routes, stock wording', () => {
  assert.match(appJs, /\['home', 'home', 'Home'\], \['history', 'receipt', 'Bills'\], \['bill', 'plus', 'Sale'\], \['tools', 'gear', 'Tools'\], \['khata', 'users', 'Khata'\], \['more', 'menu', 'More'\]/);
  assert.match(appJs, /Ajker Hishab/); assert.match(appJs, /Quick Create/); assert.match(appJs, /GST &amp; Reports/);
  assert.doesNotMatch(appJs, /Baki Attention/); assert.doesNotMatch(appJs, /Recent Transactions/);
  assert.doesNotMatch(appJs, /'calcbill', 'receipt', 'Calculator bill'/);
  for (const g of ['Calculator Tools', 'Daily Tools', 'Stock Tools', 'Store Tools', 'Business Tools', 'More Tools', 'Settings Tools']) assert.ok(appJs.includes(g), g);
  assert.match(appJs, /\['khata\/supplier', 'Suppliers'/);
  assert.match(appJs, /Out of stock' : x\.stock \+ ' left'/);
  assert.match(appJs, /Low stock — only/); assert.match(appJs, /best-sellers/); assert.match(appJs, /Best Sellers/);
  assert.match(appJs, /r === 'khata'/); assert.match(appJs, /r === 'users'/); assert.match(appJs, /r === 'money'/); assert.match(appJs, /r === 'quotation'/); assert.match(appJs, /r === 'accounting'/); assert.match(appJs, /r === 'gst'/);
  assert.match(appCss, /data-theme=maroon/); assert.match(appCss, /repeat\(6,1fr\)/); assert.match(appCss, /shell\[data-route=more\] \.dkb\{display:none\}/);
});

test('v2.0.4 owner lock: owner scripts and APIs refused for normal + anon, platform still works', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v31-owner' });
  for (const p of ['/owner', '/owner.js', '/ownerpanel.js', '/api/owner/shops']) {
    const r = await c.req(p, { raw: true }); assert.equal(r.status, 404, p);
    const anon = await b.client().req(p, { raw: true }); assert.equal(anon.status, 404, 'anon ' + p);
  }
  const ok = await b.owner.req('/owner.js', { raw: true }); assert.equal(ok.status, 200);
  const okPanel = await b.owner.req('/ownerpanel.js', { raw: true }); assert.equal(okPanel.status, 200);
});

test('v2.0.4 stock rule: dashboard counts agree (low includes zero, out is subset)', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v31-stock' });
  await item(c, { name: 'Zero Item', stock: 0, low_stock: 3 });
  await item(c, { name: 'Low Item', stock: 2, low_stock: 3 });
  await item(c, { name: 'Good Item', stock: 20, low_stock: 3 });
  const d = await c.req('/api/app/dashboard');
  assert.equal(d.json.low_total, 2); assert.equal(d.json.out_of_stock_total, 1);
  assert.ok(d.json.stock_value.buy_value >= 0); assert.ok(d.json.cash_bank && d.json.cash_bank.derived);
  const low = await c.req('/api/app/low-stock'); assert.equal(low.json.count, 2); assert.equal(low.json.out_of_stock, 1);
  const rep = await c.req('/api/app/reports?range=all');
  assert.equal(rep.json.low.length, 2); assert.equal(rep.json.low_total, 2); assert.equal(rep.json.out_of_stock_total, 1);
});

test('v2.0.4 Users: add normal + website, same phone merges to one profile', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v31-users' });
  const n = await c.req('/api/app/parties', { method: 'POST', body: { name: 'Rahim', phone: '9876543210', type: 'customer', opening: 250 } });
  assert.equal(n.status, 200);
  const w = await c.req('/api/app/users/website', { method: 'POST', body: { name: 'Rahim Uddin', phone: '9876543210', email: 'rahim@example.com' } });
  assert.equal(w.status, 200); assert.ok(w.json.customer_id); assert.ok(w.json.party_id);
  const w2 = await c.req('/api/app/users/website', { method: 'POST', body: { name: 'Web Only', phone: '9000000002' } });
  assert.equal(w2.status, 200);
  const u = await c.req('/api/app/users');
  assert.equal(u.json.stats.total, 2);
  const both = u.json.users.find((x) => x.phone === '9876543210');
  assert.equal(both.badge, 'Both · Khata'); assert.equal(both.baki, 250); assert.ok(both.party_id); assert.ok(both.customer_id);
  assert.equal(u.json.users.find((x) => x.phone === '9000000002').badge, 'Website');
});

test('v2.0.4 Khata ageing + Money grouping', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v31-khata' });
  await c.req('/api/app/parties', { method: 'POST', body: { name: 'Cust A', phone: '9876543211', type: 'customer', opening: 400 } });
  await c.req('/api/app/parties', { method: 'POST', body: { name: 'Supp A', phone: '9876543212', type: 'supplier', opening: 900 } });
  const a = await c.req('/api/app/khata/ageing');
  assert.equal(a.json.receivables.total, 400); assert.equal(a.json.payables.total, 900); assert.equal(a.json.receivables['0-30'], 400);
  const m = await c.req('/api/app/money?range=today');
  assert.equal(m.json.dues.collect, 400); assert.equal(m.json.dues.pay, 900); assert.ok(m.json.cash_bank);
  const parties = await c.req('/api/app/parties?type=supplier'); assert.equal(parties.json.parties.length, 1);
});

test('v2.0.4 Quotation: create, convert to bill once (idempotent), stock deducts', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v31-quote' });
  const id = await item(c, { name: 'Quote Item', stock: 10, sell_price: 200, buy_price: 100 });
  const q = await c.req('/api/app/quotations', { method: 'POST', body: { customer_name: 'Buyer', phone: '9876543213', discount: 50, items: [{ product_id: id, qty: 2, price: 200 }] } });
  assert.equal(q.status, 200); assert.equal(q.json.total, 350);
  const conv = await c.req('/api/app/quotations/' + q.json.id + '/convert', { method: 'POST', body: { pay_mode: 'cash' } });
  assert.equal(conv.status, 200); assert.ok(conv.json.bill_id);
  const again = await c.req('/api/app/quotations/' + q.json.id + '/convert', { method: 'POST', body: { pay_mode: 'cash' } });
  assert.equal(again.json.bill_id, conv.json.bill_id); assert.equal(again.json.already, true);
  const got = await c.req('/api/app/items/' + id); assert.equal(got.json.item.stock, 8);
  const list = await c.req('/api/app/quotations'); assert.equal(list.json.quotations[0].status, 'converted');
});

test('v2.0.4 Accounting + GST: P&L, balanced TB, BS, journal, GSTR summaries, HSN, CA export', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v31-acc' });
  await setShop(c, { gst_on: '1', gstin: '19ABCDE1234F1Z5', gst_rate: '18', gst_inclusive: '1' });
  const id = await item(c, { name: 'GST Shirt', stock: 10, sell_price: 118, buy_price: 50, hsn: '6109' });
  const got = await c.req('/api/app/items/' + id); assert.equal(got.json.item.hsn, '6109');
  const bill = await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: id, qty: 2 }], pay_mode: 'cash', customer_name: 'Buyer', customer_phone: '9876543214' } });
  assert.equal(bill.status, 200);
  await c.req('/api/app/expenses', { method: 'POST', body: { category: 'Rent', amount: 40 } });
  const j = await c.req('/api/app/accounting/journal', { method: 'POST', body: { debit_account: 'Expense: Rent', credit_account: 'Cash', amount: 10, note: 'adjust' } });
  assert.equal(j.status, 200);
  const badJ = await c.req('/api/app/accounting/journal', { method: 'POST', body: { debit_account: 'Cash', credit_account: 'Cash', amount: 5 } });
  assert.notEqual(badJ.status, 200);
  const a = await c.req('/api/app/accounting?range=all');
  assert.equal(a.json.pl.sales, 236); assert.ok(a.json.pl.gross_profit > 0);
  assert.equal(a.json.tb.total_debit, a.json.tb.total_credit);
  assert.ok(a.json.bs.total_assets >= 0); assert.ok(a.json.daybook.length >= 1); assert.ok(a.json.accounts.includes('Cash'));
  const led = await c.req('/api/app/accounting/ledger?account=' + encodeURIComponent('Cash'));
  assert.ok(led.json.rows.length >= 1);
  const g = await c.req('/api/app/gst?range=all');
  assert.equal(g.json.gst_on, true); assert.equal(g.json.gstr1.tax, 36); assert.equal(g.json.gstr1.taxable, 200);
  assert.equal(g.json.gstr3b.output_tax, 36); assert.ok(g.json.gstr3b.net_payable >= 0);
  assert.equal(g.json.hsn.find((x) => x.hsn === '6109').tax, 36);
  assert.ok(g.json.einvoice.payload); assert.equal(g.json.einvoice.payload.SellerDtls.Gstin, '19ABCDE1234F1Z5');
  const ca = await c.req('/api/app/accounting/ca-export?range=all');
  assert.ok(ca.json.pl && ca.json.tb && ca.json.bs && ca.json.gst && ca.json.daybook);
  const dash = await c.req('/api/app/dashboard'); assert.equal(dash.json.cash_bank.cash, 196); assert.equal(dash.json.cash_bank.upi, 0);
  const bs = await c.req('/api/app/best-sellers');
  assert.equal(bs.json.items[0].name, 'GST Shirt'); assert.equal(bs.json.items[0].sold, 2);
});

test('v2.0.4 items order: out-of-stock items sort to the bottom', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'v31-oos-order' });
  await item(c, { name: 'AAA Out Item', stock: 0, low_stock: 3 });
  await item(c, { name: 'MMM Preorder Item', stock: 0, low_stock: 3, preorder_on: 1, preorder_price: 99 });
  await item(c, { name: 'ZZZ In Item', stock: 5, low_stock: 3 });
  const r = await c.req('/api/app/items');
  assert.deepEqual(r.json.items.map((x) => x.name), ['MMM Preorder Item', 'ZZZ In Item', 'AAA Out Item']);
  const low = await c.req('/api/app/items?low=1');
  assert.equal(low.json.items.at(-1).name, 'AAA Out Item');
});
