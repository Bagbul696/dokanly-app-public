import test from 'node:test'; import assert from 'node:assert/strict';
import { bootPlatform, signup, item, setShop } from './helpers.mjs';

// v2.2.0: 10 selectable bill designs (5 A4 + 5 thermal) in Settings → Bill design.
async function bill(c, body) { const r = await c.req('/api/app/bills', { method: 'POST', body }); assert.equal(r.status, 200, r.text); return r.json; }

test('bill designs: defaults keep the old look (Standard POS + Classic), totals and print widths', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'bd-default' });
  const i1 = await item(c, { name: 'Cable 85W', sell_price: 149, mrp: 299, stock: 10 });
  const bl = await bill(c, { items: [{ product_id: i1, qty: 2 }], pay_mode: 'cash' });
  const page = await b.client().req('/b/' + bl.token);
  assert.equal(page.status, 200);
  assert.match(page.text, /data-bill-design="pos80"/);
  assert.match(page.text, /data-bill-design="classic"/);
  assert.match(page.text, /₹298/); // total 2 x 149
  assert.match(page.text, /Print Thermal \(80mm\)/);
  assert.match(page.text, /class="thw80"/);
  // unknown design ids are refused
  assert.equal((await c.req('/api/app/settings', { method: 'PUT', body: { bill_a4_design: 'nope' } })).status, 400);
  assert.equal((await c.req('/api/app/settings', { method: 'PUT', body: { bill_thermal_design: 'nope' } })).status, 400);
});

test('bill designs: every thermal design renders; savings only from real MRP', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'bd-thermal' });
  await setShop(c, { upi_id: '9876543210@ybl' });
  const i1 = await item(c, { name: 'Cable 85W', sell_price: 149, mrp: 299, stock: 10 });
  const i2 = await item(c, { name: 'Plain Item', sell_price: 100, mrp: '', stock: 10 });
  const bl = await bill(c, { items: [{ product_id: i1, qty: 2 }, { product_id: i2, qty: 1 }], pay_mode: 'cash' });
  const anon = b.client();
  for (const d of ['pos80', 'savings', 'qrpay', 'gst80', 'mini58']) {
    await setShop(c, { bill_thermal_design: d });
    const page = await anon.req('/b/' + bl.token);
    assert.match(page.text, new RegExp('data-bill-design="' + d + '"'), d);
    assert.match(page.text, /₹398/, d + ' total');
  }
  // savings design: MRP 299x2 + 100 = 698, pay 398 -> saved 300, strikethrough MRP shown
  await setShop(c, { bill_thermal_design: 'savings' });
  const sv = await anon.req('/b/' + bl.token);
  assert.match(sv.text, /YOU SAVED ₹300/);
  assert.match(sv.text, /<s>299\.00<\/s>/);
  assert.match(sv.text, /MRP Total/);
  // a bill with no MRP anywhere shows no savings strip
  const bl2 = await bill(c, { items: [{ product_id: i2, qty: 1 }], pay_mode: 'cash' });
  const sv2 = await anon.req('/b/' + bl2.token);
  assert.doesNotMatch(sv2.text, /YOU SAVED/);
  assert.doesNotMatch(sv2.text, /MRP Total/);
  // mini58 switches the print width
  await setShop(c, { bill_thermal_design: 'mini58' });
  const mini = await anon.req('/b/' + bl.token);
  assert.match(mini.text, /Print Thermal \(58mm\)/);
  assert.match(mini.text, /class="thw58"/);
  // QR pay design: big scan block on a due bill
  await setShop(c, { bill_thermal_design: 'qrpay' });
  const due = await bill(c, { items: [{ product_id: i1, qty: 1 }], pay_mode: 'due', customer_name: 'Rahim', paid: 0 });
  const qp = await anon.req('/b/' + due.token);
  assert.match(qp.text, /bdqr/);
  assert.match(qp.text, /Scan &amp; pay ₹149/);
});

test('bill designs: GST rows and HSN only when the bill really has tax', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'bd-gst' });
  const i1 = await item(c, { name: 'Charger 20W', sell_price: 118, mrp: 199, stock: 10, hsn: '8504' });
  const plain = await bill(c, { items: [{ product_id: i1, qty: 1 }], pay_mode: 'cash' });
  const anon = b.client();
  const p0 = await anon.req('/i/' + plain.token);
  assert.match(p0.text, /data-bill-design="classic"/);
  assert.doesNotMatch(p0.text, /CGST/);
  assert.doesNotMatch(p0.text, /TAX INVOICE/);
  assert.match(p0.text, />BILL</);
  await setShop(c, { gst_on: '1', gstin: '19ABCDE1234F1Z5', gst_rate: '18', gst_inclusive: '1', bill_thermal_design: 'gst80' });
  const gb = await bill(c, { items: [{ product_id: i1, qty: 1 }], pay_mode: 'cash' });
  assert.ok(gb.invoice_no, 'GST bill gets an invoice number');
  const th = await anon.req('/b/' + gb.token);
  assert.match(th.text, /data-bill-design="gst80"/);
  assert.match(th.text, /HSN 8504/);
  assert.match(th.text, /CGST \(9%\)/);
  assert.match(th.text, /Taxable value/);
  const inv = await anon.req('/i/' + gb.token);
  assert.match(inv.text, /TAX INVOICE/);
  assert.match(inv.text, /GSTIN: 19ABCDE1234F1Z5/);
  assert.match(inv.text, /8504/);
  assert.match(inv.text, /GST%/);
  assert.match(inv.text, /Authorized Signatory/);
  assert.match(inv.text, /computer-generated/);
});

test('bill designs: every A4 design renders on the invoice page', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'bd-a4' });
  const i1 = await item(c, { name: 'Cable 85W', sell_price: 149, mrp: 299, stock: 10 });
  const bl = await bill(c, { items: [{ product_id: i1, qty: 2 }], pay_mode: 'cash' });
  const anon = b.client();
  for (const d of ['classic', 'maroon', 'minimal', 'bold', 'half']) {
    await setShop(c, { bill_a4_design: d });
    const inv = await anon.req('/i/' + bl.token);
    assert.match(inv.text, new RegExp('data-bill-design="' + d + '"'), d);
    assert.match(inv.text, /₹298/, d + ' total');
    const page = await anon.req('/b/' + bl.token);
    assert.match(page.text, new RegExp('a4only"><div class="bill bd-a4 bd-' + d + '"'), d + ' on bill page A4 print block');
  }
  await setShop(c, { bill_a4_design: 'bold' });
  assert.match((await anon.req('/i/' + bl.token)).text, /YOU SAVED ₹300/);
});

test('bill designs: gift receipt hides prices, void stamp and Hindi labels survive', async () => {
  const b = await bootPlatform(); const c = await signup(b, { slug: 'bd-gift' });
  const i1 = await item(c, { name: 'Cable 85W', sell_price: 149, mrp: 299, stock: 10 });
  const bl = await bill(c, { items: [{ product_id: i1, qty: 2 }], pay_mode: 'cash' });
  const anon = b.client();
  await setShop(c, { bill_thermal_design: 'savings', bill_a4_design: 'bold' });
  const gift = await anon.req('/b/' + bl.token + '?gift=1');
  assert.match(gift.text, /Gift receipt/);
  assert.doesNotMatch(gift.text, /YOU SAVED/);
  assert.doesNotMatch(gift.text, /298\.00/);
  await setShop(c, { bill_lang: 'hi' });
  assert.match((await anon.req('/b/' + bl.token)).text, /कुल/);
  assert.equal((await c.req('/api/app/bills/' + bl.id + '/void', { method: 'POST', body: {} })).status, 200);
  const vd = await anon.req('/b/' + bl.token);
  assert.match(vd.text, /CANCELLED BILL/);
});
