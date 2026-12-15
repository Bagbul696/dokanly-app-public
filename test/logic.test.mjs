import test from 'node:test'; import assert from 'node:assert/strict';
import { boot } from './helpers.mjs';
const { I } = await boot();
test('UTR must be exactly 12 digits', () => {
  assert.equal(I.validUTR('412345678901'), true); assert.equal(I.validUTR('4123 4567 8901'), true);
  for (const bad of ['41234567890', '4123456789012', '41234567890a', '', 'abcdefghijkl', '41234567890.']) assert.equal(I.validUTR(bad), false, bad);
});
test('phone, PIN and UPI ID checks', () => {
  assert.equal(I.cleanPhone('+91 98765 43210'), '9876543210'); assert.equal(I.cleanPhone('09876543210'), '9876543210'); assert.equal(I.cleanPhone('5876543210'), ''); assert.equal(I.cleanPhone('98765'), '');
  assert.equal(I.validPin('742101'), true); assert.equal(I.validPin('042101'), false); assert.equal(I.validPin('74210'), false);
  assert.equal(I.validUpiId('9000000001@ybl'), true); assert.equal(I.validUpiId('bharatpe.90@fbpe'), true); assert.equal(I.validUpiId('no-at-sign'), false); assert.equal(I.validUpiId('a@'), false);
});
test('bill totals: discount, due, limits', () => {
  const lines = [{ qty: 2, price: 149 }, { qty: 1, price: 99.5 }];
  assert.deepEqual(I.billTotals(lines, 0, 'cash'), { subtotal: 397.5, discount: 0, total: 397.5, paid: 397.5, due: 0 });
  assert.deepEqual(I.billTotals(lines, 17.5, 'upi'), { subtotal: 397.5, discount: 17.5, total: 380, paid: 380, due: 0 });
  assert.deepEqual(I.billTotals(lines, 0, 'due', 100), { subtotal: 397.5, discount: 0, total: 397.5, paid: 100, due: 297.5 });
  assert.ok(I.billTotals(lines, 500, 'cash').error); assert.ok(I.billTotals(lines, 0, 'due', 400).error);
  assert.equal(I.billTotals([{ qty: 3, price: 0.1 }], 0, 'cash').total, 0.3);
});
test('shipping: flat charge, free above, COD extra', () => {
  const s = { ship_flat: '50', ship_free_above: '499', cod_fee: '30' };
  assert.deepEqual(I.orderCharges(300, s, 'upi'), { ship: 50, cod: 0, total: 350 });
  assert.deepEqual(I.orderCharges(499, s, 'upi'), { ship: 0, cod: 0, total: 499 });
  assert.deepEqual(I.orderCharges(300, s, 'cod'), { ship: 50, cod: 30, total: 380 });
  assert.deepEqual(I.orderCharges(300, { ship_flat: '40', ship_free_above: '0', cod_fee: '0' }, 'cod'), { ship: 40, cod: 0, total: 340 });
});
test('UPI deep link and QR', () => {
  const l = I.upiLink({ pa: '9000000001@ybl', pn: 'B Pay Store', am: 349, tn: 'Order BP1001' });
  assert.equal(l, 'upi://pay?pa=9000000001%40ybl&pn=B%20Pay%20Store&am=349.00&cu=INR&tn=Order%20BP1001');
  assert.match(I.qrSvg(l), /^<svg[^>]+viewBox="0 0 \d+ \d+"/);
});
test('barcodes: EAN-13 check digit, in-store codes, SVG', () => {
  assert.equal(I.ean13Check('400638133393'), '1'); assert.equal(I.validEan13('4006381333931'), true); assert.equal(I.validEan13('4006381333932'), false);
  const a = I.internalBarcode(1), b = I.internalBarcode(2); assert.notEqual(a, b); assert.equal(a.length, 13); assert.ok(a.startsWith('20')); assert.ok(I.validEan13(a));
  assert.match(I.barcodeSvg(a), /<path d="M/); assert.match(I.barcodeSvg('ABC-123'), /ABC-123/);
});
test('Excel row mapping and validation', () => {
  const ok = I.importRow({ Name: 'Boat Earbuds', Category: 'Earphones / Earbuds', 'Buy Price': '650', 'Sell Price': '₹999', MRP: '1,999', Stock: '5', 'Low Stock Alert': '2', Barcode: '4006381333931', 'Photo URL': 'https://x.com/a.jpg' });
  assert.equal(ok.ok, true); assert.deepEqual([ok.product.category, ok.product.sell_price, ok.product.mrp, ok.product.stock, ok.product.low_stock, ok.product.barcode], ['earphones', 999, 1999, 5, 2, '4006381333931']);
  assert.equal(I.importRow({ name: 'Glass', category: 'tempered glass', 'sell price': 99 }).product.category, 'tempered-glass');
  assert.equal(I.importRow({ Name: 'X Cover', Category: 'phone case', 'Sell Price': 120 }).product.category, 'covers');
  const badRow = I.importRow({ Name: '', Category: 'Rockets', 'Sell Price': 'abc', MRP: '10', Stock: '2.5' });
  assert.equal(badRow.ok, false); assert.ok(badRow.errors.some((e) => /Name/.test(e))); assert.ok(badRow.errors.some((e) => /category/i.test(e))); assert.ok(badRow.errors.some((e) => /Sell Price/.test(e))); assert.ok(badRow.errors.some((e) => /Stock/.test(e)));
  assert.ok(I.importRow({ Name: 'Charger', 'Sell Price': 500, MRP: 400 }).errors.some((e) => /MRP/.test(e)));
});
