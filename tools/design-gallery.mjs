// Render all 10 bill designs locally into one gallery HTML for screenshots.
import { bootPlatform, signup, item, setShop } from '../test/helpers.mjs';
import fs from 'node:fs';

const b = await bootPlatform();
const c = await signup(b, { slug: 'gallery-shop' });
await setShop(c, { upi_id: '9876543210@ybl', gst_on: '1', gstin: '19ABCDE1234F1Z5', gst_rate: '18', gst_inclusive: '1', address: 'Village Road, Post Office, Town, Dist-Demo District, PIN 700001', bill_phone: '9000000001' });
const i1 = await item(c, { name: 'SILKY 85W Super Fast Data Cable', sell_price: 199, mrp: 699, stock: 9, hsn: '8544' });
const i2 = await item(c, { name: 'Tyvon 85W Data Cable', sell_price: 120, mrp: 299, stock: 5, hsn: '8544' });
const bl = (await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: i1, qty: 2 }, { product_id: i2, qty: 1 }], pay_mode: 'due', customer_name: 'Rahim Mondal', paid: 200 } })).json;
const anon = b.client();
const css = fs.readFileSync(new URL('../src/public/bill.css', import.meta.url), 'utf8');
const parts = [];
for (const d of ['classic', 'maroon', 'minimal', 'bold', 'half']) {
  await setShop(c, { bill_a4_design: d });
  const page = await anon.req('/i/' + bl.token);
  const m = /<div class="invoice[\s\S]*?<\/div>\s*<div class="btns/.exec(page.text);
  parts.push(`<h2>A4 · ${d}</h2>` + (m ? m[0].replace(/<div class="btns$/, '') : page.text));
}
for (const d of ['pos80', 'savings', 'qrpay', 'gst80', 'mini58']) {
  await setShop(c, { bill_thermal_design: d });
  const page = await anon.req('/b/' + bl.token);
  const m = /<div class="bill">[\s\S]*?<\/div>\s*<div class="btns/.exec(page.text);
  parts.push(`<h2>Thermal · ${d}</h2><div class="billwrap">` + (m ? m[0].replace(/<div class="btns$/, '') : page.text) + '</div>');
}
const html = `<!doctype html><html><head><meta charset="utf-8"><style>${css}\nbody{background:#ece7e0;padding:20px}h2{font:700 20px system-ui;color:#7f1d2d;margin:28px 0 8px}.invoice,.billwrap{margin:0 auto}</style></head><body>${parts.join('\n')}</body></html>`;
fs.writeFileSync('screenshots/bill-designs-gallery.html', html);
console.log('gallery written', html.length);
