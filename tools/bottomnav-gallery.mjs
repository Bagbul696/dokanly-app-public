import { bootPlatform, signup, item } from '../test/helpers.mjs';
import fs from 'node:fs';
const OUT = 'screenshots';
const b = await bootPlatform();
const c = await signup(b, { slug: 'nav-shop' });
await item(c, { name: 'SILKY 85W Super Fast Data Cable', sell_price: 199, mrp: 699, stock: 9 });
await item(c, { name: '25W Fast Charger', sell_price: 149, mrp: 299, stock: 9 });
const anon = b.client();
for (const [name, path] of [['bottom-nav-home', '/s/nav-shop'], ['bottom-nav-cart', '/s/nav-shop/cart']]) {
  const r = await anon.req(path);
  let html = r.text;
  const css = fs.readFileSync(new URL('../src/public/shop.css', import.meta.url), 'utf8');
  html = html.replace(/<link rel="stylesheet" href="\/shop\.css[^"]*">/, `<style>${css}</style>`);
  html = html.replace(/<link rel="stylesheet" href="\/st\/[^"]*">/g, '');
  html = html.replace(/<link rel="stylesheet" href="\/s\/[^"]*theme\.css[^"]*">/g, '');
  fs.writeFileSync(`${OUT}/${name}.html`, html);
  console.log(name, r.status, html.includes('class="thnav"') ? 'thnav YES' : 'thnav NO');
}
