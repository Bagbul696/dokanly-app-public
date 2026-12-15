// Render Part B feature screens locally (throwaway shop) into gallery HTML files for screenshots.
import { bootPlatform, signup, item, setShop } from '../test/helpers.mjs';
import fs from 'node:fs';

const OUT = 'screenshots';
const b = await bootPlatform();
const c = await signup(b, { slug: 'gallery2' });
const anon = b.client();
const i1 = await item(c, { name: 'SILKY 85W Super Fast Data Cable', sell_price: 199, mrp: 699, stock: 9 });
const i2 = await item(c, { name: '25W Fast Charger', sell_price: 149, mrp: 299, stock: 9 });
await setShop(c, { ship_free_above: '499', delivery_slot_on: '1', delivery_slots: JSON.stringify([{ label: 'Morning 9-12', start: '09:00', end: '12:00', cap: 10, cutoff: '08:00' }, { label: 'Evening 4-7 PM', start: '16:00', end: '19:00', cap: 8, cutoff: '15:00' }]), slot_days_ahead: '2', refer_on: '1', refer_coins: '50', refer_friend_coins: '30', google_review_link: 'https://g.page/r/test/review' });
await c.req('/api/app/combos', { method: 'POST', body: { name: 'Cable + Charger Combo', price: 299, items: [{ product_id: i1, qty: 1 }, { product_id: i2, qty: 1 }] } });
await c.req('/api/app/events', { method: 'POST', body: { name: 'Eid Sale', kind: 'percent', value: 10, scope: 'all' } });

const grab = async (name, path, client) => {
  const r = await (client || anon).req(path);
  let html = r.text;
  // inline css for local rendering
  for (const css of ['shop.css', 'bill.css']) {
    const body = fs.readFileSync(new URL('../src/public/' + css, import.meta.url), 'utf8');
    html = html.replace(new RegExp(`<link rel="stylesheet" href="/${css.replace('.', '\\.')}[^"]*">`), `<style>${body}</style>`);
  }
  html = html.replace(/<link rel="stylesheet" href="\/st\/[^"]*">/g, '');
  html = html.replace(/<link rel="stylesheet" href="\/s\/[^"]*theme\.css[^"]*">/g, '');
  fs.writeFileSync(`${OUT}/${name}.html`, html);
  console.log(name, r.status, html.length);
};
await grab('partb-home-sale-combo', '/s/gallery2');
await grab('partb-cart-bar', '/s/gallery2/cart');
await grab('partb-checkout-slots', '/s/gallery2/checkout');
await grab('partb-poster', '/app/labels?kind=qrstand', c);
const reg = await anon.req('/api/customer/register', { method: 'POST', body: { name: 'Rahim', phone: '9000000001', email: 'rahim@example.com', password: 'Secret#123' } });
console.log('register', reg.status);
await anon.req('/api/s/gallery2/save-cart', { method: 'POST', body: { phone: '9000000001', items: [{ id: i1, qty: 1 }] } });
await grab('partb-account-invite', '/s/gallery2/account');
