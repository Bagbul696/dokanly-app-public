// ---------------------------------------------------------------- v2.0.0 API layer: multi-business, customer accounts, payments, App Store, one-cart, AI, Drive backup
// ---- free AI with template fallback (Workers AI free tier; never blocks the shop when the free limit ends)
async function aiText(env, prompt, fallback) {
  // free Cloudflare Workers AI; try current free models in order, template fallback keeps features working offline
  const models = ['@cf/meta/llama-3.1-8b-instruct-fast', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct'];
  for (const model of models) {
    try {
      if (env && env.AI && typeof env.AI.run === 'function') {
        const r = await Promise.race([env.AI.run(model, { prompt, max_tokens: 220 }), new Promise((res) => setTimeout(() => res(null), 9000))]);
        const text = r && (r.response || r.result || '');
        if (text && String(text).trim().length > 10) return { text: String(text).trim().slice(0, 1500), ai: true };
      }
    } catch (_) { /* try next model, then fallback */ }
  }
  return { text: fallback, ai: false };
}
// ---- email (optional Resend key in platform settings; without it, email features degrade to in-app notices)
async function sendMail(env, DB, to, subject, text) {
  try {
    const key = (await getSetting(DB, 'mail_api_key')) || '';
    if (!key || !to) return { ok: false, error: 'Email is not set up' };
    const from = (await getSetting(DB, 'mail_from')) || 'Dokanly <onboarding@resend.dev>';
    const r = await io.fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ from, to: [to], subject, text }) });
    return { ok: r.ok };
  } catch (_) { return { ok: false, error: 'Email failed' }; }
}
// ---- webhooks (owner's own URLs get order/payment events; best-effort, never blocks the shop)
async function fireWebhooks(DB, sid, event, data) {
  try {
    const hooks = (await DB.prepare(`SELECT url, events FROM webhooks WHERE shop_id=? AND active=1`).bind(sid).all()).results;
    for (const h of hooks) {
      const evs = String(h.events || '').split(',').map((x) => x.trim());
      if (evs.length && evs[0] && !evs.includes(event)) continue;
      io.fetch(h.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event, shop_id: sid, at: now(), data }) }).catch(() => {});
    }
  } catch (_) {}
}
// ---- App Store gating (Step 65): free apps are on by default; premium apps need purchase; owner can switch any app off
async function shopIsOwners(DB, sid) { // the platform owner's own shops (home shop or any of his businesses) own every app
  if (await isPlatformShop(DB, sid)) return true;
  const s = await DB.prepare(`SELECT owner_id FROM shops WHERE id=?`).bind(sid).first();
  return !!(s && s.owner_id && (await DB.prepare(`SELECT 1 x FROM users WHERE id=? AND is_platform=1`).bind(s.owner_id).first()));
}
async function shopApps(DB, sid) {
  const rows = (await DB.prepare(`SELECT * FROM store_apps WHERE shop_id=?`).bind(sid).all()).results;
  const byId = {}; for (const r of rows) byId[r.app_id] = r;
  const prices = await appPrices(DB);
  const owner = await shopIsOwners(DB, sid);
  let off = []; try { off = JSON.parse((await getSetting(DB, 'apps_off')) || '[]'); } catch (_) {}
  return STORE_APPS.map((a) => {
    const row = byId[a.id]; const price = prices[a.id] !== undefined ? prices[a.id] : a.premium;
    const owned = owner || price === 0 || !!(row && row.purchased);
    return { ...a, premium: price, price, installed: row ? !!row.installed : owned, enabled: row ? !!row.enabled : owned, purchased: !!(row && row.purchased), owned, owner_free: owner && price > 0, available: !off.includes(a.id), open: APP_OPEN[a.id] || 'sheet:store' };
  });
}
async function appOn(DB, sid, appId) { const apps = await shopApps(DB, sid); const a = apps.find((x) => x.id === appId); return !!(a && a.owned && a.installed && a.enabled); }
async function appPrices(DB) { try { return JSON.parse((await getSetting(DB, 'app_prices')) || '{}'); } catch (_) { return {}; } }
async function appAvailable(DB, appId) { try { const off = JSON.parse((await getSetting(DB, 'apps_off')) || '[]'); return !off.includes(appId); } catch (_) { return true; } }
// ---- payments: manual UPI + UTR (B Pay-style, Step 65). kind: order | baki | bill | group | app
async function submitUtr(DB, shop, settings, input) {
  const utr = cleanUTR(input.utr); if (!validUTR(utr)) return { ok: false, error: 'UTR must be 12 digits. It is in your UPI app payment details.' };
  const ip = input.ip || '';
  if (!(await rateOk(DB, 'utr:' + shop.id + ':' + ip, 10, 15 * 60e3))) return { ok: false, error: 'Too many tries. Wait 15 minutes.', status: 429 };
  const dup = await DB.prepare(`SELECT id FROM utr_payments WHERE shop_id=? AND utr=?`).bind(shop.id, utr).first();
  if (dup) return { ok: false, status: 409, error: 'This UTR was already submitted. If payment is done, wait for the shop to approve it.' };
  const amount = money(input.amount);
  let id;
  try {
    id = (await DB.prepare(`INSERT INTO utr_payments (shop_id, kind, ref_id, ref_token, utr, amount, phone, payer_name, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`)
      .bind(shop.id, input.kind, input.ref_id || null, input.ref_token || null, utr, Number.isFinite(amount) ? amount : null, cleanPhone(input.phone || '') || null, str(input.payer_name, 80), now()).run()).meta.last_row_id;
  } catch (e) { return { ok: false, status: 409, error: 'This UTR was already submitted.' }; }
  // keep the order's own UTR field in step so old screens keep working
  if (input.kind === 'order' && input.ref_id) await DB.prepare(`UPDATE orders SET utr=?, pay_status='pending', updated_at=? WHERE id=? AND shop_id=?`).bind(utr, now(), input.ref_id, shop.id).run();
  await notify(DB, shop.id, 'owner', 'New UPI payment to check', `${input.payer_name || input.phone || 'Customer'} paid ${amount ? rs(amount) : ''} — UTR ${utr}. Open Payments to approve.`, 'utr', 'utr:' + id);
  return { ok: true, id, status: 'pending' };
}
async function decideUtr(DB, sid, utrId, approve, decidedBy) {
  const u = await DB.prepare(`SELECT * FROM utr_payments WHERE id=? AND shop_id=?`).bind(Number(utrId), sid).first();
  if (!u) return { ok: false, error: 'Payment not found', status: 404 };
  if (u.status !== 'pending') return { ok: false, error: 'This payment is already ' + u.status };
  const t = now();
  await DB.prepare(`UPDATE utr_payments SET status=?, decided_at=?, decided_by=? WHERE id=?`).bind(approve ? 'approved' : 'rejected', t, str(decidedBy, 80), u.id).run();
  if (!approve) {
    if (u.kind === 'order' && u.ref_id) await DB.prepare(`UPDATE orders SET pay_status='rejected', utr=NULL, updated_at=? WHERE id=?`).bind(t, u.ref_id).run();
    return { ok: true, status: 'rejected' };
  }
  if (u.kind === 'order' && u.ref_id) {
    const o0 = await DB.prepare(`SELECT * FROM orders WHERE id=?`).bind(u.ref_id).first();
    const r = await orderAction(DB, sid, u.ref_id, { action: 'approve' });
    if (!r.ok) { const o = await DB.prepare(`SELECT status FROM orders WHERE id=?`).bind(u.ref_id).first(); if (o && o.status === 'placed') await DB.prepare(`UPDATE orders SET pay_status='paid', updated_at=? WHERE id=?`).bind(t, u.ref_id).run(); else if (!r.ok) return r; }
    if (o0 && o0.pay_method === 'cod' && u.amount > 0 && u.amount < o0.total) await DB.prepare(`UPDATE orders SET pay_status='partial', updated_at=? WHERE id=?`).bind(t, u.ref_id).run(); // COD partial advance: rest collected on delivery
  } else if (u.kind === 'group' && u.ref_token) {
    const g = await DB.prepare(`SELECT * FROM order_groups WHERE token=?`).bind(u.ref_token).first();
    if (g) { const orders = (await DB.prepare(`SELECT id, shop_id FROM orders WHERE group_id=?`).bind(g.id).all()).results; for (const o of orders) await orderAction(DB, o.shop_id, o.id, { action: 'approve' }); await DB.prepare(`UPDATE order_groups SET status='paid' WHERE id=?`).bind(g.id).run(); }
  } else if (u.kind === 'baki') {
    const party = u.ref_id ? await partyById(DB, sid, u.ref_id) : (u.phone ? await findOrMakeParty(DB, sid, 'customer', u.payer_name, u.phone) : null);
    if (party && u.amount > 0) { const r = await partyPay(DB, sid, { party_id: party.id, amount: u.amount, note: 'UPI payment UTR ' + u.utr }); if (!r.ok) return r; }
  } else if (u.kind === 'bill' && u.ref_id) {
    let bl = await DB.prepare(`SELECT * FROM bills WHERE id=? AND shop_id=?`).bind(u.ref_id, sid).first();
    if (bl && bl.status === 'hold') { await finalizeBill(DB, sid, bl.id); bl = await DB.prepare(`SELECT * FROM bills WHERE id=? AND shop_id=?`).bind(u.ref_id, sid).first(); }
    if (bl) {
      const settle = Math.min(bl.due || 0, u.amount > 0 ? u.amount : (bl.due || 0));
      if (settle > 0 && bl.party_id) { const r = await partyPay(DB, sid, { party_id: bl.party_id, amount: settle, note: 'UPI payment UTR ' + u.utr }); if (!r.ok) return r; }
      await DB.prepare(`UPDATE bills SET pay_mode='upi', paid=paid+?, due=due-? WHERE id=?`).bind(settle, settle, bl.id).run();
    }
  }
  await fireWebhooks(DB, sid, 'payment.approved', { utr: u.utr, amount: u.amount, kind: u.kind, ref_id: u.ref_id });
  return { ok: true, status: 'approved' };
}
// ---- Razorpay via Payment Links (no external JS needed; signature verified with WebCrypto)
async function hmacHex(secret, text) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(text));
  return [...new Uint8Array(sig)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
async function rzpCreateLink(DB, shop, settings, order, origin) {
  const keyId = String(settings.rzp_key_id || '').trim(), secret = String(settings.rzp_key_secret || '').trim();
  if (!keyId || !secret) return { ok: false, error: 'Razorpay is not set up in Settings' };
  const auth = btoa(keyId + ':' + secret);
  const r = await io.fetch('https://api.razorpay.com/v1/payment_links', { method: 'POST', headers: { authorization: 'Basic ' + auth, 'content-type': 'application/json' },
    body: JSON.stringify({ amount: Math.round(order.total * 100), currency: 'INR', description: `Order ${order.no} — ${shop.name}`, reference_id: order.token, callback_url: `${origin}/s/${shop.slug}/rzp-callback?token=${order.token}`, callback_method: 'get', customer: { name: order.name || '', contact: order.phone || '' }, notify: { sms: false, email: false }, reminder_enable: false }) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || !j.short_url) return { ok: false, error: 'Razorpay could not create the payment link. Check the key ID/secret in Settings.' };
  await DB.prepare(`UPDATE orders SET rzp_link_id=?, rzp_status='created', updated_at=? WHERE id=?`).bind(j.id, now(), order.id).run();
  await DB.prepare(`INSERT INTO rzp_payments (shop_id, order_id, link_id, amount, status, created_at) VALUES (?, ?, ?, ?, 'created', ?)`).bind(shop.id, order.id, j.id, order.total, now()).run();
  return { ok: true, url: j.short_url, link_id: j.id };
}
async function rzpVerify(DB, shop, settings, q) {
  const secret = String(settings.rzp_key_secret || '').trim(); if (!secret) return { ok: false, error: 'Razorpay is not set up' };
  const linkId = String(q.razorpay_payment_link_id || ''), refId = String(q.razorpay_payment_link_reference_id || ''), status = String(q.razorpay_payment_link_status || ''), payId = String(q.razorpay_payment_id || ''), sig = String(q.razorpay_signature || '');
  if (!linkId || !refId || !payId || !sig) return { ok: false, error: 'Payment details are missing' };
  const expect = await hmacHex(secret, `${linkId}|${refId}|${status}|${payId}`);
  if (!safeEq(expect, sig.toLowerCase())) return { ok: false, error: 'Payment signature did not match' };
  if (status !== 'paid') return { ok: false, error: 'Payment was not completed' };
  const o = await DB.prepare(`SELECT * FROM orders WHERE token=? AND shop_id=?`).bind(refId, shop.id).first();
  if (!o) return { ok: false, error: 'Order not found' };
  await DB.prepare(`UPDATE rzp_payments SET status='paid', payment_id=? WHERE link_id=?`).bind(payId, linkId).run();
  await DB.prepare(`UPDATE orders SET rzp_status='paid', pay_status='paid', updated_at=? WHERE id=?`).bind(now(), o.id).run();
  const r = await orderAction(DB, shop.id, o.id, { action: 'approve' }); if (!r.ok && o.status === 'placed') await DB.prepare(`UPDATE orders SET pay_status='paid' WHERE id=?`).bind(o.id).run();
  await fireWebhooks(DB, shop.id, 'payment.approved', { order: o.no, amount: o.total, via: 'razorpay' });
  return { ok: true, order: o };
}
async function apiRzpWebhook(req, env) {
  const DB = env.DB; const raw = await req.text().catch(() => '');
  let j = null; try { j = JSON.parse(raw); } catch (_) {}
  if (!j || !j.payload) return bad('Bad webhook');
  const link = j.payload.payment_link && j.payload.payment_link.entity; const pay = j.payload.payment && j.payload.payment.entity;
  const refId = link && link.reference_id; if (!refId) return json({ ok: true });
  const o = await DB.prepare(`SELECT * FROM orders WHERE token=?`).bind(refId).first(); if (!o) return json({ ok: true });
  const settings = await shopSettings(DB, { id: o.shop_id, name: '', slug: '' });
  const secret = String(settings.rzp_webhook_secret || '').trim();
  if (secret) { const sig = req.headers.get('x-razorpay-signature') || ''; const expect = await hmacHex(secret, raw); if (!safeEq(expect, sig.toLowerCase())) return bad('Bad signature', 403); }
  if (j.event === 'payment_link.paid' || (pay && pay.status === 'captured')) {
    await DB.prepare(`UPDATE rzp_payments SET status='paid', payment_id=? WHERE order_id=?`).bind(pay ? pay.id : null, o.id).run();
    await DB.prepare(`UPDATE orders SET rzp_status='paid', pay_status='paid', updated_at=? WHERE id=?`).bind(now(), o.id).run();
    await orderAction(DB, o.shop_id, o.id, { action: 'approve' });
  }
  return json({ ok: true });
}
// ---- order placement (v2): variants, wholesale, combos, sales events, coins, wallet, gift card, zones, slots, negotiation, group, subscription, rental, exchange
async function validateCartLines(DB, sid, items) {
  if (!Array.isArray(items) || !items.length) return { ok: false, error: 'Your cart is empty' };
  if (items.length > 100) return { ok: false, error: 'Too many items' };
  const lines = []; let weight = 0;
  for (const it of items) {
    const p = await DB.prepare(`SELECT * FROM products WHERE id=? AND shop_id=? AND deleted=0 AND active=1`).bind(Number(it && it.id), sid).first();
    if (!p) return { ok: false, error: 'An item in your cart is no longer sold. Please remove it.', status: 409 };
    const qty = intQty(it.qty); if (!qty) return { ok: false, error: `Quantity for "${p.name}" is not right` };
    let variant = null; const vars = await getVariants(DB, sid, p.id);
    if (it.variant_id) { variant = vars.find((v) => v.id === Number(it.variant_id)) || null; if (!variant) return { ok: false, error: `Variant for "${p.name}" was not found` }; }
    else if (vars.length) return { ok: false, error: `Choose a variant for "${p.name}"` };
    const stock = variant ? variant.stock : p.stock;
    if (!p.preorder_on && stock < qty) return { ok: false, error: stock > 0 ? `Only ${stock} left of "${p.name}". Please change the quantity.` : `"${p.name}" is out of stock. Please remove it.`, status: 409 };
    if (p.frozen) return { ok: false, error: `"${p.name}" is not for sale right now. Please remove it.`, status: 409 };
    let price = variant ? variant.price : p.sell_price;
    if (p.preorder_on && p.preorder_price) price = p.preorder_price;
    if (p.wholesale_price && p.wholesale_min && qty >= p.wholesale_min) price = Math.min(price, p.wholesale_price); // Wholesale App
    const rentDays = p.is_rental ? Math.min(90, Math.max(1, Math.round(Number(it.rent_days) || 1))) : 0;
    if (p.is_rental && p.rental_price) price = r2(p.rental_price * rentDays);
    lines.push({ product_id: p.id, variant_id: variant ? variant.id : null, variant_name: variant ? variant.name : null, name: variant ? `${p.name} (${variant.name})` : (rentDays ? `${p.name} (rent ${rentDays} day${rentDays > 1 ? 's' : ''})` : p.name), qty, price, mrp: variant ? (variant.mrp ?? p.mrp) : p.mrp, category: p.category, buy_price: variant && variant.buy_price != null ? variant.buy_price : (p.buy_price || 0), preorder: !!p.preorder_on, rental: !!p.is_rental, rent_days: rentDays, subscribe_on: !!p.subscribe_on });
    weight += (Number(p.weight_kg) || 0) * qty;
  }
  return { ok: true, lines, items_total: r2(lines.reduce((a, l) => a + l.qty * l.price, 0)), weight_kg: r2(weight) };
}
async function placeOrderV2(env, shop, settings, b, opts = {}) {
  const DB = env.DB; const sid = shop.id;
  if (String(settings.store_on) === '0') return { ok: false, error: 'This store is closed right now' };
  if (String(settings.vacation_on) === '1') return { ok: false, error: settings.vacation_note || 'We are on a short break. Please order after we reopen.' };
  if (String(settings.shop_status) === 'closed') return { ok: false, error: settings.shop_status_note || 'Shop is closed right now' };
  const openState = shopOpenNow(settings); if (!openState.open && openState.reason === 'hours') return { ok: false, error: `Shop is closed now. We open at ${openState.opens_at}. Please order after that.` };
  const customer = opts.customer || null;
  if (String(settings.guest_order_on) === '0' && !customer) return { ok: false, error: 'Please login to place an order', status: 401 };
  const name = str(b.name || (customer && customer.name), 80), phone = cleanPhone(b.phone || (customer && customer.phone));
  if (name.length < 2) return { ok: false, error: 'Write your full name' };
  if (!phone) return { ok: false, error: 'Mobile number should be 10 digits' };
  const address = b.pickup ? (str(b.address, 300) || 'Shop pickup') : str(b.address, 300); if (!b.pickup && address.length < 10) return { ok: false, error: 'Write the full address (house, street, area)' };
  if (str(b.city, 60).length < 2 && !b.pickup) return { ok: false, error: 'Write your city / town' };
  if (!STATES.includes(b.state) && !b.pickup) return { ok: false, error: 'Choose your state' };
  const party = await findOrMakeParty(DB, sid, 'customer', name, phone);
  if (party && party.blocked) return { ok: false, error: 'Ordering is blocked for this number. Please contact the shop.' };
  const cart = await validateCartLines(DB, sid, b.items); if (!cart.ok) return cart;
  const lines = cart.lines; const itemsTotal = cart.items_total;
  const minOrder = money(settings.min_order); if (minOrder > 0 && itemsTotal < minOrder) return { ok: false, error: `Minimum order is ${rs(minOrder)}` };
  const pin = String(b.pin || '').trim(); if (!validPin(pin) && !b.pickup) return { ok: false, error: 'PIN code should be 6 digits' };
  let deliveryDate = null;
  if (b.delivery_date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.delivery_date))) return { ok: false, error: 'Delivery date looks wrong' };
    const dd = new Date(String(b.delivery_date) + 'T12:00:00');
    if (isNaN(dd) || dd.getTime() < Date.now() - 86400e3) return { ok: false, error: 'Choose a delivery date from today onwards' };
    const holidays = String(settings.holidays || '').split(',').map((x) => x.trim()).filter(Boolean);
    if (holidays.includes(String(b.delivery_date))) return { ok: false, error: 'That date is a shop holiday. Please choose another date.' };
    const allowedDays = safeJson(settings.delivery_days, [0, 1, 2, 3, 4, 5, 6]);
    if (Array.isArray(allowedDays) && allowedDays.length && !allowedDays.includes(dd.getDay())) return { ok: false, error: 'We do not deliver on that day. Please choose another date.' };
    deliveryDate = String(b.delivery_date);
  }
  const method = (b.method || b.pay) === 'cod' ? 'cod' : (b.method || b.pay) === 'razorpay' ? 'razorpay' : (b.method || b.pay) === 'harvest' ? 'harvest' : 'upi';
  if (((b.method || b.pay) === 'phonepe' || (b.method || b.pay) === 'paytm') && !(payMethodOf(settings) === (b.method || b.pay) && payReady(settings))) return { ok: false, error: 'That payment option is not available. Please pay by UPI.' };
  if (method === 'cod' && String(settings.cod_on) === '0') return { ok: false, error: 'Cash on Delivery is not available. Choose UPI.' };
  if (method === 'upi' && !validUpiId(settings.upi_id)) return { ok: false, error: 'UPI is not available. Choose Cash on Delivery.' };
  if ((method === 'upi' || method === 'razorpay') && String(settings.online_pay_on) === '0') return { ok: false, error: 'Online payment is off. Please choose Cash on Delivery.' };
  if (method === 'razorpay' && String(settings.rzp_on) !== '1') return { ok: false, error: 'Card payment is not available. Please pay by UPI.' };
  if (String(settings.home_delivery_on) === '0' && !b.pickup) return { ok: false, error: 'Home delivery is off. Please choose shop pickup.' };
  // discounts: coupon, combo, sales event, first-order, group — best single one wins (no stacking surprises)
  let discount = 0, discountNote = '';
  if (b.coupon) { const c = await applyCoupon(DB, sid, b.coupon, itemsTotal, { phone, categories: lines.map((l) => l.category), product_ids: lines.map((l) => l.product_id) }); if (!c.ok) return c; discount = c.discount; discountNote = 'Coupon ' + c.coupon.code; var couponUsed = c.coupon; }
  const combo = await comboPriceFor(DB, sid, lines); if (combo && combo.save > discount) { discount = combo.save; discountNote = 'Combo: ' + combo.name; }
  const ev = salesEventDiscount(await activeSalesEvents(DB, sid), lines); if (ev && ev.discount > discount) { discount = ev.discount; discountNote = ev.name; }
  const firstOff = money(settings.first_order_off);
  if (firstOff > 0 && itemsTotal >= (money(settings.first_order_min) || 0)) { const prev = await DB.prepare(`SELECT COUNT(*) c FROM orders WHERE shop_id=? AND phone=? AND status<>'cancelled'`).bind(sid, phone).first(); if (prev && prev.c === 0 && firstOff > discount) { discount = firstOff; discountNote = 'First order offer'; } }
  // group orders (Step 27): discount starts when the group reaches 3 orders; earlier members get the same value as Bcoin
  let groupCode = null, groupExisting = 0;
  if (String(settings.group_order_on) === '1') {
    if (b.group_create) groupCode = randHex(8).toUpperCase();
    else if (b.group_code) {
      groupCode = str(b.group_code, 16).toUpperCase();
      groupExisting = (await DB.prepare(`SELECT COUNT(*) c FROM orders WHERE shop_id=? AND group_token=? AND status<>'cancelled'`).bind(sid, groupCode).first()).c;
      if (!groupExisting) return { ok: false, error: 'Group code not found. Check the code or start a new group.' };
      if (groupExisting >= 2) { const gd = r2(itemsTotal * Math.min(50, Number(settings.group_discount_pct) || 0) / 100); if (gd > discount) { discount = gd; discountNote = 'Group order discount'; } }
    }
  }
  if (b.coupon === undefined && await appOn(DB, sid, 'coupon-app')) { // Coupon Auto: apply the best auto coupon quietly
    const autos = (await DB.prepare(`SELECT * FROM coupons WHERE shop_id=? AND active=1 AND auto_apply=1`).bind(sid).all()).results;
    for (const c of autos) { const r = couponDiscount(c, itemsTotal, now()); if (r.ok && r.discount > discount) { discount = r.discount; discountNote = 'Coupon ' + c.code; var couponUsed = c; } }
  }
  const net = r2(itemsTotal - discount);
  let distKm = 0;
  const slat = Number(settings.shop_lat), slng = Number(settings.shop_lng), clat = Number(b.lat), clng = Number(b.lng);
  if (slat && slng && clat && clng) distKm = haversineKm(slat, slng, clat, clng);
  const del = b.pickup ? { fee: 0, days: 0, zone: '', distance_km: 0 } : deliveryFor(settings, net, pin, cart.weight_kg, distKm);
  if (typeof couponUsed !== 'undefined' && couponUsed && couponUsed.kind === 'ship') del.fee = 0; // Free Delivery Coupon (Step 41)
  const codFee = method === 'cod' ? r2(settings.cod_fee) : 0;
  let total = r2(net + del.fee + codFee);
  // Bcoin redeem
  const cfg = coinCfg(settings); let coinUse = { coins: 0, value: 0 };
  const wantCoins = Math.floor(Number(b.coins) || 0);
  if (wantCoins > 0) { const bal = await bcoinBalance(DB, sid, party ? party.id : null, phone); coinUse = coinRedeem(cfg, bal, wantCoins, net); if (!coinUse.ok) return coinUse; }
  let walletUse = 0; const wantWallet = Math.max(0, money(b.wallet_amount) || 0);
  if (wantWallet > 0) { walletUse = Math.min(wantWallet, await walletBalance(DB, sid, phone), r2(total - coinUse.value)); if (!(walletUse > 0)) return { ok: false, error: 'Wallet balance is ₹0' }; }
  let giftUse = 0; const giftCode = String(b.gift_card || '').trim().toUpperCase();
  if (giftCode) { const g = await DB.prepare(`SELECT balance, expires_at FROM gift_cards WHERE shop_id=? AND code=?`).bind(sid, giftCode).first(); if (!g) return { ok: false, error: 'Gift card not found' }; if (g.expires_at && g.expires_at < now()) return { ok: false, error: 'This gift card has expired' }; giftUse = Math.min(r2(g.balance), r2(total - coinUse.value - walletUse)); if (!(giftUse > 0)) return { ok: false, error: 'This gift card has no balance left' }; }
  total = r2(total - coinUse.value - walletUse - giftUse);
  if (total < 0) total = 0;
  // COD partial: pay part now by UPI, rest on delivery
  let codAdvance = 0;
  if (method === 'cod' && String(settings.cod_partial_on) === '1') codAdvance = r2(total * Math.min(90, Math.max(1, Number(settings.cod_partial_pct) || 20)) / 100);
  const token = randHex(16); const t = now();
  const seq = await DB.prepare(`INSERT INTO shop_settings (shop_id, k, v) VALUES (?, 'order_seq', '1001') ON CONFLICT(shop_id, k) DO UPDATE SET v=CAST(v AS INTEGER)+1 RETURNING v`).bind(sid).first();
  const no = 'BP' + seq.v;
  let slot = '', slotDate = null, slotLabel = null;
  if (String(settings.delivery_slot_on) === '1' && b.slot) {
    const raw = str(b.slot, 80); const [dPart, ...rest] = raw.split('|');
    if (/^\d{4}-\d{2}-\d{2}$/.test(dPart) && rest.length) { slotDate = dPart; slotLabel = rest.join('|').slice(0, 60); }
    else slotLabel = raw.slice(0, 60);
    const def = parseSlots(settings).find((x) => x.label === slotLabel);
    if (def && def.cap > 0 && slotDate) { const r = await DB.prepare(`SELECT COUNT(*) c FROM orders WHERE shop_id=? AND slot_date=? AND slot_label=? AND status<>'cancelled'`).bind(sid, slotDate, slotLabel).first(); if (r && r.c >= def.cap) return { ok: false, error: 'That delivery slot is full. Please pick another slot.' }; }
    slot = slotLabel || '';
  }
  const negotiated = String(settings.price_negotiate_on) === '1' && Number(b.offer_price) > 0 ? money(b.offer_price) : null;
  const exchange = b.exchange && b.exchange.name ? { name: str(b.exchange.name, 100), expected: Math.max(0, money(b.exchange.expected) || 0), note: str(b.exchange.note, 200) } : null;
  // coupon claim (audit 2026-12-11): a coupon counts only when its discount actually won, and single/limited-use
  // coupons are claimed atomically BEFORE the order exists so parallel orders cannot spend the same coupon twice
  const couponWon = typeof couponUsed !== 'undefined' && couponUsed && (discountNote === 'Coupon ' + couponUsed.code || couponUsed.kind === 'ship');
  let scratchClaimId = 0, couponClaimed = false;
  if (couponWon && couponUsed.scratch) { scratchClaimId = await scratchClaim(DB, sid, couponUsed.code); if (!scratchClaimId) return { ok: false, error: 'This scratch coupon was already used' }; }
  else if (couponWon) { const u = await DB.prepare(`UPDATE coupons SET used_count=used_count+1 WHERE id=? AND shop_id=? AND (max_uses IS NULL OR max_uses=0 OR used_count<max_uses)`).bind(couponUsed.id, sid).run(); if (!u.meta.changes) return { ok: false, error: 'This coupon was already used' }; couponClaimed = true; }
  let ins;
  try {
  ins = await DB.prepare(`INSERT INTO orders (shop_id, no, token, name, phone, address, city, pin, state, note, items_total, discount, coupon_code, ship_fee, cod_fee, total, pay_method, pay_status, status, created_at, updated_at,
    customer_id, slot, slot_date, slot_label, instruction, gift_message, coin_used, coin_value, wallet_used, gift_card_code, gift_card_used, group_id, group_token, preorder, urgent, landmark, address_lat, address_lng, negotiated_price, negotiation_status, exchange_json, coins_phone, zone, pickup, delivery_date, photo_id, gift_hide_sender, distance_km)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'placed', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(sid, no, token, name, phone, address, str(b.city, 60), pin, STATES.includes(b.state) ? b.state : '', str(b.note, 200), itemsTotal, discount, couponWon ? couponUsed.code : (discountNote || null), del.fee, codFee, total,
      method === 'harvest' ? 'due' : method, method === 'cod' ? 'cod' : 'awaiting', t, t,
      customer ? customer.id : (await customerByPhone(DB, phone, name) || {}).id || null, slot || null, slotDate, slotLabel, str(b.instruction, 200) || null, str(b.gift_message, 200) || null,
      coinUse.coins || null, coinUse.value || null, walletUse || null, giftCode || null, giftUse || null, opts.group_id || null, groupCode,
      lines.some((l) => l.preorder) ? 1 : 0, b.urgent && String(settings.emergency_priority_on) === '1' ? 1 : 0, str(b.landmark, 100) || null,
      Number(b.lat) || null, Number(b.lng) || null, negotiated, negotiated ? 'offered' : null, exchange ? JSON.stringify(exchange) : null, phone, del.zone || null,
      b.pickup ? 1 : 0, deliveryDate, Number(b.photo_id) || null, b.gift_hide_sender ? 1 : 0, distKm || null).run();
  } catch (e) { // the order never landed: give the claimed coupon back
    if (scratchClaimId) await scratchClaimRelease(DB, scratchClaimId);
    if (couponClaimed) await DB.prepare(`UPDATE coupons SET used_count=MAX(0, used_count-1) WHERE id=?`).bind(couponUsed.id).run();
    throw e;
  }
  const orderId = ins.meta.last_row_id;
  if (scratchClaimId) await scratchClaimBind(DB, scratchClaimId, orderId);
  await DB.batch(lines.map((l) => DB.prepare(`INSERT INTO order_items (shop_id, order_id, product_id, name, qty, price, mrp, buy_price, variant_id, variant_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(sid, orderId, l.product_id, l.name, l.qty, l.price, l.mrp ?? null, l.buy_price, l.variant_id, l.variant_name)));
  if (coinUse.coins > 0) await coinMoveByPhone(DB, sid, phone, name, -coinUse.coins, 'redeem', 'order:' + orderId, 'Order ' + no);
  if (walletUse > 0) await walletMove(DB, sid, phone, name, -walletUse, 'order', 'order:' + orderId, 'Order ' + no);
  if (giftCode && giftUse > 0) await giftCardUse(DB, sid, giftCode, giftUse, 'order:' + orderId);
  // referral capture (Refer & Earn): one referral per referee per shop, ever — repeat orders with the code do not re-arm the reward
  const refCode = str(b.ref, 20).toUpperCase();
  if (refCode && String(settings.refer_on) === '1') {
    const referrer = await DB.prepare(`SELECT * FROM parties WHERE shop_id=? AND referral_code=?`).bind(sid, refCode).first();
    if (referrer && referrer.phone && referrer.phone !== phone) {
      const existing = await DB.prepare(`SELECT id FROM customer_referrals WHERE shop_id=? AND referee_phone=?`).bind(sid, phone).first();
      if (!existing) await DB.prepare(`INSERT INTO customer_referrals (shop_id, referrer_phone, referee_phone, status, created_at) VALUES (?, ?, ?, 'pending', ?)`).bind(sid, referrer.phone, phone, t).run();
    }
  }
  // subscription + rental side records
  if (b.subscribe_days && lines.some((l) => l.subscribe_on)) await DB.prepare(`INSERT INTO subscriptions (shop_id, customer_id, phone, name, items_json, every_days, next_at, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`).bind(sid, customer ? customer.id : null, phone, name, JSON.stringify(lines.map((l) => ({ product_id: l.product_id, variant_id: l.variant_id, qty: l.qty }))), Math.min(90, Math.max(1, Math.round(Number(b.subscribe_days) || 7))), t + Math.min(90, Math.max(1, Math.round(Number(b.subscribe_days) || 7))) * 86400e3, t).run();
  for (const l of lines) if (l.rental) await DB.prepare(`INSERT INTO rentals (shop_id, product_id, order_id, phone, name, rent_price, deposit, due_at, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'booked', ?)`).bind(sid, l.product_id, orderId, phone, name, l.price, r2(l.price * 2), t + (l.rent_days || 7) * 86400e3, t).run();
  // price test conversion (Step 25)
  const ptm = /^(\d+):([ab])$/.exec(String(b.pt || ''));
  if (ptm) await DB.prepare(`UPDATE price_tests SET ${ptm[2] === 'b' ? 'orders_b' : 'orders_a'}=${ptm[2] === 'b' ? 'orders_b' : 'orders_a'}+1 WHERE id=? AND shop_id=?`).bind(Number(ptm[1]), sid).run();
  // group reached 3 orders: earlier members get their discount value as Bcoin
  if (groupCode && groupExisting === 2) {
    const earlier = (await DB.prepare(`SELECT id, phone, name, items_total FROM orders WHERE shop_id=? AND group_token=? AND id<>? AND status<>'cancelled'`).bind(sid, groupCode, orderId).all()).results;
    const pct = Math.min(50, Number(settings.group_discount_pct) || 0);
    for (const e of earlier) { const val = r2(e.items_total * pct / 100); const coins = Math.floor(val / (cfg.value || 0.5)); if (coins > 0) await coinMoveByPhone(DB, sid, e.phone, e.name, coins, 'group', 'order:' + e.id, 'Group order discount'); }
    await notify(DB, sid, 'owner', 'Group order complete', `Group ${groupCode} reached 3 orders. Discount given.`, 'order', 'order:' + orderId);
  }
  await DB.prepare(`DELETE FROM saved_carts WHERE shop_id=? AND phone=?`).bind(sid, phone).run();
  await notify(DB, sid, 'owner', 'New order ' + no, `${name} ordered ${rs(total)} (${method.toUpperCase()}).`, 'order', 'order:' + orderId);
  await fireWebhooks(DB, sid, 'order.placed', { no, total, phone, method });
  if (String(settings.auto_accept_on) === '1' && (method === 'cod' || total === 0)) await orderAction(DB, sid, orderId, { action: 'confirm' });
  return { ok: true, id: orderId, no, token, total, items_total: itemsTotal, discount, discount_note: discountNote, combo_save: combo && discountNote === 'Combo: ' + combo.name ? combo.save : 0, ship: del.fee, eta_days: del.days, cod_advance: codAdvance, coins_used: coinUse.coins, coin_value: coinUse.value, wallet_used: walletUse, gift_used: giftUse, group_code: groupCode, group_count: groupCode ? groupExisting + 1 : 0 };
}
// ---- lazy sweeps: reminders and housekeeping that run on real requests (Pages has no cron; throttled per shop)
async function lazySweeps(env, DB, sid, ctx) {
  try {
    const last = await DB.prepare(`SELECT v FROM shop_settings WHERE shop_id=? AND k='sweep_at'`).bind(sid).first();
    const t = now(); if (last && t - Number(last.v) < 15 * 60e3) return;
    await DB.prepare(`INSERT INTO shop_settings (shop_id, k, v) VALUES (?, 'sweep_at', ?) ON CONFLICT(shop_id, k) DO UPDATE SET v=excluded.v`).bind(sid, String(t)).run();
    const settings = await shopSettings(DB, { id: sid, name: '', slug: '' });
    const shopRow = await DB.prepare(`SELECT name FROM shops WHERE id=?`).bind(sid).first(); const shopName = shopRow ? shopRow.name : '';
    await subscriptionSweep(DB, sid);
    // back-in-stock + wishlist price-drop + category new-product alerts
    const alerts = (await DB.prepare(`SELECT a.*, p.name pname, p.stock, p.sell_price FROM stock_alerts a JOIN products p ON p.id=a.product_id WHERE a.shop_id=? AND a.notified_at IS NULL AND p.stock>0 LIMIT 50`).bind(sid).all()).results;
    for (const a of alerts) { await notify(DB, sid, 'customer', 'Back in stock!', `${a.pname} is available again at ${shopName} — ${rs(a.sell_price)}.`, 'stock', 'product:' + a.product_id, a.customer_id, a.phone); await DB.prepare(`UPDATE stock_alerts SET notified_at=? WHERE id=?`).bind(t, a.id).run(); }
    if (String(settings.price_drop_on) !== '0') {
      const minPct = Math.max(0, Number(settings.price_drop_min_pct) || 0);
      const wishes = (await DB.prepare(`SELECT w.customer_id, w.product_id, w.last_price, p.name pname, p.sell_price, c.phone FROM wishlists w JOIN products p ON p.id=w.product_id JOIN customers c ON c.id=w.customer_id WHERE w.shop_id=? AND w.last_price IS NOT NULL AND p.sell_price<w.last_price LIMIT 50`).bind(sid).all()).results;
      for (const w of wishes) { const pct = w.last_price > 0 ? (w.last_price - w.sell_price) / w.last_price * 100 : 0; if (pct < minPct) continue; await notify(DB, sid, 'customer', 'Price dropped!', `${w.pname} is now ${rs(w.sell_price)} (was ${rs(w.last_price)}) at ${shopName}.`, 'price-drop', 'product:' + w.product_id, w.customer_id, w.phone); await DB.prepare(`UPDATE wishlists SET last_price=? WHERE customer_id=? AND product_id=? AND shop_id=?`).bind(w.sell_price, w.customer_id, w.product_id, sid).run(); }
    }
    // product requests fulfilled by a matching new product
    const reqs = (await DB.prepare(`SELECT * FROM product_requests WHERE shop_id=? AND status='open' LIMIT 50`).bind(sid).all()).results;
    for (const r of reqs) { const p = await DB.prepare(`SELECT id, name FROM products WHERE shop_id=? AND deleted=0 AND LOWER(name) LIKE ? LIMIT 1`).bind(sid, '%' + String(r.name).toLowerCase().slice(0, 40) + '%').first(); if (p) { await DB.prepare(`UPDATE product_requests SET status='fulfilled' WHERE id=?`).bind(r.id).run(); await notify(DB, sid, 'customer', 'Your requested product is here', `${p.name} is now available at ${shopName}.`, 'request', 'product:' + p.id, r.customer_id, r.phone); } }
    // abandoned carts: remind once after the owner's delay (setting or Abandoned Cart app)
    if (String(settings.cart_remind_on) !== '0' || await appOn(DB, sid, 'abandoned-cart')) {
      const delayMs = Math.max(1, Number(settings.cart_remind_hours) || 4) * 3600e3;
      const carts = (await DB.prepare(`SELECT * FROM saved_carts WHERE shop_id=? AND notified_at IS NULL AND updated_at<? LIMIT 30`).bind(sid, t - delayMs).all()).results;
      for (const c of carts) { if (c.customer_id || c.phone) await notify(DB, sid, 'customer', 'Your cart is waiting', `You left items in your cart at ${shopName}. Complete your order before stock ends!`, 'cart', 'cart', c.customer_id, c.phone); await DB.prepare(`UPDATE saved_carts SET notified_at=? WHERE id=?`).bind(t, c.id).run(); }
    }
    // baki reminders to the owner (Baki Auto Reminder) + supplier payment reminders
    const remindDays = Math.max(1, Number(settings.baki_reminder_days) || 3);
    const dues = (await DB.prepare(`SELECT p.id, p.name, p.phone, p.type, ROUND(SUM(l.amount), 2) bal, MIN(l.at) oldest FROM ledger l JOIN parties p ON p.id=l.party_id WHERE l.shop_id=? GROUP BY p.id HAVING bal>0`).bind(sid).all()).results;
    for (const d of dues) {
      const days = Math.floor((t - d.oldest) / 86400e3);
      if (days >= remindDays) { const seen = await DB.prepare(`SELECT id FROM notifications WHERE shop_id=? AND kind=? AND ref=? AND created_at>?`).bind(sid, d.type === 'supplier' ? 'supplier-due' : 'baki-remind', 'party:' + d.id, t - 3 * 86400e3).first(); if (!seen) await notify(DB, sid, 'owner', d.type === 'supplier' ? 'Supplier payment due' : 'Baki reminder', `${d.name || d.phone} — ${rs(d.bal)} due for ${days} days.`, d.type === 'supplier' ? 'supplier-due' : 'baki-remind', 'party:' + d.id); }
      if (d.type === 'customer' && days >= remindDays) { const party = await partyById(DB, sid, d.id); if (party && party.credit_plan === 'auto-wallet' && d.phone) { const wb = await walletBalance(DB, sid, d.phone); if (wb > 0) await partyPay(DB, sid, { party_id: d.id, amount: Math.min(wb, d.bal), note: 'Auto pay from wallet' }).then(async (r) => { if (r.ok) await walletMove(DB, sid, d.phone, d.name, -Math.min(wb, d.bal), 'baki-auto', 'party:' + d.id, 'Baki auto pay'); }); } }
    }
    // expiry + warranty + license + salary + rent + festival-stock + coin-expiry reminders (once per 3 days each)
    const remind = async (kind, title, body, ref) => { const seen = await DB.prepare(`SELECT id FROM notifications WHERE shop_id=? AND kind=? AND ref=? AND created_at>?`).bind(sid, kind, ref, t - 3 * 86400e3).first(); if (!seen) await notify(DB, sid, 'owner', title, body, kind, ref); };
    const exp = await expiryLists(DB, sid);
    if (exp.expired.length) await remind('expiry', 'Expired stock', `${exp.expired.length} items are past expiry date. Remove or return them.`, 'expiry');
    else if (exp.expiring_soon.length) await remind('expiry', 'Stock expiring soon', `${exp.expiring_soon.length} items expire within 30 days.`, 'expiry');
    const warSoon = await DB.prepare(`SELECT COUNT(*) c FROM warranties WHERE shop_id=? AND expires_at>=? AND expires_at<?`).bind(sid, t, t + 30 * 86400e3).first();
    if (warSoon.c) await remind('warranty', 'Warranties ending soon', `${warSoon.c} customer warranties end within 30 days.`, 'warranty');
    const lic = (await DB.prepare(`SELECT name, expires_at FROM trade_licenses WHERE shop_id=? AND expires_at IS NOT NULL AND expires_at<?`).bind(sid, t + 60 * 86400e3).all()).results;
    for (const l of lic) await remind('license', 'Trade license reminder', `${l.name} expires on ${dayOf(l.expires_at)}. Renew it in time.`, 'license:' + l.name);
    const ins = (await DB.prepare(`SELECT name, renew_at FROM insurance_records WHERE shop_id=? AND renew_at IS NOT NULL AND renew_at<?`).bind(sid, t + 30 * 86400e3).all()).results;
    for (const l of ins) await remind('insurance', 'Insurance renewal', `${l.name} renews on ${dayOf(l.renew_at)}.`, 'insurance:' + l.name);
    const rentDay = Number(settings.rent_reminder_day) || 0; const todayD = Number(dayOf(t).slice(8, 10));
    if (rentDay && todayD === rentDay) await remind('rent', 'Rent reminder', 'Shop rent day is today.', 'rent:' + dayOf(t).slice(0, 7));
    const staffDue = (await DB.prepare(`SELECT name, salary_date FROM staff WHERE shop_id=? AND active=1 AND salary_date=?`).bind(sid, todayD).all()).results;
    for (const s of staffDue) await remind('salary', 'Salary day', `${s.name}'s salary day is today.`, 'salary:' + s.name + ':' + dayOf(t).slice(0, 7));
    const expDays = Number(settings.coin_expiry_days) || 0;
    if (expDays > 0) { // coin expiry: expire old earn rows' remaining value (simple FIFO approximation: expire accounts' oldest earns)
      const old = (await DB.prepare(`SELECT account_id, SUM(delta) bal FROM bcoin_ledger WHERE shop_id=? AND at<? GROUP BY account_id HAVING bal>0 LIMIT 50`).bind(sid, t - expDays * 86400e3).all()).results;
      for (const o of old) { const acc = await DB.prepare(`SELECT * FROM bcoin_accounts WHERE id=?`).bind(o.account_id).first(); if (!acc) continue; const already = await DB.prepare(`SELECT COALESCE(SUM(-delta), 0) x FROM bcoin_ledger WHERE account_id=? AND kind='expire'`).bind(o.account_id).first(); const expireAmt = Math.min(acc.balance, Math.max(0, Math.floor(o.bal - (already.x || 0)))); if (expireAmt > 0) { await DB.batch([DB.prepare(`INSERT INTO bcoin_ledger (account_id, shop_id, delta, kind, note, at) VALUES (?, ?, ?, 'expire', 'Bcoin expired', ?)`).bind(o.account_id, sid, -expireAmt, t), DB.prepare(`UPDATE bcoin_accounts SET balance=balance-? WHERE id=?`).bind(expireAmt, o.account_id)]); await notify(DB, sid, 'customer', 'Bcoin expired', `${expireAmt} Bcoin expired. Use your Bcoin before it expires!`, 'coin', 'coin', null, acc.phone.startsWith('p') ? null : acc.phone); } }
    }
    // festival sale announce: one broadcast push when a sale starts (owner can turn it off)
    const freshSales = (await DB.prepare(`SELECT * FROM sales_events WHERE shop_id=? AND active=1 AND announced=0 AND (starts_at IS NULL OR starts_at<=?) LIMIT 5`).bind(sid, t).all()).results;
    for (const ev of freshSales) { await DB.prepare(`UPDATE sales_events SET announced=1 WHERE id=?`).bind(ev.id).run(); if (String(settings.sale_announce_on) !== '0') await pushBroadcast(DB, sid, ev.name + ' is live!', `${ev.kind === 'flat' ? rs(ev.value) + ' off' : ev.value + '% off'} at ${shopName}. Shop now!`, '/s/' + (shopRow ? (await DB.prepare(`SELECT slug FROM shops WHERE id=?`).bind(sid).first() || {}).slug || '' : '')); }
    // birthday gifts: customers (account birthday) get Bcoin or a coupon once a year; counter parties keep the coin gift
    const todayMD = dayOf(t).slice(5); const yearNow = Number(dayOf(t).slice(0, 4));
    if (String(settings.birthday_on) !== '0') {
      const custBdays = (await DB.prepare(`SELECT id, name, phone FROM customers WHERE birthday LIKE ? AND phone<>'' LIMIT 50`).bind('%-' + todayMD).all()).results;
      for (const cb of custBdays) {
        const seen = await DB.prepare(`SELECT id FROM birthday_gifts WHERE shop_id=? AND customer_id=? AND year=?`).bind(sid, cb.id, yearNow).first(); if (seen) continue;
        if (settings.birthday_gift_kind === 'coupon') {
          const pct = Math.min(90, Math.max(1, Number(settings.birthday_coupon_pct) || 10)); const days = Math.max(1, Number(settings.birthday_coupon_days) || 7);
          const code = 'BDAY' + randHex(3).toUpperCase();
          await DB.prepare(`INSERT INTO coupons (shop_id, code, kind, value, min_order, expires_at, active, used_count, created_at, starts_at, max_uses) VALUES (?, ?, 'percent', ?, 0, ?, 1, 0, ?, ?, 1)`).bind(sid, code, pct, t + days * 86400e3, t, t).run();
          await DB.prepare(`INSERT INTO birthday_gifts (shop_id, customer_id, phone, year, kind, amount, code, at) VALUES (?, ?, ?, ?, 'coupon', ?, ?, ?)`).bind(sid, cb.id, cb.phone, yearNow, pct, code, t).run();
          await notify(DB, sid, 'customer', 'Happy Birthday!', `Your birthday gift from ${shopName}: ${pct}% OFF coupon ${code} (valid ${days} days).`, 'birthday', 'customer:' + cb.id, cb.id, cb.phone);
        } else {
          const coins = Math.max(0, Math.round(Number(settings.birthday_coins) || 50)); if (!coins) continue;
          await DB.prepare(`INSERT INTO birthday_gifts (shop_id, customer_id, phone, year, kind, amount, at) VALUES (?, ?, ?, ?, 'coins', ?, ?)`).bind(sid, cb.id, cb.phone, yearNow, coins, t).run();
          await coinMoveByPhone(DB, sid, cb.phone, cb.name, coins, 'birthday', 'customer:' + cb.id, 'Birthday Bcoin');
          await notify(DB, sid, 'customer', 'Happy Birthday!', `We added ${coins} Bcoin to your account at ${shopName}. Enjoy your day!`, 'birthday', 'customer:' + cb.id, cb.id, cb.phone);
        }
      }
      const bcoins = Math.max(0, Math.round(Number(settings.birthday_coins) || 50));
      const bdays = (await DB.prepare(`SELECT id, name, phone FROM parties WHERE shop_id=? AND birthday LIKE ? AND phone<>'' LIMIT 50`).bind(sid, '%-' + todayMD).all()).results;
      for (const bd of bdays) { const seen = await DB.prepare(`SELECT id FROM bcoin_ledger WHERE shop_id=? AND kind='birthday' AND ref=? AND at>?`).bind(sid, 'party:' + bd.id, dayStart(t)).first(); if (!seen && bcoins) { await coinMove(DB, sid, bd.id, bcoins, 'birthday', 'party:' + bd.id, 'Birthday Bcoin'); await notify(DB, sid, 'customer', 'Happy Birthday!', `We added ${bcoins} Bcoin to your account. Enjoy your day!`, 'birthday', 'party:' + bd.id, null, bd.phone); } }
    }
    if (settings.shop_anniversary && settings.shop_anniversary.slice(5) === todayMD) await remind('anniversary', 'Shop anniversary', 'Today is your shop anniversary. Run a special offer!', 'anniversary:' + dayOf(t).slice(0, 4));
    // daily Drive backup (lazy: first request after 24h)
    if (String(settings.drive_on) === '1' && String(settings.auto_backup_on) === '1') {
      const lastB = await DB.prepare(`SELECT MAX(at) a FROM backup_log WHERE shop_id=? AND destination='drive' AND ok=1`).bind(sid).first();
      if (!lastB || !lastB.a || t - lastB.a > 24 * 3600e3) { const p = driveBackupShop(env, DB, sid).catch(() => {}); if (ctx && ctx.waitUntil) ctx.waitUntil(p); }
    }
  } catch (e) { console.log('sweep failed', String(e && e.message || e)); }
}
// ---- Google Drive backup (Step 11/38/56): per-shop OAuth refresh token; manual + daily + combined
async function googleClient(DB) { return { id: (await getSetting(DB, 'google_client_id')) || '', secret: (await getSetting(DB, 'google_client_secret')) || '' }; }
async function driveAccessToken(env, DB, sid) {
  const tok = await DB.prepare(`SELECT refresh_token FROM drive_tokens WHERE shop_id=?`).bind(sid).first(); if (!tok || !tok.refresh_token) return null;
  const { id, secret } = await googleClient(DB); if (!id || !secret) return null;
  const r = await io.fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: id, client_secret: secret, refresh_token: tok.refresh_token, grant_type: 'refresh_token' }) });
  const j = await r.json().catch(() => null); return j && j.access_token ? j.access_token : null;
}
async function driveUpload(env, DB, sid, filename, text) {
  const at = await driveAccessToken(env, DB, sid); if (!at) return { ok: false, error: 'Google Drive is not connected' };
  const boundary = 'dk' + randHex(8);
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: filename, mimeType: 'application/json' })}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${text}\r\n--${boundary}--`;
  const r = await io.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', { method: 'POST', headers: { authorization: 'Bearer ' + at, 'content-type': 'multipart/related; boundary=' + boundary }, body });
  const j = await r.json().catch(() => null);
  return r.ok && j && j.id ? { ok: true, file_id: j.id } : { ok: false, error: 'Drive upload failed' };
}
async function driveBackupShop(env, DB, sid) {
  const data = await shopBackup(DB, sid);
  const text = JSON.stringify(data);
  const r = await driveUpload(env, DB, sid, `dokanly-backup-${dayOf(now())}.json`, text);
  await DB.prepare(`INSERT INTO backup_log (shop_id, kind, destination, size, ok, note, at) VALUES (?, 'shop', 'drive', ?, ?, ?, ?)`).bind(sid, text.length, r.ok ? 1 : 0, r.ok ? 'Drive file ' + r.file_id : r.error, now()).run();
  return r;
}
async function driveBackupCombined(env, DB, ownerId) {
  const shops = await ownerShops(DB, ownerId); if (!shops.length) return { ok: false, error: 'No businesses found' };
  const all = { app: 'dokanly', version: APP_VERSION, kind: 'combined', at: now(), businesses: [] };
  for (const s of shops) all.businesses.push({ shop: { id: s.id, slug: s.slug, name: s.name }, backup: await shopBackup(DB, s.id) });
  const text = JSON.stringify(all);
  const r = await driveUpload(env, DB, shops[0].id, `dokanly-all-businesses-${dayOf(now())}.json`, text);
  await DB.prepare(`INSERT INTO backup_log (shop_id, kind, destination, size, ok, note, at) VALUES (?, 'combined', 'drive', ?, ?, ?, ?)`).bind(shops[0].id, text.length, r.ok ? 1 : 0, r.ok ? shops.length + ' businesses, Drive file ' + r.file_id : r.error, now()).run();
  return { ...r, businesses: shops.length };
}
// ---- customer accounts (Step 2/32): Google + email login, free route only
async function customerPublic(c, DB) {
  const addrs = (await DB.prepare(`SELECT * FROM customer_addresses WHERE customer_id=? ORDER BY is_default DESC, id`).bind(c.id).all()).results;
  return { id: c.id, name: c.name || '', phone: c.phone || '', email: c.email || '', size_pref: c.size_pref || '', birthday: c.birthday || '', budget_monthly: Number(c.budget_monthly) || 0, addresses: addrs };
}
async function googleVerifyIdToken(env, DB, idToken) {
  const { id } = await googleClient(DB); if (!id) return { ok: false, error: 'Google login is not set up yet. Use email login.' };
  const r = await io.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken));
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.aud !== id || !j.sub) return { ok: false, error: 'Google login failed. Try again.' };
  return { ok: true, sub: j.sub, email: cleanEmail(j.email), name: str(j.name, 80) };
}
async function apiCustomer(req, env, path, method, url) {
  const DB = env.DB;
  const me = await customerOf(req, DB);
  if (path === '/api/customer/register' && method === 'POST') {
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    const b = await body(req); if (!b) return bad('Bad request');
    const email = cleanEmail(b.email); if (!email) return bad('Write a correct email');
    const prob = pwProblem(b.password); if (prob) return bad(prob);
    const phone = b.phone ? cleanPhone(b.phone) : ''; if (b.phone && !phone) return bad('Mobile number should be 10 digits');
    const ip = await ipKey(req); if (!(await rateOk(DB, 'custreg:' + ip, 10, 3600e3))) return bad('Too many tries. Wait an hour.', 429);
    if (await DB.prepare(`SELECT id FROM customers WHERE email=?`).bind(email).first()) return bad('This email is already registered. Please login.');
    // phone ownership (audit 2026-12-11): a phone already on a registered account cannot be claimed by another account;
    // a guest row (created by guest orders, no login) is adopted so the real customer keeps their order history
    let adoptId = 0;
    if (phone) {
      const holders = (await DB.prepare(`SELECT id, email, pw_hash, google_sub FROM customers WHERE phone=? ORDER BY id`).bind(phone).all()).results;
      if (holders.some((h) => h.email || h.pw_hash || h.google_sub)) return bad('This mobile number is already registered. Please login.');
      if (holders.length) adoptId = holders[0].id;
    }
    const salt = randHex(16); const pwHash = await hashPw(b.password, salt);
    let id;
    if (adoptId) { await DB.prepare(`UPDATE customers SET name=?, email=?, pw_hash=?, salt=?, iter=? WHERE id=?`).bind(str(b.name, 80), email, pwHash, salt, PBKDF2_ITER, adoptId).run(); id = adoptId; }
    else id = (await DB.prepare(`INSERT INTO customers (name, phone, email, pw_hash, salt, iter, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(str(b.name, 80), phone || null, email, pwHash, salt, PBKDF2_ITER, now()).run()).meta.last_row_id;
    return json({ ok: true, customer: await customerPublic({ id, name: str(b.name, 80), phone, email }, DB) }, 200, { 'set-cookie': await newCustomerSession(DB, id) });
  }
  if (path === '/api/customer/login' && method === 'POST') {
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    const b = await body(req); if (!b) return bad('Bad request');
    const email = cleanEmail(b.email); const ip = await ipKey(req);
    if (!(await rateOk(DB, 'custlogin:' + ip, 10, 15 * 60e3))) return bad('Too many tries. Wait 15 minutes.', 429);
    const c = email ? await DB.prepare(`SELECT * FROM customers WHERE email=?`).bind(email).first() : null;
    if (!c || !c.pw_hash || !safeEq(await hashPw(String(b.password || ''), c.salt, c.iter), c.pw_hash)) return bad('Wrong email or password', 401);
    return json({ ok: true, customer: await customerPublic(c, DB) }, 200, { 'set-cookie': await newCustomerSession(DB, c.id) });
  }
  if (path === '/api/customer/google-callback' && method === 'GET') { // Google sign-in redirect flow (CSP-safe: no Google script on our pages)
    const code = url.searchParams.get('code'); const slug = /^[a-z0-9-]{3,30}$/.test(url.searchParams.get('state') || '') ? url.searchParams.get('state') : '';
    const back = slug ? '/s/' + slug + '/account' : '/';
    if (!code) return redirect(back + '?err=google');
    const cid = await getSetting(DB, 'google_client_id'); const secret = await getSetting(DB, 'google_client_secret');
    if (!cid || !secret) return redirect(back + '?err=google');
    try {
      const r = await io.fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code, client_id: cid, client_secret: secret, redirect_uri: url.origin + '/api/customer/google-callback', grant_type: 'authorization_code' }).toString() });
      const j = await r.json(); if (!j || !j.id_token) return redirect(back + '?err=google');
      const v = await googleVerifyIdToken(env, DB, j.id_token); if (!v.ok) return redirect(back + '?err=google');
      let c = await DB.prepare(`SELECT * FROM customers WHERE google_sub=?`).bind(v.sub).first();
      if (!c && v.email) c = await DB.prepare(`SELECT * FROM customers WHERE email=?`).bind(v.email).first();
      if (!c) { const id = (await DB.prepare(`INSERT INTO customers (name, email, google_sub, created_at) VALUES (?, ?, ?, ?)`).bind(v.name, v.email || null, v.sub, now()).run()).meta.last_row_id; c = { id }; }
      else if (!c.google_sub) await DB.prepare(`UPDATE customers SET google_sub=? WHERE id=?`).bind(v.sub, c.id).run();
      return redirect(back, { 'set-cookie': await newCustomerSession(DB, c.id) });
    } catch (_) { return redirect(back + '?err=google'); }
  }
  if (path === '/api/customer/google' && method === 'POST') {
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    const b = await body(req); if (!b || !b.id_token) return bad('Bad request');
    const v = await googleVerifyIdToken(env, DB, String(b.id_token)); if (!v.ok) return bad(v.error, 401);
    let c = await DB.prepare(`SELECT * FROM customers WHERE google_sub=?`).bind(v.sub).first();
    if (!c && v.email) c = await DB.prepare(`SELECT * FROM customers WHERE email=?`).bind(v.email).first();
    if (!c) { const id = (await DB.prepare(`INSERT INTO customers (name, email, google_sub, created_at) VALUES (?, ?, ?, ?)`).bind(v.name, v.email || null, v.sub, now()).run()).meta.last_row_id; c = { id, name: v.name, email: v.email, phone: '' }; }
    else if (!c.google_sub) await DB.prepare(`UPDATE customers SET google_sub=? WHERE id=?`).bind(v.sub, c.id).run();
    return json({ ok: true, customer: await customerPublic(c, DB) }, 200, { 'set-cookie': await newCustomerSession(DB, c.id) });
  }
  if (path === '/api/customer/forgot' && method === 'POST') {
    const b = await body(req); const email = b ? cleanEmail(b.email) : '';
    if (!email) return bad('Write your email');
    const c = await DB.prepare(`SELECT id FROM customers WHERE email=?`).bind(email).first();
    if (c) {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      await DB.prepare(`INSERT INTO customer_otps (email, code_hash, expires_at, created_at) VALUES (?, ?, ?, ?)`).bind(email, await sha256hex(code), now() + 15 * 60e3, now()).run();
      const sent = await sendMail(env, DB, email, 'Your Dokanly password reset code', `Your reset code is ${code}. It works for 15 minutes.`);
      if (!sent.ok) return bad('Email sending is not set up for this shop. Please contact the shop on WhatsApp to reset your password.');
    }
    return json({ ok: true, note: 'If this email is registered, a reset code was sent.' });
  }
  if (path === '/api/customer/reset' && method === 'POST') {
    const b = await body(req); const email = b ? cleanEmail(b.email) : ''; const code = String((b && b.code) || '');
    const prob = pwProblem(b && b.password); if (prob) return bad(prob);
    const row = await DB.prepare(`SELECT * FROM customer_otps WHERE email=? AND used=0 AND expires_at>? ORDER BY id DESC LIMIT 1`).bind(email, now()).first();
    if (!row || !safeEq(await sha256hex(code), row.code_hash)) return bad('Wrong or expired code', 401);
    await DB.prepare(`UPDATE customer_otps SET used=1 WHERE id=?`).bind(row.id).run();
    const salt = randHex(16);
    await DB.prepare(`UPDATE customers SET pw_hash=?, salt=?, iter=? WHERE email=?`).bind(await hashPw(b.password, salt), salt, PBKDF2_ITER, email).run();
    const c = await DB.prepare(`SELECT * FROM customers WHERE email=?`).bind(email).first();
    await DB.prepare(`DELETE FROM customer_sessions WHERE customer_id=?`).bind(c.id).run();
    return json({ ok: true, customer: await customerPublic(c, DB) }, 200, { 'set-cookie': await newCustomerSession(DB, c.id) });
  }
  if (path === '/api/customer/logout' && method === 'POST') {
    const tok = cookieOf(req, CUST_COOKIE); if (tok) await DB.prepare(`DELETE FROM customer_sessions WHERE id_hash=?`).bind(await sha256hex(tok)).run();
    return json({ ok: true }, 200, { 'set-cookie': clearCustCookie });
  }
  // ---- web push (public key + subscribe). Subscribe works logged-in, or as a guest holding an order link token:
  // the shop always comes from the server-side order/shop row, never trusted from the client.
  if (path === '/api/customer/push-key' && method === 'GET') {
    const keys = await pushVapidKeys(DB); if (!keys) return bad('Notifications are not ready yet', 503);
    return json({ ok: true, public_key: keys.publicKey });
  }
  if (path === '/api/customer/push' && (method === 'POST' || method === 'DELETE')) {
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    const b = await body(req); if (!b || !b.endpoint) return bad('Bad request');
    let shopId = null, customerId = null;
    const tok = /^[0-9a-f]{32}$/.test(String(b.order_token || '')) ? String(b.order_token) : '';
    if (tok) {
      const o = await DB.prepare(`SELECT * FROM orders WHERE token=?`).bind(tok).first(); if (!o) return bad('Order not found', 404);
      shopId = o.shop_id; customerId = o.customer_id || null;
      if (!customerId && o.phone) { const c = await customerByPhone(DB, o.phone, o.name); customerId = c ? c.id : null; }
    } else {
      if (!me) return bad('Please login first', 401);
      customerId = me.id;
      const slug = /^[a-z0-9-]{3,30}$/.test(String(b.shop_slug || '')) ? String(b.shop_slug) : '';
      if (slug) { const s = await DB.prepare(`SELECT id FROM shops WHERE slug=?`).bind(slug).first(); if (!s) return bad('Shop not found', 404); shopId = s.id; if (b.shop_id && Number(b.shop_id) !== shopId) return bad('Shop mismatch'); }
      else if (b.shop_id) { const s = await DB.prepare(`SELECT id FROM shops WHERE id=?`).bind(Number(b.shop_id)).first(); if (!s) return bad('Shop not found', 404); shopId = s.id; }
      else return bad('Shop missing');
    }
    if (method === 'DELETE') { await DB.prepare(`DELETE FROM push_subscriptions WHERE endpoint=? AND audience='customer' AND customer_id=?`).bind(str(b.endpoint, 1000), customerId || -1).run(); return json({ ok: true }); }
    const kin = (b.keys && typeof b.keys === 'object') ? b.keys : b;
    const okSub = await pushUpsertSub(DB, { shopId, customerId, userId: null, audience: 'customer', endpoint: str(b.endpoint, 1000), p256dh: str(kin.p256dh, 200), auth: str(kin.auth, 100), ua: str(req.headers.get('user-agent') || '', 200) });
    if (!okSub) return bad('This phone could not be registered for notifications');
    return json({ ok: true });
  }
  if (!me) return bad('Please login first', 401);
  if (path === '/api/customer/me' && method === 'GET') return json({ ok: true, customer: await customerPublic(me, DB) });
  if (path === '/api/customer/me' && method === 'PUT') {
    const b = await body(req); if (!b) return bad('Bad request');
    const phone = b.phone !== undefined ? (b.phone ? cleanPhone(b.phone) : '') : me.phone; if (b.phone && !phone) return bad('Mobile number should be 10 digits');
    // phone ownership (audit 2026-12-11): cannot take a registered account's phone; a guest row with that phone merges in
    if (phone && phone !== (me.phone || '')) {
      const holders = (await DB.prepare(`SELECT id, email, pw_hash, google_sub FROM customers WHERE phone=? AND id<>? ORDER BY id`).bind(phone, me.id).all()).results;
      if (holders.some((h) => h.email || h.pw_hash || h.google_sub)) return bad('This mobile number is already registered to another account.');
      for (const h of holders) { // guest rows only: their orders/notifications move to this account
        await DB.prepare(`UPDATE orders SET customer_id=? WHERE customer_id=?`).bind(me.id, h.id).run();
        await DB.prepare(`UPDATE notifications SET customer_id=? WHERE customer_id=?`).bind(me.id, h.id).run();
        await DB.prepare(`DELETE FROM customers WHERE id=?`).bind(h.id).run();
      }
    }
    const budget = b.budget_monthly !== undefined ? Math.max(0, money(b.budget_monthly) || 0) : b.budget !== undefined ? Math.max(0, money(b.budget) || 0) : (me.budget_monthly || 0);
    await DB.prepare(`UPDATE customers SET name=?, phone=?, size_pref=?, birthday=?, budget_monthly=? WHERE id=?`).bind(str(b.name ?? me.name, 80), phone || null, str(b.size_pref ?? me.size_pref, 20), /^\d{4}-\d{2}-\d{2}$/.test(String(b.birthday || '')) ? String(b.birthday) : (me.birthday || null), budget, me.id).run();
    return json({ ok: true, customer: await customerPublic(await DB.prepare(`SELECT * FROM customers WHERE id=?`).bind(me.id).first(), DB) });
  }
  if (path === '/api/customer/address' && method === 'POST') {
    const b = await body(req); if (!b) return bad('Bad request');
    if (str(b.address, 300).length < 8 || !validPin(String(b.pin || ''))) return bad('Write the full address and 6-digit PIN');
    const id = (await DB.prepare(`INSERT INTO customer_addresses (customer_id, label, name, phone, address, city, state, pin, landmark, lat, lng, is_default) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(me.id, str(b.label, 30) || 'Home', str(b.name, 80) || me.name, cleanPhone(b.phone) || me.phone, str(b.address, 300), str(b.city, 60), STATES.includes(b.state) ? b.state : '', String(b.pin), str(b.landmark, 100), Number(b.lat) || null, Number(b.lng) || null, b.is_default ? 1 : 0).run()).meta.last_row_id;
    if (b.is_default) await DB.prepare(`UPDATE customer_addresses SET is_default=0 WHERE customer_id=? AND id<>?`).bind(me.id, id).run();
    return json({ ok: true, id });
  }
  const addrDel = path.match(/^\/api\/customer\/address\/(\d+)$/);
  if (addrDel && method === 'DELETE') { await DB.prepare(`DELETE FROM customer_addresses WHERE id=? AND customer_id=?`).bind(Number(addrDel[1]), me.id).run(); return json({ ok: true }); }
  if (path === '/api/customer/orders' && method === 'GET') {
    const phone = me.phone || '';
    const orders = (await DB.prepare(`SELECT o.id, o.no, o.token, o.customer_id, o.total, o.status, o.pay_status, o.pay_method, o.created_at, o.delivered_at, o.return_status, s.slug, s.name shop_name FROM orders o JOIN shops s ON s.id=o.shop_id WHERE o.customer_id=? OR (o.phone=? AND ?<>'') ORDER BY o.id DESC LIMIT 100`).bind(me.id, phone, phone).all()).results;
    // the order token is a capability link: only orders bound to this account carry it; phone-matched history stays read-only
    for (const o of orders) { if (o.customer_id !== me.id) o.token = null; delete o.customer_id; o.items = (await DB.prepare(`SELECT product_id, variant_id, variant_name, name, qty, price FROM order_items WHERE order_id=?`).bind(o.id).all()).results; }
    return json({ ok: true, orders });
  }
  if (path === '/api/customer/notifications' && method === 'GET') {
    const rows = (await DB.prepare(`SELECT id, shop_id, title, body, kind, ref, read_at, created_at FROM notifications WHERE audience='customer' AND (customer_id=? OR (phone=? AND ?<>'')) ORDER BY id DESC LIMIT 100`).bind(me.id, me.phone || '', me.phone || '').all()).results;
    return json({ ok: true, notifications: rows, unread: rows.filter((r) => !r.read_at).length });
  }
  if (path === '/api/customer/notifications/read' && method === 'POST') { await DB.prepare(`UPDATE notifications SET read_at=? WHERE audience='customer' AND (customer_id=? OR phone=?) AND read_at IS NULL`).bind(now(), me.id, me.phone || '').run(); return json({ ok: true }); }
  if (path === '/api/customer/lists' && method === 'GET') {
    const lists = (await DB.prepare(`SELECT * FROM shopping_lists WHERE customer_id=? ORDER BY id DESC LIMIT 50`).bind(me.id).all()).results;
    return json({ ok: true, lists: lists.map((l) => ({ ...l, items: safeJson(l.items_json, []) })) });
  }
  if (path === '/api/customer/lists' && method === 'POST') {
    const b = await body(req); if (!b) return bad('Bad request');
    const items = Array.isArray(b.items) ? b.items.slice(0, 100).map((x) => str(x, 80)).filter(Boolean) : [];
    const id = (await DB.prepare(`INSERT INTO shopping_lists (shop_id, customer_id, name, items_json, shared_with, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(Number(b.shop_id) || null, me.id, str(b.name, 60) || 'My list', JSON.stringify(items), cleanPhone(b.shared_with) || null, now(), now()).run()).meta.last_row_id;
    return json({ ok: true, id });
  }
  const listDel = path.match(/^\/api\/customer\/lists\/(\d+)$/);
  if (listDel && method === 'DELETE') { await DB.prepare(`DELETE FROM shopping_lists WHERE id=? AND customer_id=?`).bind(Number(listDel[1]), me.id).run(); return json({ ok: true }); }
  if (path === '/api/customer/coins' && method === 'GET') {
    const phone = me.phone || '';
    const bal = phone ? Number(((await DB.prepare(`SELECT COALESCE(SUM(balance),0) s FROM bcoin_accounts WHERE phone=?`).bind(phone).first()) || {}).s) || 0 : 0;
    const hist = phone ? (await DB.prepare(`SELECT l.delta, l.kind, l.ref, l.note, l.at, s.name shop_name FROM bcoin_ledger l JOIN bcoin_accounts a ON a.id=l.account_id LEFT JOIN shops s ON s.id=l.shop_id WHERE a.phone=? ORDER BY l.id DESC LIMIT 100`).bind(phone).all()).results : [];
    return json({ ok: true, balance: bal, history: hist });
  }
  return bad('Not found', 404);
}
// ---- public store APIs (v2): cart, order, one-cart, UTR, reviews, Q&A, wishlist, alerts, spin, chat, polls, groups, self-checkout
async function cartView(DB, shop, settings, items) {
  const cart = await validateCartLines(DB, shop.id, items);
  if (!cart.ok) return cart;
  const combo = await comboPriceFor(DB, shop.id, cart.lines);
  const ev = salesEventDiscount(await activeSalesEvents(DB, shop.id), cart.lines);
  return { ok: true, lines: cart.lines.map((l) => ({ id: l.product_id, variant_id: l.variant_id, name: l.name, qty: l.qty, price: l.price, mrp: l.mrp, amount: r2(l.qty * l.price) })), items_total: cart.items_total, combo, event: ev, weight_kg: cart.weight_kg };
}
async function apiPublicV2(req, env, shop, settings, design, sub, method, url) {
  const DB = env.DB; const sid = shop.id;
  const customer = await customerOf(req, DB);
  if (sub === 'photo' && method === 'POST') { // review photos / photo orders: small images only, rate-limited
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    if (!(await rateOk(DB, 'photo:' + await ipKey(req), 20, 60 * 60e3))) return bad('Too many uploads. Please try later.', 429);
    const b = await body(req, 900000); if (!b || !b.data) return bad('Choose a photo');
    const mt = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(b.data)); if (!mt) return bad('Only JPG, PNG or WEBP photos');
    const img = await saveImage(DB, sid, b64ToBytes(mt[2]));
    return img.error ? bad(img.error) : json({ ok: true, photo_id: img.id });
  }
  if (sub === 'code' && method === 'GET') { // public barcode lookup (self-checkout + scan)
    const p = await findByCode(DB, sid, url.searchParams.get('c') || ''); if (!p) return bad('No item with this barcode', 404);
    const variants = await getVariants(DB, sid, p.id);
    return json({ ok: true, item: { id: p.id, name: p.name, price: p.sell_price, mrp: p.mrp, stock: p.stock, photo: photosOf(p)[0] || null, variants: variants.map(pubVariant), scanned_variant: p._variant ? { id: p._variant.id, name: p._variant.name } : null } });
  }
  if (sub === 'combos' && method === 'GET') {
    const rows = (await DB.prepare(`SELECT * FROM combos WHERE shop_id=? AND active=1 ORDER BY id DESC`).bind(sid).all()).results;
    const combos = [];
    for (const c of rows) { let items = []; try { items = JSON.parse(c.items_json || '[]'); } catch (_) {} const named = []; for (const it of items) { const p = await getProduct(DB, sid, it.product_id); if (p) named.push({ id: p.id, name: p.name, qty: it.qty || 1, price: p.sell_price }); } combos.push({ id: c.id, name: c.name, price: c.price, items: named }); }
    return json({ ok: true, combos });
  }
  if (sub === 'gift-check' && method === 'POST') {
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    if (!(await rateOk(DB, 'gift:' + await ipKey(req), 30, 60 * 60e3))) return bad('Too many tries. Please try later.', 429);
    const b = await body(req); const code = String((b && b.code) || '').trim().toUpperCase(); if (!code) return bad('Write the gift card code');
    const g = await DB.prepare(`SELECT balance, expires_at FROM gift_cards WHERE shop_id=? AND code=?`).bind(sid, code).first();
    if (!g) return bad('Gift card not found', 404);
    if (g.expires_at && g.expires_at < now()) return bad('This gift card has expired');
    return json({ ok: true, balance: r2(g.balance || 0) });
  }
  if (sub === 'coin-gift' && method === 'POST') { // customer gifts own Bcoin to family (same owner balance family)
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    if (String(settings.coin_gift_on) === '0') return bad('Coin gifting is off for this shop');
    if (!customer || !customer.phone) return bad('Please login first', 401);
    const b = await body(req); const toPhone = cleanPhone(b && (b.to_phone || b.phone)); const coins = Math.floor(Number(b && b.coins) || 0);
    if (!toPhone) return bad('Mobile number should be 10 digits'); if (coins <= 0) return bad('Write how many coins to gift');
    if (toPhone === cleanPhone(customer.phone)) return bad('You cannot gift coins to yourself');
    const bal = await bcoinBalance(DB, sid, null, customer.phone); if (bal < coins) return bad(`Only ${bal} Bcoin available`);
    await coinMoveByPhone(DB, sid, customer.phone, customer.name, -coins, 'gift-out', 'gift', 'Gifted to ' + toPhone);
    await coinMoveByPhone(DB, sid, toPhone, '', coins, 'gift', 'gift', 'Gift from ' + (customer.name || customer.phone));
    await notify(DB, sid, 'customer', 'Bcoin gift!', `You received ${coins} Bcoin from ${customer.name || 'a family member'}.`, 'coin', 'gift', null, toPhone);
    return json({ ok: true, balance: await bcoinBalance(DB, sid, null, customer.phone) });
  }
  if (sub === 'pay-start' || sub === 'pay-status') { const pr = await apiPublicPay(req, env, shop, settings, sub, method, url); if (pr) return pr; }
  if (sub === 'rzp-link' && method === 'POST') {
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    if (!(await appOn(DB, sid, 'payment-gateway'))) return bad('Card payment is not on for this shop', 404);
    const b = await body(req);
    const o = b && /^[0-9a-f]{32}$/.test(String(b.token || '')) ? await DB.prepare(`SELECT * FROM orders WHERE token=? AND shop_id=?`).bind(b.token, sid).first() : null;
    if (!o) return bad('Order not found', 404);
    const r = await rzpCreateLink(DB, shop, settings, o, url.origin + '/s/' + shop.slug + '/rzp-callback?token=' + o.token);
    return r.ok ? json({ ok: true, url: r.url }) : bad(r.error);
  }
  if (sub === 'cart' && method === 'POST') { const b = await body(req); const v = await cartView(DB, shop, settings, b && b.items); return v.ok ? json(v) : bad(v.error); }
  if (sub === 'order' && method === 'POST') {
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    if (!(await rateOk(DB, 'order:' + await ipKey(req), 20, 60 * 60e3))) return bad('Too many orders from here. Please try after some time.', 429);
    const b = await body(req); if (!b) return bad('Bad request');
    const r = await placeOrderV2(env, shop, settings, b, { customer });
    if (!r.ok) return bad(r.error, r.status || 400);
    let rzp_url = '';
    if (b.method === 'razorpay') { const o = await DB.prepare(`SELECT * FROM orders WHERE id=?`).bind(r.id).first(); const link = await rzpCreateLink(DB, shop, settings, o, url.origin + '/s/' + shop.slug + '/rzp-callback?token=' + r.token); if (link.ok) rzp_url = link.url; }
    return json({ ok: true, ...r, rzp_url, url: `/o/${r.token}`, order_url: `/o/${r.token}` });
  }
  if (sub === 'order-multi' && method === 'POST') { // One Cart All Business (Step 59)
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    const b = await body(req); if (!b || !Array.isArray(b.groups)) return bad('Bad request');
    const ownerId = await ownerOfShop(DB, sid);
    const os = await ownerSettings(DB, ownerId);
    if (String(os.onecart_on) === '0') return bad('One-cart checkout is off. Order from each shop separately.');
    const siblings = await ownerShops(DB, ownerId);
    const gToken = randHex(16);
    const gId = (await DB.prepare(`INSERT INTO order_groups (owner_id, token, customer_id, phone, total, status, created_at) VALUES (?, ?, ?, ?, 0, 'placed', ?)`).bind(ownerId, gToken, customer ? customer.id : null, cleanPhone(b.phone || '') || null, now()).run()).meta.last_row_id;
    const placed = []; let total = 0; let firstErr = null;
    for (const g of b.groups) {
      const target = siblings.find((s) => s.slug === g.slug || s.id === Number(g.shop_id)); if (!target) { firstErr = 'A shop in your cart was not found'; continue; }
      const ts = await shopSettings(DB, target);
      const r = await placeOrderV2(env, target, ts, { ...b, items: g.items }, { customer, group_id: gId });
      if (r.ok) { placed.push({ shop: target.name, slug: target.slug, ...r }); total = r2(total + r.total); }
      else if (!firstErr) firstErr = `${target.name}: ${r.error}`;
    }
    if (!placed.length) { await DB.prepare(`DELETE FROM order_groups WHERE id=?`).bind(gId).run(); return bad(firstErr || 'Order failed'); }
    await DB.prepare(`UPDATE order_groups SET total=? WHERE id=?`).bind(total, gId).run();
    const upis = [...new Set(placed.map((p) => p.slug))];
    const sameUpi = upis.length > 0 && (await Promise.all(siblings.filter((s) => placed.some((p) => p.slug === s.slug)).map(async (s) => (await shopSettings(DB, s)).upi_id))).every((u, i, a) => u && u === a[0]);
    return json({ ok: true, group_token: gToken, group_url: `/s/${shop.slug}/group/${gToken}`, total, orders: placed, combined_upi: !!sameUpi, partial_error: firstErr });
  }
  if (sub === 'utr' && method === 'POST') {
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    const b = await body(req); if (!b) return bad('Bad request');
    const ip = await ipKey(req);
    if (b.group_token) {
      const g = await DB.prepare(`SELECT * FROM order_groups WHERE token=?`).bind(String(b.group_token)).first(); if (!g) return bad('Order group not found', 404);
      const r = await submitUtr(DB, shop, settings, { kind: 'group', ref_token: g.token, utr: b.utr, amount: g.total, phone: g.phone, payer_name: b.payer_name, ip });
      return r.ok ? json(r) : bad(r.error, r.status || 400);
    }
    const o = await DB.prepare(`SELECT * FROM orders WHERE token=? AND shop_id=?`).bind(String(b.token || ''), sid).first(); if (!o) return bad('Order not found', 404);
    const r = await submitUtr(DB, shop, settings, { kind: 'order', ref_id: o.id, utr: b.utr, amount: o.total, phone: o.phone, payer_name: o.name, ip });
    return r.ok ? json(r) : bad(r.error, r.status || 400);
  }
  if (sub === 'baki-utr' && method === 'POST') { // Baki Payment Link / family baki pay (Steps 46/55)
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    const b = await body(req); const phone = b ? cleanPhone(b.phone) : ''; if (!phone) return bad('Write the mobile number');
    const party = await DB.prepare(`SELECT * FROM parties WHERE shop_id=? AND type='customer' AND phone=?`).bind(sid, phone).first();
    if (!party) return bad('No baki account for this number');
    const bal = (await DB.prepare(`SELECT ROUND(COALESCE(SUM(amount), 0), 2) b FROM ledger WHERE shop_id=? AND party_id=?`).bind(sid, party.id).first()).b;
    if (!(bal > 0)) return bad('No baki due for this number');
    const r = await submitUtr(DB, shop, settings, { kind: 'baki', ref_id: party.id, utr: b.utr, amount: money(b.amount) || bal, phone, payer_name: str(b.payer_name, 80) || party.name, ip: await ipKey(req) });
    return r.ok ? json({ ...r, balance: bal }) : bad(r.error, r.status || 400);
  }
  if (sub === 'baki-balance' && method === 'POST') {
    const b = await body(req); const phone = b ? cleanPhone(b.phone) : ''; if (!phone) return bad('Write the mobile number');
    const party = await DB.prepare(`SELECT id, name FROM parties WHERE shop_id=? AND type='customer' AND phone=?`).bind(sid, phone).first();
    if (!party) return json({ ok: true, balance: 0, found: false });
    const bal = (await DB.prepare(`SELECT ROUND(COALESCE(SUM(amount), 0), 2) b FROM ledger WHERE shop_id=? AND party_id=?`).bind(sid, party.id).first()).b;
    return json({ ok: true, balance: Math.max(0, bal), found: true, name: party.name || '' });
  }
  if (sub === 'self-checkout' && method === 'POST') { // Self Checkout (Step 21): customer bills themselves, pays UPI, owner approves
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    if (String(settings.self_checkout_on) === '0') return bad('Self checkout is off');
    const b = await body(req); if (!b) return bad('Bad request');
    const r = await createBill(DB, sid, { items: (b.items || []).map((x) => ({ product_id: x.id, variant_id: x.variant_id, qty: x.qty })), customer_name: b.name, phone: b.phone, pay_mode: 'upi', hold: true, hold_note: 'Self checkout', channel: 'self' });
    if (!r.ok) return bad(r.error);
    return json({ ok: true, bill_id: r.id, no: r.no, token: r.token, total: r.total, bill_url: `/b/${r.token}` });
  }
  if (sub === 'bill-utr' && method === 'POST') {
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    const b = await body(req); const bl = b ? await DB.prepare(`SELECT * FROM bills WHERE token=? AND shop_id=?`).bind(String(b.token || ''), sid).first() : null;
    if (!bl) return bad('Bill not found', 404);
    const r = await submitUtr(DB, shop, settings, { kind: 'bill', ref_id: bl.id, utr: b.utr, amount: bl.total, phone: bl.phone, payer_name: bl.customer_name, ip: await ipKey(req) });
    return r.ok ? json(r) : bad(r.error, r.status || 400);
  }
  if (sub === 'review' && method === 'POST') {
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    if (!(await appOn(DB, sid, 'review-app')) || String(settings.reviews_on) === '0') return bad('Reviews are off for this store');
    const b = await body(req); const p = b ? await getProduct(DB, sid, b.product_id) : null; if (!p) return bad('Product not found', 404);
    const stars = Math.min(5, Math.max(1, Math.round(Number(b.stars) || 0))); if (!stars) return bad('Pick a star rating');
    const phone = cleanPhone(b.phone || (customer && customer.phone) || '');
    let verified = 0;
    if (phone) { const bought = await DB.prepare(`SELECT o.id FROM orders o JOIN order_items i ON i.order_id=o.id WHERE o.shop_id=? AND o.phone=? AND o.status='delivered' AND i.product_id=? LIMIT 1`).bind(sid, phone, p.id).first(); verified = bought ? 1 : 0; }
    const id = (await DB.prepare(`INSERT INTO reviews (shop_id, product_id, customer_id, name, phone, stars, text, photo_id, verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(sid, p.id, customer ? customer.id : null, str(b.name, 60) || (customer && customer.name) || 'Customer', phone || null, stars, str(b.text, 600), Number(b.photo_id) || null, verified, now()).run()).meta.last_row_id;
    await notify(DB, sid, 'owner', 'New review', `${stars}★ on ${p.name}: ${str(b.text, 80)}`, 'review', 'product:' + p.id);
    return json({ ok: true, id, verified: !!verified });
  }
  if (sub === 'review-helpful' && method === 'POST') { const b = await body(req); const r = b ? await DB.prepare(`UPDATE reviews SET helpful=helpful+1 WHERE id=? AND shop_id=?`).bind(Number(b.id), sid).run() : null; return r && r.meta.changes ? json({ ok: true }) : bad('Review not found', 404); }
  if (sub === 'qna' && method === 'POST') {
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    if (String(settings.qna_on) === '0') return bad('Questions are off for this store');
    const b = await body(req); const p = b ? await getProduct(DB, sid, b.product_id) : null; if (!p) return bad('Product not found', 404);
    if (str(b.question, 300).length < 4) return bad('Write your question');
    const id = (await DB.prepare(`INSERT INTO product_qna (shop_id, product_id, name, question, asked_at) VALUES (?, ?, ?, ?, ?)`).bind(sid, p.id, str(b.name, 60) || (customer && customer.name) || 'Customer', str(b.question, 300), now()).run()).meta.last_row_id;
    await notify(DB, sid, 'owner', 'New product question', `${p.name}: ${str(b.question, 100)}`, 'qna', 'product:' + p.id);
    return json({ ok: true, id });
  }
  if (sub === 'wishlist' && method === 'POST') {
    if (!customer) return bad('Please login first', 401);
    const b = await body(req); const p = b ? await getProduct(DB, sid, b.product_id) : null; if (!p) return bad('Product not found', 404);
    const ex = await DB.prepare(`SELECT id FROM wishlists WHERE customer_id=? AND product_id=? AND shop_id=?`).bind(customer.id, p.id, sid).first();
    if (ex) { await DB.prepare(`DELETE FROM wishlists WHERE id=?`).bind(ex.id).run(); return json({ ok: true, wished: false }); }
    await DB.prepare(`INSERT INTO wishlists (customer_id, shop_id, product_id, last_price, created_at) VALUES (?, ?, ?, ?, ?)`).bind(customer.id, sid, p.id, p.sell_price, now()).run();
    return json({ ok: true, wished: true });
  }
  if (sub === 'alert' && method === 'POST') { // price alert / back-in-stock / category alert
    const b = await body(req); if (!b) return bad('Bad request');
    const phone = cleanPhone(b.phone || (customer && customer.phone) || ''); if (!phone && !customer) return bad('Login or write your mobile number');
    if (b.kind === 'stock') { const p = await getProduct(DB, sid, b.product_id); if (!p) return bad('Product not found', 404); await DB.prepare(`INSERT INTO stock_alerts (shop_id, product_id, customer_id, phone, created_at) VALUES (?, ?, ?, ?, ?)`).bind(sid, p.id, customer ? customer.id : null, phone || null, now()).run(); return json({ ok: true, note: 'We will inform you when it is back in stock' }); }
    if (b.kind === 'category') { await DB.prepare(`INSERT INTO category_alerts (shop_id, category, customer_id, phone, created_at) VALUES (?, ?, ?, ?, ?)`).bind(sid, str(b.category, 40), customer ? customer.id : null, phone || null, now()).run(); return json({ ok: true, note: 'New product alerts on for this category' }); }
    const p = await getProduct(DB, sid, b.product_id); if (!p) return bad('Product not found', 404);
    await DB.prepare(`INSERT INTO price_alerts (shop_id, product_id, customer_id, phone, last_price, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)`).bind(sid, p.id, customer ? customer.id : null, phone || null, p.sell_price, now()).run();
    return json({ ok: true, note: 'We will inform you if the price drops' });
  }
  if (sub === 'spin' && method === 'POST') {
    if (String(settings.spin_on) !== '1') return bad('Spin & Win is off');
    const b = await body(req); const phone = cleanPhone((b && b.phone) || (customer && customer.phone) || ''); if (!phone) return bad('Write your mobile number');
    const today = dayStart(now());
    const done = await DB.prepare(`SELECT id FROM spin_log WHERE shop_id=? AND phone=? AND at>=?`).bind(sid, phone, today).first();
    if (done) return bad('You already spun today. Come back tomorrow!');
    let prizes = []; try { prizes = JSON.parse(settings.spin_prizes || '[]'); } catch (_) {}
    if (!prizes.length) prizes = [{ label: '5 Bcoin', coins: 5, weight: 40 }, { label: '10 Bcoin', coins: 10, weight: 30 }, { label: '20 Bcoin', coins: 20, weight: 15 }, { label: '50 Bcoin', coins: 50, weight: 5 }, { label: 'Try again', coins: 0, weight: 10 }];
    const prize = spinPick(prizes);
    await DB.prepare(`INSERT INTO spin_log (shop_id, phone, prize, coins, at) VALUES (?, ?, ?, ?, ?)`).bind(sid, phone, prize.label, prize.coins || 0, now()).run();
    if (prize.coins) await coinMoveByPhone(DB, sid, phone, customer ? customer.name : '', prize.coins, 'spin', 'spin', 'Spin & Win: ' + prize.label);
    return json({ ok: true, prize: prize.label, coins: prize.coins || 0, balance: await bcoinBalance(DB, sid, null, phone) });
  }
  if (sub === 'scratch' && method === 'GET') { // scratch card state: ?token=<order token> | ?bill=<bill token> | logged-in customer's cards
    if (!(await rateOk(DB, 'scratch:' + await ipKey(req), 120, 3600e3))) return bad('Too many tries. Please try later.', 429);
    const cfg = scratchCfg(settings);
    const tok = String(url.searchParams.get('token') || ''); const billTok = String(url.searchParams.get('bill') || '');
    if (tok) {
      const o = await DB.prepare(`SELECT * FROM orders WHERE token=? AND shop_id=?`).bind(tok, sid).first(); if (!o) return bad('Order not found', 404);
      const card = await scratchEnsureForOrder(DB, shop, settings, o);
      return json({ ok: true, on: cfg.on, card: card ? scratchPublic(card, settings) : null });
    }
    if (billTok) {
      const bl = await DB.prepare(`SELECT * FROM bills WHERE token=? AND shop_id=? AND status<>'pending' AND deleted_at IS NULL`).bind(billTok, sid).first(); if (!bl) return bad('Bill not found', 404);
      const card = await scratchEnsureForBill(DB, shop, settings, bl);
      return json({ ok: true, on: cfg.on, card: card ? scratchPublic(card, settings) : null });
    }
    if (customer && customer.phone) {
      if (cfg.mode === 'daily') await scratchEnsureDaily(DB, shop, settings, customer.phone, customer.id); // daily mode: one card per phone per day, issued on this hit
      const rows = (await DB.prepare(`SELECT * FROM scratch_cards WHERE shop_id=? AND phone=? ORDER BY id DESC LIMIT 20`).bind(sid, cleanPhone(customer.phone)).all()).results;
      const cards = []; for (const r of rows) cards.push(scratchPublic(await scratchTouch(DB, r), settings));
      return json({ ok: true, on: cfg.on, mode: cfg.mode, cards });
    }
    return bad('Please login first', 401);
  }
  if (sub === 'scratch-reveal' && method === 'POST') { // router subs allow [a-z0-9-] only, so the reveal endpoint is hyphenated
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    if (!(await rateOk(DB, 'scratch:' + await ipKey(req), 30, 3600e3))) return bad('Too many tries. Please try later.', 429);
    const b = await body(req); if (!b) return bad('Bad request');
    let cardId = Number(b.id) || 0; let phone = cleanPhone(b.phone || (customer && customer.phone) || '');
    if (b.token) {
      const o = await DB.prepare(`SELECT * FROM orders WHERE token=? AND shop_id=?`).bind(String(b.token), sid).first(); if (!o) return bad('Order not found', 404);
      const card = await scratchEnsureForOrder(DB, shop, settings, o); if (!card) return bad('No scratch card for this order');
      cardId = card.id; phone = cleanPhone(o.phone || '');
    } else if (b.bill) {
      const bl = await DB.prepare(`SELECT * FROM bills WHERE token=? AND shop_id=? AND status<>'pending' AND deleted_at IS NULL`).bind(String(b.bill), sid).first(); if (!bl) return bad('Bill not found', 404);
      const card = await scratchEnsureForBill(DB, shop, settings, bl); if (!card) return bad('No scratch card for this bill');
      cardId = card.id; phone = cleanPhone(bl.phone || bl.coins_phone || '');
    }
    if (!cardId) return bad('Scratch card not found', 404);
    if (!phone) return bad('Write your mobile number');
    const r = await scratchReveal(DB, shop, settings, cardId, phone);
    return r.ok ? json({ ok: true, card: r.card, balance: r.balance }) : bad(r.error, r.status || 400, r.card ? { card: r.card } : {});
  }
  if (sub === 'reorder' && method === 'GET') { // Zepio Grocery: one-tap reorder — items of a past order, only for its owner (login or order token)
    if (!(await rateOk(DB, 'reorder:' + await ipKey(req), 60, 3600e3))) return bad('Too many tries. Please try later.', 429);
    const oid = Number(url.searchParams.get('order')) || 0; const tok = String(url.searchParams.get('token') || '');
    let o = null;
    if (tok) o = await DB.prepare(`SELECT * FROM orders WHERE token=? AND shop_id=?`).bind(tok, sid).first();
    else if (oid && customer) o = await DB.prepare(`SELECT * FROM orders WHERE id=? AND shop_id=? AND (customer_id=? OR phone=?)`).bind(oid, sid, customer.id, cleanPhone(customer.phone || '')).first();
    if (!o) return bad('Order not found', 404);
    const rows = (await DB.prepare(`SELECT oi.product_id, oi.variant_id, oi.qty, oi.name, oi.price, p.active, p.deleted FROM order_items oi LEFT JOIN products p ON p.id=oi.product_id WHERE oi.order_id=? AND oi.shop_id=?`).bind(o.id, sid).all()).results;
    const items = rows.filter((x) => x.product_id && x.active !== 0 && !x.deleted).map((x) => ({ product_id: x.product_id, variant_id: x.variant_id || null, qty: x.qty || 1, name: x.name, price: x.price }));
    return json({ ok: true, order_id: o.id, items, skipped: rows.length - items.length });
  }
  if (sub === 'chat' && method === 'POST') {
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    if (!(await appOn(DB, sid, 'live-chat')) && String(settings.chat_on) === '0') return bad('Chat is off for this store');
    const b = await body(req); if (!b || str(b.text, 500).length < 1) return bad('Write a message');
    const phone = cleanPhone(b.phone || (customer && customer.phone) || '');
    let chat = b.chat_id ? await DB.prepare(`SELECT * FROM chats WHERE id=? AND shop_id=?`).bind(Number(b.chat_id), sid).first() : null;
    if (!chat) { const id = (await DB.prepare(`INSERT INTO chats (shop_id, customer_id, phone, name, product_id, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`).bind(sid, customer ? customer.id : null, phone || null, str(b.name, 60) || (customer && customer.name) || 'Visitor', Number(b.product_id) || null, now(), now()).run()).meta.last_row_id; chat = { id }; }
    await DB.prepare(`INSERT INTO chat_messages (chat_id, shop_id, sender, text, at) VALUES (?, ?, 'customer', ?, ?)`).bind(chat.id, sid, str(b.text, 500), now()).run();
    await DB.prepare(`UPDATE chats SET updated_at=? WHERE id=?`).bind(now(), chat.id).run();
    // Store Chatbot: instant template answers for price/stock/delivery/return questions
    let bot = '';
    if (String(settings.chatbot_on) === '1') {
      const q = String(b.text).toLowerCase(); const p = b.product_id ? await getProduct(DB, sid, b.product_id) : null;
      if (p && /(price|dam|rate|cost)/.test(q)) bot = aiReplyTemplate('price', { price: p.sell_price });
      else if (p && /(stock|available|ache|have)/.test(q)) bot = aiReplyTemplate('stock', { in_stock: p.stock > 0 });
      else if (/(deliver|shipping|time|days)/.test(q)) bot = aiReplyTemplate('delivery', { days: settings.delivery_eta_days });
      else if (/(return|refund|exchange)/.test(q)) bot = aiReplyTemplate('return', { return_on: String(settings.return_on) !== '0', days: settings.return_days });
      if (bot) await DB.prepare(`INSERT INTO chat_messages (chat_id, shop_id, sender, text, at) VALUES (?, ?, 'bot', ?, ?)`).bind(chat.id, sid, bot, now()).run();
    }
    await notify(DB, sid, 'owner', 'New chat message', str(b.text, 100), 'chat', 'chat:' + chat.id);
    return json({ ok: true, chat_id: chat.id, bot });
  }
  if (sub === 'chat' && method === 'GET') {
    const chatId = Number(url.searchParams.get('chat_id')); if (!chatId) return bad('Bad request');
    const msgs = (await DB.prepare(`SELECT sender, text, at FROM chat_messages WHERE chat_id=? AND shop_id=? ORDER BY id LIMIT 100`).bind(chatId, sid).all()).results;
    return json({ ok: true, messages: msgs });
  }
  if (sub === 'poll-vote' && method === 'POST') {
    const b = await body(req); const poll = b ? await DB.prepare(`SELECT * FROM polls WHERE id=? AND shop_id=? AND active=1`).bind(Number(b.poll_id), sid).first() : null; if (!poll) return bad('Poll not found', 404);
    const voter = customer ? 'c' + customer.id : 'ip:' + (await ipKey(req));
    const ex = await DB.prepare(`SELECT id FROM poll_votes WHERE poll_id=? AND voter=?`).bind(poll.id, voter).first(); if (ex) return bad('You already voted');
    let opts = []; try { opts = JSON.parse(poll.options_json || '[]'); } catch (_) {}
    const choice = Math.round(Number(b.choice)); if (!(choice >= 0 && choice < opts.length)) return bad('Pick an option');
    await DB.prepare(`INSERT INTO poll_votes (poll_id, shop_id, voter, choice, at) VALUES (?, ?, ?, ?, ?)`).bind(poll.id, sid, voter, choice, now()).run();
    const counts = opts.map((_, i) => 0); const rows = (await DB.prepare(`SELECT choice, COUNT(*) c FROM poll_votes WHERE poll_id=? GROUP BY choice`).bind(poll.id).all()).results; for (const r of rows) counts[r.choice] = r.c;
    return json({ ok: true, counts });
  }
  if (sub === 'complaint' && method === 'POST') {
    const b = await body(req); if (!b || str(b.text, 600).length < 4) return bad('Write your complaint');
    const id = (await DB.prepare(`INSERT INTO complaints (shop_id, customer_id, phone, name, text, status, created_at) VALUES (?, ?, ?, ?, ?, 'open', ?)`).bind(sid, customer ? customer.id : null, cleanPhone(b.phone || (customer && customer.phone) || '') || null, str(b.name, 60) || (customer && customer.name) || 'Customer', str(b.text, 600), now()).run()).meta.last_row_id;
    await notify(DB, sid, 'owner', 'New complaint', str(b.text, 100), 'complaint', 'complaint:' + id);
    return json({ ok: true, id });
  }
  if (sub === 'request-product' && method === 'POST') {
    const b = await body(req); if (!b || str(b.name, 100).length < 2) return bad('Write the product name');
    const id = (await DB.prepare(`INSERT INTO product_requests (shop_id, customer_id, phone, name, note, status, created_at) VALUES (?, ?, ?, ?, ?, 'open', ?)`).bind(sid, customer ? customer.id : null, cleanPhone(b.phone || (customer && customer.phone) || '') || null, str(b.name, 100), str(b.note, 200), now()).run()).meta.last_row_id;
    await notify(DB, sid, 'owner', 'Product requested', `${str(b.name, 60)} — a customer asked for this product.`, 'request', 'request:' + id);
    return json({ ok: true, id });
  }
  if (sub === 'group-create' && method === 'POST') {
    if (String(settings.group_order_on) !== '1') return bad('Group orders are off');
    const b = await body(req); const phone = cleanPhone((b && b.phone) || (customer && customer.phone) || ''); if (!phone) return bad('Write your mobile number');
    const token = randHex(8).toUpperCase();
    const id = (await DB.prepare(`INSERT INTO group_orders (shop_id, token, creator_phone, creator_name, status, created_at) VALUES (?, ?, ?, ?, 'open', ?)`).bind(sid, token, phone, str(b.name, 60) || (customer && customer.name) || '', now()).run()).meta.last_row_id;
    return json({ ok: true, id, token, url: `/s/${shop.slug}/group/${token}` });
  }
  if (sub === 'negotiate' && method === 'POST') {
    if (String(settings.price_negotiate_on) !== '1') return bad('Price negotiation is off');
    const b = await body(req); const o = b ? await DB.prepare(`SELECT * FROM orders WHERE token=? AND shop_id=?`).bind(String(b.token || ''), sid).first() : null; if (!o) return bad('Order not found', 404);
    const offer = money(b.offer_price); if (!(offer > 0) || offer >= o.total) return bad('Offer a lower price than the order total');
    await DB.prepare(`UPDATE orders SET negotiated_price=?, negotiation_status='offered', updated_at=? WHERE id=?`).bind(offer, now(), o.id).run();
    await notify(DB, sid, 'owner', 'Price offer on order ' + o.no, `${o.name} offered ${rs(offer)} (total ${rs(o.total)}).`, 'order', 'order:' + o.id);
    return json({ ok: true });
  }
  if (sub === 'return-request' && method === 'POST') {
    const b = await body(req); const o = b ? await DB.prepare(`SELECT * FROM orders WHERE token=? AND shop_id=?`).bind(String(b.token || ''), sid).first() : null; if (!o) return bad('Order not found', 404);
    if (o.status !== 'delivered') return bad('Only delivered orders can be returned');
    const win = returnWindowOk(o.delivered_at, settings, now()); if (!win.ok) return bad(win.note);
    await DB.prepare(`UPDATE orders SET return_status='requested', return_reason=?, updated_at=? WHERE id=?`).bind(str(b.reason, 200), now(), o.id).run();
    await notify(DB, sid, 'owner', 'Return requested', `Order ${o.no}: ${str(b.reason, 100)}`, 'return', 'order:' + o.id);
    return json({ ok: true });
  }
  if (sub === 'save-cart' && method === 'POST') {
    const b = await body(req); if (!b || !Array.isArray(b.items)) return bad('Bad request');
    const phone = cleanPhone(b.phone || (customer && customer.phone) || '');
    const ex = customer ? await DB.prepare(`SELECT id FROM saved_carts WHERE shop_id=? AND customer_id=?`).bind(sid, customer.id).first() : (phone ? await DB.prepare(`SELECT id FROM saved_carts WHERE shop_id=? AND phone=?`).bind(sid, phone).first() : null);
    if (ex) await DB.prepare(`UPDATE saved_carts SET items_json=?, updated_at=?, notified_at=NULL WHERE id=?`).bind(JSON.stringify(b.items).slice(0, 4000), now(), ex.id).run();
    else await DB.prepare(`INSERT INTO saved_carts (customer_id, phone, shop_id, items_json, updated_at) VALUES (?, ?, ?, ?, ?)`).bind(customer ? customer.id : null, phone || null, sid, JSON.stringify(b.items).slice(0, 4000), now()).run();
    return json({ ok: true });
  }
  if (sub === 'ping' && method === 'POST') { // live visitor count (Crowd Meter / Live Customer Count)
    const b = await body(req); const sess = str(b && b.session, 40); if (!sess) return json({ ok: true, live: 0 });
    let map = {}; try { map = JSON.parse((await DB.prepare(`SELECT v FROM shop_settings WHERE shop_id=? AND k='live_sessions'`).bind(sid).first() || {}).v || '{}'); } catch (_) {}
    const t = now(); map[sess] = t; for (const k of Object.keys(map)) if (t - map[k] > 5 * 60e3) delete map[k];
    await DB.prepare(`INSERT INTO shop_settings (shop_id, k, v) VALUES (?, 'live_sessions', ?) ON CONFLICT(shop_id, k) DO UPDATE SET v=excluded.v`).bind(sid, JSON.stringify(map)).run();
    return json({ ok: true, live: Object.keys(map).length });
  }
  if (sub === 'boy-login' && method === 'POST') { const b = await body(req); const r = await boyLogin(DB, sid, b || {}); return r.ok ? json(r) : bad(r.error, r.status || 401); }
  if (sub === 'boy-orders' && method === 'GET') {
    const boy = await boyOf(DB, sid, url.searchParams.get('token')); if (!boy) return bad('Login first', 401);
    const orders = (await DB.prepare(`SELECT id, no, name, phone, address, pin, total, pay_method, pay_status, status, delivery_otp, landmark, address_lat, address_lng FROM orders WHERE shop_id=? AND boy_id=? AND status IN ('confirmed', 'shipped') ORDER BY urgent DESC, id`).bind(sid, boy.id).all()).results;
    return json({ ok: true, boy: { id: boy.id, name: boy.name }, orders });
  }
  if (sub === 'boy-deliver' && method === 'POST') {
    const b = await body(req); const boy = await boyOf(DB, sid, b && b.token); if (!boy) return bad('Login first', 401);
    const o = await DB.prepare(`SELECT * FROM orders WHERE id=? AND shop_id=? AND boy_id=?`).bind(Number(b.order_id), sid, boy.id).first(); if (!o) return bad('Order not found', 404);
    const r = await orderAction(DB, sid, o.id, { action: 'deliver-otp', otp: b.otp, photo_id: b.photo_id }); if (!r.ok) return bad(r.error);
    if (o.pay_method === 'cod' && Number(b.cash_collected) > 0) await DB.prepare(`UPDATE delivery_boys SET cash_collected=COALESCE(cash_collected, 0)+? WHERE id=?`).bind(money(b.cash_collected), boy.id).run();
    await DB.prepare(`UPDATE delivery_boys SET deliveries=COALESCE(deliveries, 0)+1 WHERE id=?`).bind(boy.id).run();
    return json({ ok: true });
  }
  if (sub === 'boy-location' && method === 'POST') {
    const b = await body(req); const boy = await boyOf(DB, sid, b && b.token); if (!boy) return bad('Login first', 401);
    await DB.prepare(`UPDATE delivery_boys SET lat=?, lng=?, loc_at=? WHERE id=?`).bind(Number(b.lat) || null, Number(b.lng) || null, now(), boy.id).run();
    return json({ ok: true });
  }
  if (sub === 'rate-boy' && method === 'POST') {
    const b = await body(req); const o = b ? await DB.prepare(`SELECT * FROM orders WHERE token=? AND shop_id=? AND status='delivered'`).bind(String(b.token || ''), sid).first() : null; if (!o) return bad('Order not found', 404);
    const stars = Math.min(5, Math.max(1, Math.round(Number(b.stars || b.rating) || 0))); if (!stars || !o.boy_id) return bad('Cannot rate now');
    if (o.boy_rating) return bad('You already rated this delivery');
    await DB.prepare(`UPDATE delivery_boys SET rating_sum=COALESCE(rating_sum, 0)+?, rating_count=COALESCE(rating_count, 0)+1 WHERE id=?`).bind(stars, o.boy_id).run();
    await DB.prepare(`UPDATE orders SET boy_rating=? WHERE id=?`).bind(stars, o.id).run();
    return json({ ok: true });
  }
  if (sub === 'queue-token' && method === 'POST') { // Smart Queue (Step 23)
    const b = await body(req); const phone = cleanPhone((b && b.phone) || (customer && customer.phone) || '');
    const day = dayOf(now());
    const last = await DB.prepare(`SELECT MAX(token_no) m FROM queue_tokens WHERE shop_id=? AND day=?`).bind(sid, day).first();
    const no = (last && last.m ? last.m : 0) + 1;
    const id = (await DB.prepare(`INSERT INTO queue_tokens (shop_id, token_no, phone, name, status, day, created_at) VALUES (?, ?, ?, ?, 'waiting', ?, ?)`).bind(sid, no, phone || null, str(b && b.name, 60), day, now()).run()).meta.last_row_id;
    const ahead = await DB.prepare(`SELECT COUNT(*) c FROM queue_tokens WHERE shop_id=? AND day=? AND status='waiting' AND token_no<?`).bind(sid, day, no).first();
    return json({ ok: true, id, token_no: no, ahead: ahead.c });
  }
  if (sub === 'track-data' && method === 'GET') {
    const o = await DB.prepare(`SELECT o.*, b.name boy_name, b.phone boy_phone, b.lat boy_lat, b.lng boy_lng, b.loc_at FROM orders o LEFT JOIN delivery_boys b ON b.id=o.boy_id WHERE o.token=? AND o.shop_id=?`).bind(String(url.searchParams.get('token') || ''), sid).first();
    if (!o) return bad('Order not found', 404);
    return json({ ok: true, status: o.status, pay_status: o.pay_status, boy: o.boy_name ? { name: o.boy_name, phone: o.boy_phone, lat: o.boy_lat, lng: o.boy_lng, loc_at: o.loc_at } : null, delivery_otp: o.delivery_otp || null, pickup_token: o.pickup_token || null });
  }
  return null; // not a v2 public route — fall through to the v1 handlers
}
// ---- owner app APIs (v2): businesses, payments, App Store, reports, tools. Returns null to fall through to v1 apiApp.
async function apiAppV2(req, env, ses, path, method, url) {
  const DB = env.DB; const sid = ses.shop.id; const b = method === 'GET' ? null : await body(req);
  const settings = await shopSettings(DB, ses.shop);
  const P = (re) => { const m = path.match(re); return m ? m.slice(1) : null; };
  let m;
  // ---- app PIN lock (Phase 2)
  if (path === '/api/app/pin-verify' && method === 'POST') {
    const stored = String(settings.app_pin_hash || '');
    if (!stored) return json({ ok: true, pin_set: false });
    const [salt, hash] = stored.split(':');
    if (!(await rateOk(DB, 'pin:' + ses.user.id, 10, 15 * 60e3))) return bad('Too many tries. Wait 15 minutes.', 429);
    if (!safeEq(await hashPw(String((b && b.pin) || ''), salt), hash)) return bad('Wrong PIN', 401);
    return json({ ok: true, pin_set: true });
  }
  // ---- scratch cards: owner stats + recent cards (settings save through the normal settings route)
  if (path === '/api/app/scratch' && method === 'GET') {
    const stats = await DB.prepare(`SELECT COUNT(*) issued,
      COALESCE(SUM(CASE WHEN status IN ('scratched', 'used') THEN 1 ELSE 0 END), 0) scratched,
      COALESCE(SUM(CASE WHEN status IN ('scratched', 'used') AND prize_type<>'none' THEN 1 ELSE 0 END), 0) won,
      COALESCE(SUM(CASE WHEN status='used' THEN 1 ELSE 0 END), 0) used,
      COALESCE(SUM(CASE WHEN prize_type='coins' AND status IN ('scratched', 'used') THEN prize_coins ELSE 0 END), 0) coins_given
      FROM scratch_cards WHERE shop_id=?`).bind(sid).first();
    const recent = (await DB.prepare(`SELECT id, phone, status, prize_type, prize_coins, prize_label, code, discount_kind, discount_value, order_id, bill_id, issued_at, scratched_at, expires_at FROM scratch_cards WHERE shop_id=? ORDER BY id DESC LIMIT 50`).bind(sid).all()).results;
    return json({ ok: true, stats, recent });
  }
  // ---- web push: owner device subscribe + broadcast to this shop's customer subscribers
  if (path === '/api/app/push-key' && method === 'GET') {
    const keys = await pushVapidKeys(DB); if (!keys) return bad('Notifications are not ready yet', 503);
    return json({ ok: true, public_key: keys.publicKey });
  }
  if (path === '/api/app/push' && method === 'GET') {
    const c = await DB.prepare(`SELECT COUNT(*) n FROM push_subscriptions WHERE shop_id=? AND audience='customer'`).bind(sid).first();
    const today = await pushBroadcastCount(DB, sid);
    return json({ ok: true, subscribers: c ? Number(c.n) || 0 : 0, broadcasts_today: today, broadcasts_left: Math.max(0, 3 - today) });
  }
  if (path === '/api/app/push' && method === 'POST') {
    if (!b || !b.endpoint) return bad('Bad request');
    const kin = (b.keys && typeof b.keys === 'object') ? b.keys : b;
    const okSub = await pushUpsertSub(DB, { shopId: sid, customerId: null, userId: ses.user.id, audience: 'owner', endpoint: str(b.endpoint, 1000), p256dh: str(kin.p256dh, 200), auth: str(kin.auth, 100), ua: str(req.headers.get('user-agent') || '', 200) });
    if (!okSub) return bad('This device could not be registered for notifications');
    return json({ ok: true });
  }
  if (path === '/api/app/push' && method === 'DELETE') {
    if (!b || !b.endpoint) return bad('Bad request');
    await DB.prepare(`DELETE FROM push_subscriptions WHERE endpoint=? AND audience='owner' AND user_id=?`).bind(str(b.endpoint, 1000), ses.user.id).run();
    return json({ ok: true });
  }
  if (path === '/api/app/push/broadcast' && method === 'POST') {
    if (b && ((b.title && String(b.title).length > 80) || (b.body && String(b.body).length > 200))) return bad('Title (80 letters) or message (200 letters) is too long');
    const title = str(b && b.title, 80); const bodyText = str(b && b.body, 200);
    if (title.length < 2) return bad('Write a short title');
    const u = pushCleanUrl(b && b.url, url.origin); if (u === null) return bad('Link must be a page of your shop (for example /s/' + ses.shop.slug + ')');
    if ((await pushBroadcastCount(DB, sid)) >= 3) return bad('Only 3 broadcasts a day. Please try tomorrow.', 429);
    const r = await pushBroadcast(DB, sid, title, bodyText, u || ('/s/' + ses.shop.slug));
    return json({ ok: true, sent: r.sent, subscribers: r.subscribers });
  }
  // ---- multi-business (Steps 56-61)
  if (path === '/api/app/business/list' && method === 'GET') {
    const shops = await ownerShops(DB, ses.user.id);
    const out = [];
    for (const s of shops) { const sv = await stockValue(DB, s.id); const R = await report(DB, s.id, dayStart(now()), dayStart(now()) + 86400e3); out.push({ id: s.id, slug: s.slug, name: s.name, active: s.id === sid, stock_value: sv.buy_value, items: sv.items, today_sales: R.sales, store_url: url.origin + '/s/' + s.slug }); }
    return json({ ok: true, businesses: out, owner_settings: await ownerSettings(DB, ses.user.id) });
  }
  if (path === '/api/app/business/create' && method === 'POST') {
    const name = str(b && b.name, 80); if (name.length < 2) return bad('Write the business name');
    const shops = await ownerShops(DB, ses.user.id); if (shops.length >= 10) return bad('Maximum 10 businesses per login');
    // slow-net retry safety: the same name created moments ago is the same attempt — return it instead of making a duplicate shop
    const norm = name.trim().toLowerCase().replace(/\s+/g, ' ');
    const dup = shops.find((s) => String(s.name || '').trim().toLowerCase().replace(/\s+/g, ' ') === norm && (now() - (s.created_at || 0)) < 15 * 60e3);
    if (dup) return json({ ok: true, id: dup.id, slug: dup.slug, store_url: url.origin + '/s/' + dup.slug, existing: true });
    let slug = slugify(name); if (!slug) slug = 'shop';
    let base = slug, n = 2; while (await DB.prepare(`SELECT id FROM shops WHERE slug=?`).bind(slug).first()) slug = base + '-' + (n++);
    const t = now();
    const id = (await DB.prepare(`INSERT INTO shops (slug, name, created_at, owner_id) VALUES (?, ?, ?, ?)`).bind(slug, name, t, ses.user.id).run()).meta.last_row_id;
    await DB.batch(CATEGORIES.map((c, i) => DB.prepare(`INSERT INTO categories (shop_id, slug, name, icon, sort) VALUES (?, ?, ?, ?, ?)`).bind(id, c[0], c[1], c[2], i)));
    await audit(DB, ses, 'business', 'create', 'shop:' + id, `New business ${name} (${slug})`);
    return json({ ok: true, id, slug, store_url: url.origin + '/s/' + slug });
  }
  if (path === '/api/app/business/switch' && method === 'POST') {
    const shops = await ownerShops(DB, ses.user.id);
    const target = shops.find((s) => s.id === Number(b && b.shop_id)); if (!target) return bad('Business not found');
    await DB.prepare(`UPDATE sessions SET shop_id=? WHERE id_hash=?`).bind(target.id, ses.token_hash).run();
    return json({ ok: true, shop: { id: target.id, slug: target.slug, name: target.name } });
  }
  if (path === '/api/app/business/combined' && method === 'GET') {
    const hr = historyRange({ range: url.searchParams.get('range') || 'month', from: url.searchParams.get('from'), to: url.searchParams.get('to') }, now());
    if (!hr.ok) return bad(hr.error);
    const shops = await ownerShops(DB, ses.user.id);
    const per = []; let totSales = 0, totProfit = 0, totNet = 0, totCash = 0, totStock = 0, totDues = 0;
    for (const s of shops) { const R = await report(DB, s.id, hr.from, hr.to); const sv = await stockValue(DB, s.id); const dues = await dueTotals(DB, s.id);
      const taxRow = await DB.prepare(`SELECT COALESCE(SUM(CAST(json_extract(tax_json, '$.tax') AS REAL)), 0) tx FROM bills WHERE shop_id=? AND status='ok' AND deleted_at IS NULL AND created_at>=? AND created_at<? AND tax_json IS NOT NULL`).bind(s.id, hr.from, hr.to).first().catch(() => ({ tx: 0 }));
      const yr = (await DB.prepare(`SELECT CAST(strftime('%Y', datetime(created_at/1000, 'unixepoch', '+5 hours', '+30 minutes')) AS INTEGER) y, ROUND(SUM(total), 2) s FROM bills WHERE shop_id=? AND status='ok' AND deleted_at IS NULL GROUP BY y ORDER BY y DESC LIMIT 3`).bind(s.id).all()).results;
      const tg = await DB.prepare(`SELECT target_amount a FROM targets WHERE shop_id=? AND month=?`).bind(s.id, dayOf(now()).slice(0, 7)).first().catch(() => null);
      per.push({ id: s.id, name: s.name, slug: s.slug, sales: R.sales, profit: R.profit, net_profit: R.net_profit, cash: R.counter.cash, upi: R.counter.upi, bills: R.counter.bills, orders: R.online.orders, stock_value: sv.buy_value, dues_collect: dues.collect, dues_pay: dues.pay, tax: r2(taxRow.tx || 0), years: yr, target: r2(tg ? tg.a : 0) }); totSales += R.sales; totProfit += R.profit; totNet += R.net_profit; totCash += R.counter.cash; totStock += sv.buy_value; totDues += dues.collect; }
    return json({ ok: true, range: hr.range, businesses: per, totals: { sales: r2(totSales), profit: r2(totProfit), net_profit: r2(totNet), cash: r2(totCash), stock_value: r2(totStock), dues_collect: r2(totDues) } });
  }
  if (path === '/api/app/business/alerts' && method === 'GET') {
    const shops = await ownerShops(DB, ses.user.id); const ids = shops.map((s) => s.id);
    const rows = (await DB.prepare(`SELECT n.*, s.name shop_name FROM notifications n LEFT JOIN shops s ON s.id=n.shop_id WHERE n.audience='owner' AND n.shop_id IN (${ids.map(() => '?').join(',')}) ORDER BY n.id DESC LIMIT 100`).bind(...ids).all()).results;
    return json({ ok: true, notifications: rows, unread: rows.filter((r) => !r.read_at).length });
  }
  if (path === '/api/app/business/orders' && method === 'GET') { // Track All Orders (Step 61)
    const shops = await ownerShops(DB, ses.user.id); const ids = shops.map((s) => s.id);
    const rows = (await DB.prepare(`SELECT o.*, s.name shop_name FROM orders o LEFT JOIN shops s ON s.id=o.shop_id WHERE o.shop_id IN (${ids.map(() => '?').join(',')}) ORDER BY o.id DESC LIMIT 100`).bind(...ids).all()).results;
    return json({ ok: true, orders: rows });
  }
  if (path === '/api/app/business/reviews' && method === 'GET') { // Review All Business (Step 60)
    const shops = await ownerShops(DB, ses.user.id); const ids = shops.map((s) => s.id);
    const rows = (await DB.prepare(`SELECT r.*, s.name shop_name, p.name product_name FROM reviews r LEFT JOIN shops s ON s.id=r.shop_id LEFT JOIN products p ON p.id=r.product_id WHERE r.shop_id IN (${ids.map(() => '?').join(',')}) ORDER BY r.id DESC LIMIT 100`).bind(...ids).all()).results;
    return json({ ok: true, reviews: rows });
  }
  if (path === '/api/app/business/chats' && method === 'GET') { // Chat One Place (Step 61)
    const shops = await ownerShops(DB, ses.user.id); const ids = shops.map((s) => s.id);
    const rows = (await DB.prepare(`SELECT c.*, s.name shop_name, (SELECT text FROM chat_messages WHERE chat_id=c.id ORDER BY id DESC LIMIT 1) last_text, (SELECT COUNT(*) FROM chat_messages WHERE chat_id=c.id AND sender='customer') msgs FROM chats c LEFT JOIN shops s ON s.id=c.shop_id WHERE c.shop_id IN (${ids.map(() => '?').join(',')}) ORDER BY c.updated_at DESC LIMIT 50`).bind(...ids).all()).results;
    return json({ ok: true, chats: rows });
  }
  if (path === '/api/app/business/settings' && method === 'PUT') {
    if (b && b.onecart_on !== undefined) await setOwnerSetting(DB, ses.user.id, 'onecart_on', b.onecart_on ? '1' : '0');
    if (b && b.combined_backup_on !== undefined) await setOwnerSetting(DB, ses.user.id, 'combined_backup_on', b.combined_backup_on ? '1' : '0');
    if (b && b.coin_name !== undefined) await setOwnerSetting(DB, ses.user.id, 'coin_name', str(b.coin_name, 20) || 'Bcoin');
    return json({ ok: true, owner_settings: await ownerSettings(DB, ses.user.id) });
  }
  if (path === '/api/app/business/copy-product' && method === 'POST') {
    const shops = await ownerShops(DB, ses.user.id); const target = shops.find((s) => s.id === Number(b && b.to_shop_id)); if (!target) return bad('Pick a business');
    const p = await getProduct(DB, sid, b.product_id); if (!p) return bad('Item not found');
    const r = await createProduct(DB, target.id, { name: p.name, category: p.category, sell_price: p.sell_price, buy_price: p.buy_price, mrp: p.mrp, stock: 0, description: p.description, photos: [], variants: (await getVariants(DB, sid, p.id)).map((v) => ({ name: v.name, price: v.price, mrp: v.mrp, buy_price: v.buy_price, stock: 0 })) });
    return r.ok ? json({ ok: true, id: r.id, business: target.name }) : bad(r.error);
  }
  if (path === '/api/app/business/restore-backup' && method === 'POST') { // Restore One Backup (Step 61): restore a single business from a combined file
    const shops = await ownerShops(DB, ses.user.id); const target = shops.find((s) => s.id === Number(b && b.shop_id)); if (!target) return bad('Pick a business');
    if (!b.backup || typeof b.backup !== 'object') return bad('Choose the backup file');
    const r = await restoreShopBackup(DB, target.id, b.backup);
    return r.ok ? json({ ok: true, restored: r.counts }) : bad(r.error);
  }
  // ---- notifications (owner bell)
  if (path === '/api/app/notifications' && method === 'GET') {
    const rows = (await DB.prepare(`SELECT * FROM notifications WHERE shop_id=? AND audience='owner' ORDER BY id DESC LIMIT 100`).bind(sid).all()).results;
    return json({ ok: true, notifications: rows, unread: rows.filter((r) => !r.read_at).length });
  }
  if (path === '/api/app/notifications/read' && method === 'POST') { await DB.prepare(`UPDATE notifications SET read_at=? WHERE shop_id=? AND audience='owner' AND read_at IS NULL`).bind(now(), sid).run(); return json({ ok: true }); }
  // ---- payments (Step 65)
  if (path === '/api/app/payments' && method === 'GET') {
    const rows = (await DB.prepare(`SELECT * FROM utr_payments WHERE shop_id=? ORDER BY id DESC LIMIT 100`).bind(sid).all()).results;
    const rzp = (await DB.prepare(`SELECT * FROM rzp_payments WHERE shop_id=? ORDER BY id DESC LIMIT 50`).bind(sid).all()).results;
    return json({ ok: true, utr_payments: rows, rzp_payments: rzp, pending: rows.filter((r) => r.status === 'pending').length });
  }
  if ((m = P(/^\/api\/app\/payments\/(\d+)\/(approve|reject)$/)) && method === 'POST') {
    const r = await decideUtr(DB, sid, Number(m[0]), m[1] === 'approve', ses.user.name);
    if (!r.ok) return bad(r.error, r.status || 400);
    await audit(DB, ses, 'payment', m[1], 'utr:' + m[0], `UTR payment ${m[1]}d`);
    return json({ ok: true, status: r.status });
  }
  if (path === '/api/app/payments/settlement-check' && method === 'POST') { // UPI Settlement Check (Step 64)
    const list = String((b && b.utrs) || '').split(/[\s,]+/).map((x) => cleanUTR(x)).filter((x) => validUTR(x));
    if (!list.length) return bad('Paste the UTR list from your bank/UPI statement');
    const matched = [], missing = [];
    for (const u of list) { const row = await DB.prepare(`SELECT id, status, amount, kind FROM utr_payments WHERE shop_id=? AND utr=?`).bind(sid, u).first(); if (row) matched.push({ utr: u, ...row }); else missing.push(u); }
    const unclaimed = (await DB.prepare(`SELECT utr, amount, status FROM utr_payments WHERE shop_id=? AND status='approved' AND utr NOT IN (${list.map(() => '?').join(',')}) LIMIT 50`).bind(sid, ...list).all()).results;
    return json({ ok: true, matched, missing, unclaimed });
  }
  if (path === '/api/app/payments/fake-check' && method === 'POST') { // Fake UPI Check (Step 64)
    const utr = cleanUTR(b && b.utr); const amount = money(b && b.amount);
    const checks = [];
    checks.push({ name: 'UTR format (12 digits)', ok: validUTR(utr) });
    const dup = utr ? await DB.prepare(`SELECT id, status, amount FROM utr_payments WHERE shop_id=? AND utr=?`).bind(sid, utr).first() : null;
    checks.push({ name: 'UTR not used before', ok: !dup });
    if (dup && amount) checks.push({ name: 'Amount matches the submitted payment', ok: r2(dup.amount) === r2(amount) });
    checks.push({ name: 'Screenshot alone is not proof — check your UPI app/bank before approving', ok: null });
    return json({ ok: true, checks, verdict: checks.every((c) => c.ok !== false) ? 'Looks OK — still verify in your UPI app before approving' : 'Suspicious — do not approve without checking your bank/UPI app' });
  }
  // ---- App Store (Step 65)
  if (path === '/api/app/apps' && method === 'GET') {
    const apps = await shopApps(DB, sid);
    const purchases = (await DB.prepare(`SELECT * FROM app_purchases WHERE shop_id=? ORDER BY id DESC LIMIT 30`).bind(sid).all()).results;
    const cfg = premCfg(await getPlatform(DB));
    const payReady = validUpiId(cfg.prem_upi);
    for (const a of apps) if (!a.owned && a.price > 0 && payReady) { const link = upiLink({ pa: cfg.prem_upi.trim(), pn: cfg.prem_upi_name || 'Dokanly', am: a.price, tn: 'Dokanly app ' + a.name + ' ' + ses.shop.slug }); a.pay = { link, qr: qrSvg(link, 200) }; }
    return json({ ok: true, apps, purchases, pay_upi: cfg.prem_upi || '', pay_upi_name: cfg.prem_upi_name || '', pay_ready: payReady, is_owner: await shopIsOwners(DB, sid) });
  }
  if ((m = P(/^\/api\/app\/apps\/([a-z-]+)\/(install|toggle|buy)$/)) && method === 'POST') {
    const app = storeApp(m[0]); if (!app) return bad('App not found', 404);
    const apps = await shopApps(DB, sid); const mine = apps.find((a) => a.id === app.id);
    const ownerShop = await shopIsOwners(DB, sid);
    if (!ownerShop && !(await appAvailable(DB, app.id))) return bad('This app is not available right now');
    if (m[1] === 'buy') {
      if (mine.owned) return bad('You already own this app');
      if (!validUpiId(premCfg(await getPlatform(DB)).prem_upi)) return bad('Payments are being set up — try again soon.');
      const utr = cleanUTR(b && b.utr); if (!validUTR(utr)) return bad('Pay by UPI first, then write the 12-digit UTR');
      const dup = await DB.prepare(`SELECT id FROM app_purchases WHERE utr=?`).bind(utr).first(); if (dup) return bad('This UTR was already used');
      const id = (await DB.prepare(`INSERT INTO app_purchases (shop_id, app_id, amount, utr, status, created_at) VALUES (?, ?, ?, ?, 'pending', ?)`).bind(sid, app.id, mine.premium, utr, now()).run()).meta.last_row_id;
      return json({ ok: true, id, status: 'pending', note: 'Payment sent for checking. The app unlocks after approval.' });
    }
    if (!mine.owned) return bad('Buy this app first', 402);
    if (m[1] === 'install') await DB.prepare(`INSERT INTO store_apps (shop_id, app_id, installed, enabled, purchased, created_at) VALUES (?, ?, 1, 1, ?, ?) ON CONFLICT(shop_id, app_id) DO UPDATE SET installed=1, enabled=1`).bind(sid, app.id, mine.purchased ? 1 : 0, now()).run();
    else await DB.prepare(`INSERT INTO store_apps (shop_id, app_id, installed, enabled, purchased, created_at) VALUES (?, ?, 1, ?, ?, ?) ON CONFLICT(shop_id, app_id) DO UPDATE SET enabled=excluded.enabled`).bind(sid, app.id, b && b.enabled ? 1 : 0, mine.purchased ? 1 : 0, now()).run();
    await audit(DB, ses, 'app', m[1], app.id, `${app.name} ${m[1]}`);
    return json({ ok: true, apps: await shopApps(DB, sid) });
  }
  // ---- bills v2 (hold/finalize, training, split handled in createBill)
  if ((m = P(/^\/api\/app\/bills\/(\d+)\/finalize$/)) && method === 'POST') { const r = await finalizeBill(DB, sid, Number(m[0])); return r.ok ? json(r) : bad(r.error, r.status || 400); }
  if (path === '/api/app/bills/training' && method === 'POST') { // Training Mode (Step 22): practice bills that never touch stock or reports
    if (!b || !Array.isArray(b.items) || !b.items.length) return bad('Add at least one item');
    const lines = []; for (const it of b.items) { const p = await getProduct(DB, sid, it.product_id); if (!p) return bad('An item was not found'); const q = intQty(it.qty); if (!q) return bad('Quantity is not right'); lines.push({ product_id: p.id, name: p.name, qty: q, price: p.sell_price, mrp: p.mrp, buy_price: p.buy_price || 0 }); }
    const tot = billTotals(lines, money(b.discount || 0), 'cash', 0, 0); if (tot.error) return bad(tot.error);
    const token = randHex(16); const t = now();
    const id = (await DB.prepare(`INSERT INTO bills (shop_id, no, token, customer_name, phone, subtotal, discount, total, pay_mode, paid, due, status, created_at, channel) VALUES (?, (SELECT COALESCE(MAX(no), 0) + 1 FROM bills WHERE shop_id=?), ?, 'Training', '', ?, ?, ?, 'cash', ?, 0, 'training', ?, 'training')`).bind(sid, sid, token, tot.subtotal, tot.discount, tot.total, tot.total, t).run()).meta.last_row_id;
    await DB.batch(lines.map((l) => DB.prepare(`INSERT INTO bill_items (shop_id, bill_id, product_id, name, qty, price, mrp, buy_price) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(sid, id, l.product_id, l.name, l.qty, l.price, l.mrp ?? null, l.buy_price)));
    return json({ ok: true, id, training: true, ...tot });
  }
  // ---- returns
  if (path === '/api/app/returns' && method === 'GET') return json({ ok: true, returns: (await DB.prepare(`SELECT * FROM returns WHERE shop_id=? ORDER BY id DESC LIMIT 100`).bind(sid).all()).results });
  if (path === '/api/app/returns' && method === 'POST') { const r = await createReturn(DB, sid, b || {}); if (r.ok) await audit(DB, ses, 'return', 'create', 'return:' + r.id, `Return ${rs(r.amount)} (${r.refund_mode})`); return r.ok ? json(r) : bad(r.error); }
  if ((m = P(/^\/api\/app\/orders\/(\d+)\/return-approve$/)) && method === 'POST') {
    const o = await DB.prepare(`SELECT * FROM orders WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).first(); if (!o) return bad('Order not found', 404);
    const items = (await orderItems(DB, sid, o.id)).map((i) => ({ item_id: i.id, qty: i.qty }));
    const r = await createReturn(DB, sid, { order_id: o.id, items: (b && b.items && b.items.length) ? b.items : items, refund_mode: (b && b.refund_mode) || 'wallet', reason: (b && b.reason) || o.return_reason || 'Customer return' });
    return r.ok ? json(r) : bad(r.error);
  }
  // ---- expenses / day close / cash count
  if (path === '/api/app/expenses' && method === 'GET') {
    const hr = historyRange({ range: url.searchParams.get('range') || 'month' }, now());
    const rows = (await DB.prepare(`SELECT * FROM expenses WHERE shop_id=? AND at>=? AND at<? ORDER BY at DESC LIMIT 300`).bind(sid, hr.from, hr.to).all()).results;
    const byCat = {}; for (const r of rows) byCat[r.category] = r2((byCat[r.category] || 0) + r.amount);
    return json({ ok: true, expenses: rows, total: r2(rows.reduce((a, r) => a + r.amount, 0)), by_category: byCat, categories: EXPENSE_CATS });
  }
  if (path === '/api/app/expenses' && method === 'POST') { const r = await saveExpense(DB, sid, b || {}); if (r.ok) await audit(DB, ses, 'expense', 'add', 'expense:' + r.id, `Expense ${rs(b.amount)}`); return r.ok ? json(r) : bad(r.error); }
  if ((m = P(/^\/api\/app\/expenses\/(\d+)$/)) && method === 'PUT') { const r = await saveExpense(DB, sid, b || {}, Number(m[0])); return r.ok ? json(r) : bad(r.error, r.status || 400); }
  if ((m = P(/^\/api\/app\/expenses\/(\d+)$/)) && method === 'DELETE') { await DB.prepare(`DELETE FROM expenses WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).run(); return json({ ok: true }); }
  if (path === '/api/app/day-close' && method === 'GET') return json({ ok: true, ...(await dayClose(DB, sid, url.searchParams.get('day'))) });
  if (path === '/api/app/day-close' && method === 'POST') { const r = await saveDayClose(DB, sid, b || {}); return r.ok ? json(r) : bad(r.error); }
  if (path === '/api/app/cash-count' && method === 'POST') {
    const notes = (b && b.notes) || {}; let total = 0; const clean = {};
    for (const d of [500, 200, 100, 50, 20, 10, 5, 2, 1]) { const n = Math.max(0, Math.round(Number(notes[d]) || 0)); clean[d] = n; total += d * n; }
    const D = await dayClose(DB, sid, b && b.day);
    const id = (await DB.prepare(`INSERT INTO cash_counts (shop_id, day, notes_json, total, expected, diff, at) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(sid, D.day, JSON.stringify(clean), total, D.expected_cash, r2(total - D.expected_cash), now()).run()).meta.last_row_id;
    return json({ ok: true, id, total, expected: D.expected_cash, diff: r2(total - D.expected_cash) });
  }
  // ---- stock tools
  if (path === '/api/app/stock/audit' && method === 'POST') { const r = await stockAudit(DB, sid, (b && b.counts) || []); return json(r); }
  if ((m = P(/^\/api\/app\/stock\/audit\/(\d+)\/apply$/)) && method === 'POST') { const r = await stockAuditApply(DB, sid, Number(m[0])); return r.ok ? json(r) : bad(r.error, r.status || 400); }
  if (path === '/api/app/stock/damage' && method === 'POST') { const r = await damageEntry(DB, sid, b || {}); return r.ok ? json(r) : bad(r.error); }
  if (path === '/api/app/stock/adjust' && method === 'POST') { const r = await stockAdjust(DB, sid, b || {}); if (r.ok) await audit(DB, ses, 'stock', 'adjust', 'item:' + b.product_id, `Stock set to ${r.stock}: ${str(b.reason, 80)}`); return r.ok ? json(r) : bad(r.error); }
  if (path === '/api/app/stock/mismatch' && method === 'GET') return json(await stockMismatch(DB, sid));
  if (path === '/api/app/stock/transfer' && method === 'POST') { const r = await stockTransfer(DB, ses, b || {}); if (r.ok) await audit(DB, ses, 'transfer', 'move', 'transfer:' + r.id, r.note); return r.ok ? json(r) : bad(r.error); }
  if (path === '/api/app/stock/transfers' && method === 'GET') return json({ ok: true, transfers: (await DB.prepare(`SELECT * FROM stock_transfers WHERE owner_id=? ORDER BY id DESC LIMIT 50`).bind(ses.user.id).all()).results });
  if (path === '/api/app/stock/reorder-smart' && method === 'GET') {
    const eff = effStockSql('p');
    const rows = (await DB.prepare(`SELECT p.id, p.name, ${eff} stock, p.low_stock, p.buy_price, (SELECT COALESCE(SUM(i.qty), 0) FROM bill_items i JOIN bills bl ON bl.id=i.bill_id WHERE i.product_id=p.id AND bl.shop_id=p.shop_id AND bl.status='ok' AND bl.created_at>=?) sold30 FROM products p WHERE p.shop_id=? AND p.deleted=0 AND ${eff}<=COALESCE(p.low_stock, 3)*2 ORDER BY stock LIMIT 100`).bind(now() - 30 * 86400e3, sid).all()).results;
    return json({ ok: true, items: rows.map((r) => ({ ...r, ...reorderSmart(r.sold30, r.stock, 3) })) });
  }
  if (path === '/api/app/stock/expiry' && method === 'GET') return json({ ok: true, ...(await expiryLists(DB, sid)) });
  if (path === '/api/app/stock/expiry-sale' && method === 'POST') { // Expiry Sale (Step 22): discount expiring items
    const { expiring_soon } = await expiryLists(DB, sid); let n = 0;
    for (const p of expiring_soon) { const days = Math.max(0, Math.floor((Date.parse(p.expiry_date + 'T00:00:00Z') - Date.parse(dayOf(now()) + 'T00:00:00Z')) / 86400e3)); const off = days <= 3 ? 30 : days <= 7 ? 20 : 10; const price = Math.max(1, r2(p.sell_price * (1 - off / 100))); await updateProduct(DB, sid, p.id, { ...(await getProduct(DB, sid, p.id)), sell_price: price, photos: photosOf(await getProduct(DB, sid, p.id)) }); n++; }
    return json({ ok: true, discounted: n });
  }
  if (path === '/api/app/stock/serials' && method === 'GET') return json({ ok: true, serials: (await DB.prepare(`SELECT s.*, p.name pname FROM serials s JOIN products p ON p.id=s.product_id WHERE s.shop_id=? ORDER BY s.id DESC LIMIT 200`).bind(sid).all()).results });
  if (path === '/api/app/stock/serials' && method === 'POST') {
    const p = await getProduct(DB, sid, b && b.product_id); if (!p) return bad('Item not found');
    const list = String((b && b.serials) || '').split(/[\s,]+/).map((x) => x.trim()).filter(Boolean).slice(0, 200); if (!list.length) return bad('Write the serial numbers');
    for (const s of list) await DB.prepare(`INSERT INTO serials (shop_id, product_id, serial, status, created_at) VALUES (?, ?, ?, 'in', ?)`).bind(sid, p.id, str(s, 60), now()).run();
    return json({ ok: true, added: list.length });
  }
  if (path === '/api/app/stock/batches' && method === 'GET') return json({ ok: true, batches: (await DB.prepare(`SELECT bt.*, p.name pname FROM batches bt JOIN products p ON p.id=bt.product_id WHERE bt.shop_id=? ORDER BY bt.expiry_date LIMIT 200`).bind(sid).all()).results });
  if (path === '/api/app/stock/batches' && method === 'POST') {
    const p = await getProduct(DB, sid, b && b.product_id); if (!p) return bad('Item not found');
    const id = (await DB.prepare(`INSERT INTO batches (shop_id, product_id, batch_no, qty, expiry_date, buy_price, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(sid, p.id, str(b.batch_no, 40), Math.max(0, Math.round(Number(b.qty) || 0)), /^\d{4}-\d{2}-\d{2}$/.test(String(b.expiry_date || '')) ? String(b.expiry_date) : null, money(b.buy_price) || null, now()).run()).meta.last_row_id;
    return json({ ok: true, id });
  }
  // ---- warranties
  if (path === '/api/app/warranties' && method === 'GET') return json({ ok: true, warranties: (await DB.prepare(`SELECT w.*, p.name pname FROM warranties w LEFT JOIN products p ON p.id=w.product_id WHERE w.shop_id=? ORDER BY w.expires_at LIMIT 200`).bind(sid).all()).results, claims: (await DB.prepare(`SELECT * FROM warranty_claims WHERE shop_id=? ORDER BY id DESC LIMIT 100`).bind(sid).all()).results });
  if (path === '/api/app/warranties/claim' && method === 'POST') {
    const w = await DB.prepare(`SELECT * FROM warranties WHERE id=? AND shop_id=?`).bind(Number(b && b.warranty_id), sid).first(); if (!w) return bad('Warranty not found', 404);
    const id = (await DB.prepare(`INSERT INTO warranty_claims (shop_id, warranty_id, issue, status, created_at) VALUES (?, ?, ?, 'open', ?)`).bind(sid, w.id, str(b.issue, 300), now()).run()).meta.last_row_id;
    return json({ ok: true, id, covered: w.expires_at > now() });
  }
  if ((m = P(/^\/api\/app\/warranties\/claim\/(\d+)$/)) && method === 'PUT') { await DB.prepare(`UPDATE warranty_claims SET status=?, resolution=?, resolved_at=? WHERE id=? AND shop_id=?`).bind(['open', 'repairing', 'replaced', 'rejected', 'done'].includes(b.status) ? b.status : 'open', str(b.resolution, 200), b.status === 'done' || b.status === 'replaced' ? now() : null, Number(m[0]), sid).run(); return json({ ok: true }); }
  // ---- suppliers
  if (path === '/api/app/suppliers/orders' && method === 'GET') return json({ ok: true, orders: (await DB.prepare(`SELECT so.*, p.name supplier_name, p.phone supplier_phone FROM supplier_orders so LEFT JOIN parties p ON p.id=so.supplier_id WHERE so.shop_id=? ORDER BY so.id DESC LIMIT 100`).bind(sid).all()).results });
  if (path === '/api/app/suppliers/orders' && method === 'POST') { const r = await supplierOrderSave(DB, sid, ses.shop.name, b || {}); return r.ok ? json(r) : bad(r.error); }
  if ((m = P(/^\/api\/app\/suppliers\/orders\/(\d+)\/sent$/)) && method === 'POST') { // OK-gated: only after the owner confirms the WhatsApp send
    if (!b || b.confirmed !== true) return bad('Confirm first: the order goes to the supplier only after your OK');
    await DB.prepare(`UPDATE supplier_orders SET status='sent', sent_at=? WHERE id=? AND shop_id=?`).bind(now(), Number(m[0]), sid).run(); return json({ ok: true });
  }
  if (path === '/api/app/suppliers/visits' && method === 'POST') { const id = (await DB.prepare(`INSERT INTO supplier_visits (shop_id, supplier_id, note, next_at, at) VALUES (?, ?, ?, ?, ?)`).bind(sid, Number(b && b.supplier_id) || null, str(b && b.note, 200), Number(b && b.next_at) || null, now()).run()).meta.last_row_id; return json({ ok: true, id }); }
  if (path === '/api/app/suppliers/returns' && method === 'POST') {
    const p = await getProduct(DB, sid, b && b.product_id); if (!p) return bad('Item not found');
    const q = intQty(b.qty); if (!q) return bad('Quantity must be 1 or more');
    const mv = await moveStock(DB, sid, [{ product_id: p.id, qty: q }], -1, 'supplier-return', null, str(b.reason, 120) || 'Returned to supplier'); if (!mv.ok) return bad(mv.error);
    const id = (await DB.prepare(`INSERT INTO supplier_returns (shop_id, supplier_id, product_id, qty, reason, at) VALUES (?, ?, ?, ?, ?, ?)`).bind(sid, Number(b.supplier_id) || null, p.id, q, str(b.reason, 200), now()).run()).meta.last_row_id;
    return json({ ok: true, id });
  }
  if (path === '/api/app/suppliers/restock-draft' && method === 'POST') { // Supplier Restock WhatsApp (OK-gated draft from low stock)
    const low = await lowStock(DB, sid); if (!low.length) return bad('No low-stock items right now');
    const items = low.slice(0, 30).map((x) => ({ name: x.name, qty: reorderQty(x) }));
    const r = await supplierOrderSave(DB, sid, ses.shop.name, { supplier_name: b && b.supplier_name, supplier_phone: b && b.supplier_phone, items, note: 'Restock order' });
    return r.ok ? json(r) : bad(r.error);
  }
  if (path === '/api/app/suppliers/price-compare' && method === 'GET') {
    const rows = (await DB.prepare(`SELECT p.id, p.name, p.buy_price, (SELECT m.buy_price FROM stock_moves m WHERE m.product_id=p.id AND m.kind='in' AND m.buy_price IS NOT NULL ORDER BY m.id DESC LIMIT 1) last_buy, (SELECT MIN(m.buy_price) FROM stock_moves m WHERE m.product_id=p.id AND m.kind='in' AND m.buy_price IS NOT NULL) best_buy FROM products p WHERE p.shop_id=? AND p.deleted=0 AND p.buy_price>0 ORDER BY p.name LIMIT 200`).bind(sid).all()).results;
    return json({ ok: true, items: rows });
  }
  // ---- delivery boys + queue
  if (path === '/api/app/boys' && method === 'GET') return json({ ok: true, boys: (await DB.prepare(`SELECT id, name, phone, active, deliveries, cash_collected, rating_sum, rating_count, lat, lng, loc_at FROM delivery_boys WHERE shop_id=? ORDER BY name`).bind(sid).all()).results.map((x) => ({ ...x, rating: x.rating_count ? r2(x.rating_sum / x.rating_count) : null })) });
  if (path === '/api/app/boys' && method === 'POST') {
    const phone = cleanPhone(b && b.phone); if (!phone) return bad('Write the mobile number');
    const salt = randHex(8); const pinHash = b && b.pin ? await hashPw(String(b.pin), salt) : null;
    const id = (await DB.prepare(`INSERT INTO delivery_boys (shop_id, name, phone, pin_hash, salt, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)`).bind(sid, str(b.name, 60), phone, pinHash, salt, now()).run()).meta.last_row_id;
    if (b && b.share) { const shops = await ownerShops(DB, ses.user.id); for (const sh of shops) { if (sh.id === sid) continue; const ex = await DB.prepare(`SELECT id FROM delivery_boys WHERE shop_id=? AND phone=?`).bind(sh.id, phone).first(); if (!ex) await DB.prepare(`INSERT INTO delivery_boys (shop_id, name, phone, pin_hash, salt, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)`).bind(sh.id, str(b.name, 60), phone, pinHash, salt, now()).run(); } }
    return json({ ok: true, id });
  }
  if ((m = P(/^\/api\/app\/boys\/(\d+)$/)) && method === 'PUT') { await DB.prepare(`UPDATE delivery_boys SET name=?, active=? WHERE id=? AND shop_id=?`).bind(str(b.name, 60), b.active === false ? 0 : 1, Number(m[0]), sid).run(); return json({ ok: true }); }
  if ((m = P(/^\/api\/app\/boys\/(\d+)\/cash-reset$/)) && method === 'POST') { await DB.prepare(`UPDATE delivery_boys SET cash_collected=0 WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).run(); return json({ ok: true }); }
  if (path === '/api/app/queue' && method === 'GET') return json({ ok: true, tokens: (await DB.prepare(`SELECT * FROM queue_tokens WHERE shop_id=? AND day=? ORDER BY token_no`).bind(sid, dayOf(now())).all()).results });
  if (path === '/api/app/queue/next' && method === 'POST') {
    const next = await DB.prepare(`SELECT * FROM queue_tokens WHERE shop_id=? AND day=? AND status='waiting' ORDER BY token_no LIMIT 1`).bind(sid, dayOf(now())).first();
    if (!next) return bad('No one is waiting');
    await DB.prepare(`UPDATE queue_tokens SET status='called', called_at=? WHERE id=?`).bind(now(), next.id).run();
    if (next.phone) await notify(DB, sid, 'customer', 'Your turn!', `Token ${next.token_no} — please come to the counter.`, 'queue', 'queue:' + next.id, null, next.phone);
    return json({ ok: true, token: next });
  }
  if ((m = P(/^\/api\/app\/queue\/(\d+)\/done$/)) && method === 'POST') { await DB.prepare(`UPDATE queue_tokens SET status='done' WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).run(); return json({ ok: true }); }
  // ---- combos / sales events / polls / notices / complaints / chats / reviews admin
  if (path === '/api/app/combos' && method === 'GET') return json({ ok: true, combos: (await DB.prepare(`SELECT * FROM combos WHERE shop_id=? ORDER BY id DESC`).bind(sid).all()).results });
  if (path === '/api/app/combos' && method === 'POST') {
    const items = (Array.isArray(b && b.items) ? b.items : []).map((x) => ({ product_id: Number(x.product_id), qty: Math.max(1, Math.round(Number(x.qty) || 1)) })).filter((x) => x.product_id).slice(0, 10);
    if (items.length < 2) return bad('A combo needs at least 2 items');
    const price = money(b.price); if (!(price > 0)) return bad('Write the combo price');
    const id = (await DB.prepare(`INSERT INTO combos (shop_id, name, items_json, price, active, created_at) VALUES (?, ?, ?, ?, 1, ?)`).bind(sid, str(b.name, 80) || 'Combo offer', JSON.stringify(items), price, now()).run()).meta.last_row_id;
    return json({ ok: true, id });
  }
  if ((m = P(/^\/api\/app\/combos\/(\d+)$/)) && method === 'DELETE') { await DB.prepare(`UPDATE combos SET active=0 WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).run(); return json({ ok: true }); }
  if (path === '/api/app/events' && method === 'GET') return json({ ok: true, events: (await DB.prepare(`SELECT * FROM sales_events WHERE shop_id=? ORDER BY id DESC LIMIT 50`).bind(sid).all()).results });
  if (path === '/api/app/events' && method === 'POST') {
    if (b && b.all_businesses) { const value0 = money(b.value); if (!(value0 > 0)) return bad('Write the discount'); const pd = (d, end) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? Date.parse(d + 'T00:00:00Z') - IST + (end ? 86400e3 - 1 : 0) : null; const shops = await ownerShops(DB, ses.user.id); let n = 0; for (const sh of shops) { await DB.prepare(`INSERT INTO sales_events (shop_id, name, kind, value, scope, scope_ref, starts_at, ends_at, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`).bind(sh.id, str(b.name, 80) || 'Sale', b.kind === 'flat' ? 'flat' : 'percent', value0, ['all', 'category', 'product'].includes(b.scope) ? b.scope : 'all', str(b.scope_ref, 40) || null, pd(b.starts), pd(b.ends, true), now()).run(); n++; } return json({ ok: true, businesses: n }); }
    const value = money(b && b.value); if (!(value > 0)) return bad('Write the discount');
    const parseDay = (d, end) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? Date.parse(d + 'T00:00:00Z') - IST + (end ? 86400e3 - 1 : 0) : null;
    const id = (await DB.prepare(`INSERT INTO sales_events (shop_id, name, kind, value, scope, scope_ref, starts_at, ends_at, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`).bind(sid, str(b.name, 80) || 'Sale', b.kind === 'flat' ? 'flat' : 'percent', value, ['all', 'category', 'product'].includes(b.scope) ? b.scope : 'all', str(b.scope_ref, 40) || null, parseDay(b.starts), parseDay(b.ends, true), now()).run()).meta.last_row_id;
    return json({ ok: true, id });
  }
  if ((m = P(/^\/api\/app\/events\/(\d+)$/)) && method === 'DELETE') { await DB.prepare(`UPDATE sales_events SET active=0 WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).run(); return json({ ok: true }); }
  if (path === '/api/app/polls' && method === 'GET') { const polls = (await DB.prepare(`SELECT * FROM polls WHERE shop_id=? ORDER BY id DESC LIMIT 20`).bind(sid).all()).results; for (const p of polls) { p.votes = (await DB.prepare(`SELECT choice, COUNT(*) c FROM poll_votes WHERE poll_id=? GROUP BY choice`).bind(p.id).all()).results; } return json({ ok: true, polls }); }
  if (path === '/api/app/polls' && method === 'POST') {
    const opts = (Array.isArray(b && b.options) ? b.options : []).map((x) => str(x, 60)).filter(Boolean).slice(0, 6); if (opts.length < 2) return bad('Write at least 2 options');
    const id = (await DB.prepare(`INSERT INTO polls (shop_id, question, options_json, active, created_at) VALUES (?, ?, ?, 1, ?)`).bind(sid, str(b.question, 200), JSON.stringify(opts), now()).run()).meta.last_row_id;
    return json({ ok: true, id });
  }
  if ((m = P(/^\/api\/app\/polls\/(\d+)$/)) && method === 'DELETE') { await DB.prepare(`UPDATE polls SET active=0 WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).run(); return json({ ok: true }); }
  if (path === '/api/app/notices' && method === 'GET') return json({ ok: true, notices: (await DB.prepare(`SELECT * FROM notices WHERE shop_id=? ORDER BY id DESC LIMIT 30`).bind(sid).all()).results });
  if (path === '/api/app/notices' && method === 'POST') { const id = (await DB.prepare(`INSERT INTO notices (shop_id, title, body, active, created_at) VALUES (?, ?, ?, 1, ?)`).bind(sid, str(b && b.title, 100), str(b && b.body, 500), now()).run()).meta.last_row_id; return json({ ok: true, id }); }
  if ((m = P(/^\/api\/app\/notices\/(\d+)$/)) && method === 'DELETE') { await DB.prepare(`UPDATE notices SET active=0 WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).run(); return json({ ok: true }); }
  if (path === '/api/app/complaints' && method === 'GET') return json({ ok: true, complaints: (await DB.prepare(`SELECT * FROM complaints WHERE shop_id=? ORDER BY id DESC LIMIT 100`).bind(sid).all()).results });
  if ((m = P(/^\/api\/app\/complaints\/(\d+)$/)) && method === 'PUT') { await DB.prepare(`UPDATE complaints SET status=?, reply=? WHERE id=? AND shop_id=?`).bind(['open', 'working', 'done'].includes(b.status) ? b.status : 'open', str(b.reply, 300), Number(m[0]), sid).run(); return json({ ok: true }); }
  if (path === '/api/app/chats' && method === 'GET') {
    const chats = (await DB.prepare(`SELECT c.*, (SELECT text FROM chat_messages WHERE chat_id=c.id ORDER BY id DESC LIMIT 1) last_text FROM chats c WHERE c.shop_id=? ORDER BY c.updated_at DESC LIMIT 50`).bind(sid).all()).results;
    return json({ ok: true, chats });
  }
  if ((m = P(/^\/api\/app\/chats\/(\d+)$/)) && method === 'GET') return json({ ok: true, messages: (await DB.prepare(`SELECT sender, text, at FROM chat_messages WHERE chat_id=? AND shop_id=? ORDER BY id LIMIT 100`).bind(Number(m[0]), sid).all()).results });
  if ((m = P(/^\/api\/app\/chats\/(\d+)\/reply$/)) && method === 'POST') {
    if (!b || str(b.text, 500).length < 1) return bad('Write a reply');
    const chat = await DB.prepare(`SELECT id FROM chats WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).first(); if (!chat) return bad('Chat not found', 404);
    await DB.prepare(`INSERT INTO chat_messages (chat_id, shop_id, sender, text, at) VALUES (?, ?, 'owner', ?, ?)`).bind(Number(m[0]), sid, str(b.text, 500), now()).run();
    await DB.prepare(`UPDATE chats SET updated_at=? WHERE id=? AND shop_id=?`).bind(now(), Number(m[0]), sid).run();
    return json({ ok: true });
  }
  if (path === '/api/app/reviews' && method === 'GET') return json({ ok: true, reviews: (await DB.prepare(`SELECT r.*, p.name pname FROM reviews r LEFT JOIN products p ON p.id=r.product_id WHERE r.shop_id=? ORDER BY r.id DESC LIMIT 100`).bind(sid).all()).results, qna: (await DB.prepare(`SELECT q.*, p.name pname FROM product_qna q LEFT JOIN products p ON p.id=q.product_id WHERE q.shop_id=? ORDER BY q.id DESC LIMIT 100`).bind(sid).all()).results });
  if ((m = P(/^\/api\/app\/reviews\/(\d+)\/reply$/)) && method === 'POST') { await DB.prepare(`UPDATE reviews SET reply=? WHERE id=? AND shop_id=?`).bind(str(b && b.reply, 300), Number(m[0]), sid).run(); return json({ ok: true }); }
  if ((m = P(/^\/api\/app\/reviews\/(\d+)$/)) && method === 'DELETE') { await DB.prepare(`DELETE FROM reviews WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).run(); return json({ ok: true }); }
  if ((m = P(/^\/api\/app\/qna\/(\d+)\/answer$/)) && method === 'POST') { await DB.prepare(`UPDATE product_qna SET answer=?, answered_at=? WHERE id=? AND shop_id=?`).bind(str(b && b.answer, 500), now(), Number(m[0]), sid).run(); return json({ ok: true }); }
  if (path === '/api/app/reviews/contest-winner' && method === 'POST') { // Review Contest (Step 53)
    const month = monthOk(b && b.month); const from = Date.parse(month + '-01T00:00:00Z') - IST;
    const top = await DB.prepare(`SELECT phone, name, COUNT(*) c FROM reviews WHERE shop_id=? AND created_at>=? AND phone IS NOT NULL GROUP BY phone ORDER BY c DESC LIMIT 1`).bind(sid, from).first();
    if (!top) return bad('No reviews this month yet');
    const prize = Math.max(0, Math.round(Number(settings.review_contest_prize) || 100));
    await coinMoveByPhone(DB, sid, top.phone, top.name, prize, 'contest', 'contest:' + month, 'Review contest winner');
    return json({ ok: true, winner: top, prize });
  }
  if (path === '/api/app/requests' && method === 'GET') return json({ ok: true, requests: (await DB.prepare(`SELECT * FROM product_requests WHERE shop_id=? ORDER BY id DESC LIMIT 100`).bind(sid).all()).results });
  // ---- parties v2 (credit, groups, guarantor, block, settlement)
  if ((m = P(/^\/api\/app\/parties\/(\d+)\/credit$/)) && method === 'GET') { const r = await partyCredit(DB, sid, Number(m[0])); return r ? json({ ok: true, ...r }) : bad('Party not found', 404); }
  if ((m = P(/^\/api\/app\/parties\/(\d+)\/history$/)) && method === 'GET') { const r = await customerHistory(DB, sid, Number(m[0])); return r ? json({ ok: true, ...r }) : bad('Party not found', 404); }
  if ((m = P(/^\/api\/app\/parties\/(\d+)$/)) && method === 'PUT') {
    const p = await partyById(DB, sid, Number(m[0])); if (!p) return bad('Party not found', 404);
    await DB.prepare(`UPDATE parties SET name=?, phone=?, gstin=?, address=?, credit_days=?, rating=?, baki_limit=?, baki_due_date=?, guarantor_name=?, guarantor_phone=?, blocked=?, group_name=?, birthday=?, anniversary=?, size_pref=?, notes=?, credit_plan=?, link=? WHERE id=? AND shop_id=?`)
      .bind(str(b.name ?? p.name, 80), b.phone !== undefined ? cleanPhone(b.phone) : p.phone, str(b.gstin ?? p.gstin, 20), str(b.address ?? p.address, 300), Math.max(0, Math.round(Number(b.credit_days ?? p.credit_days) || 0)), Math.min(5, Math.max(0, Math.round(Number(b.rating ?? p.rating) || 0))), Math.max(0, money(b.baki_limit ?? p.baki_limit) || 0), /^\d{4}-\d{2}-\d{2}$/.test(String(b.baki_due_date || '')) ? String(b.baki_due_date) : (p.baki_due_date || null), str(b.guarantor_name ?? p.guarantor_name, 80), cleanPhone(b.guarantor_phone ?? p.guarantor_phone ?? ''), b.blocked !== undefined ? (b.blocked ? 1 : 0) : (p.blocked || 0), str(b.group_name ?? p.group_name, 40), /^\d{4}-\d{2}-\d{2}$/.test(String(b.birthday || '')) ? String(b.birthday) : (p.birthday || null), /^\d{4}-\d{2}-\d{2}$/.test(String(b.anniversary || '')) ? String(b.anniversary) : (p.anniversary || null), str(b.size_pref ?? p.size_pref, 20), str(b.notes ?? p.notes, 300), str(b.credit_plan ?? p.credit_plan, 40), str(b.link ?? p.link, 300) || null, p.id, sid).run();
    if (b.blocked !== undefined && p.phone) { const oid = await ownerOfShop(DB, sid); if (oid) { const sibs = await ownerShops(DB, oid); for (const sh of sibs) if (sh.id !== sid) await DB.prepare(`UPDATE parties SET blocked=? WHERE shop_id=? AND phone=?`).bind(b.blocked ? 1 : 0, sh.id, p.phone).run(); } } // Shared Block (Step 59)
    return json({ ok: true });
  }
  if ((m = P(/^\/api\/app\/parties\/(\d+)\/settle$/)) && method === 'POST') { // Baki Settlement Discount (Step 64)
    const p = await partyById(DB, sid, Number(m[0])); if (!p) return bad('Party not found', 404);
    const bal = (await DB.prepare(`SELECT ROUND(COALESCE(SUM(amount), 0), 2) b FROM ledger WHERE shop_id=? AND party_id=?`).bind(sid, p.id).first()).b;
    if (!(bal > 0)) return bad('No baki due');
    const offPct = Math.min(90, Math.max(0, Number(b && b.off_pct) || 0));
    const payNow = r2(bal * (1 - offPct / 100));
    if (b && b.confirm) {
      await DB.batch([DB.prepare(`INSERT INTO ledger (shop_id, party_id, amount, kind, note, at) VALUES (?, ?, ?, 'payment', ?, ?)`).bind(sid, p.id, -payNow, 'Settlement payment', now()),
        DB.prepare(`INSERT INTO ledger (shop_id, party_id, amount, kind, note, at) VALUES (?, ?, ?, 'settlement', ?, ?)`).bind(sid, p.id, -r2(bal - payNow), `Settlement discount ${offPct}%`, now())]);
      return json({ ok: true, settled: true, paid: payNow, forgiven: r2(bal - payNow) });
    }
    return json({ ok: true, balance: bal, pay_now: payNow, forgiven: r2(bal - payNow) });
  }
  if ((m = P(/^\/api\/app\/parties\/(\d+)\/advance$/)) && method === 'POST') { // Advance Booking money (Step 11)
    const p = await partyById(DB, sid, Number(m[0])); if (!p) return bad('Party not found', 404);
    const amt = money(b && b.amount); if (!(amt > 0)) return bad('Write the amount');
    await DB.prepare(`UPDATE parties SET advance_balance=COALESCE(advance_balance, 0)+? WHERE id=?`).bind(amt, p.id).run();
    return json({ ok: true, advance_balance: r2((p.advance_balance || 0) + amt) });
  }
  if (path === '/api/app/baki/collection' && method === 'GET') return json({ ok: true, ...(await bakiLists(DB, sid)) });
  if (path === '/api/app/baki/forgive-day' && method === 'POST') { // Baki Forgive Day (Step 54): small dues forgiven in one tap
    const maxAmt = Math.max(0, money(b && b.max_amount) || 50);
    const rows = (await DB.prepare(`SELECT p.id, ROUND(SUM(l.amount), 2) bal FROM ledger l JOIN parties p ON p.id=l.party_id WHERE l.shop_id=? AND p.type='customer' GROUP BY p.id HAVING bal>0 AND bal<=?`).bind(sid, maxAmt).all()).results;
    for (const r of rows) await DB.prepare(`INSERT INTO ledger (shop_id, party_id, amount, kind, note, at) VALUES (?, ?, ?, 'settlement', 'Baki Forgive Day', ?)`).bind(sid, r.id, -r.bal, now()).run();
    return json({ ok: true, forgiven_customers: rows.length, forgiven_total: r2(rows.reduce((a, r) => a + r.bal, 0)) });
  }
  // ---- EMI
  if (path === '/api/app/emi' && method === 'GET') return json({ ok: true, plans: (await DB.prepare(`SELECT e.*, p.name party_name, p.phone party_phone FROM emi_plans e LEFT JOIN parties p ON p.id=e.party_id WHERE e.shop_id=? ORDER BY e.next_due_at LIMIT 100`).bind(sid).all()).results });
  if (path === '/api/app/emi' && method === 'POST') { // EMI plan on an existing due bill (native Phase 2). total = bill.due at plan creation; partyPay does not track per-bill payments, so create the plan before partial payments (the app does this).
    const bill = await DB.prepare(`SELECT * FROM bills WHERE id=? AND shop_id=? AND status='ok'`).bind(Number(b && b.bill_id), sid).first(); if (!bill) return bad('Bill not found', 404);
    if (!(r2(bill.due) > 0)) return bad('This bill has no due amount');
    if (!bill.party_id) return bad('EMI needs a customer on the bill');
    const months = Math.round(Number(b && b.months)); if (!(months >= 1 && months <= 36)) return bad('EMI months must be 1 to 36');
    const ex = await DB.prepare(`SELECT * FROM emi_plans WHERE bill_id=? AND shop_id=? AND status='active'`).bind(bill.id, sid).first();
    if (ex) return json({ ok: true, existing: true, id: ex.id, monthly: emiMonthly(ex.total, ex.months, 0), months: ex.months, total: ex.total, next_due_at: ex.next_due_at });
    const total = r2(bill.due), nextDue = now() + 30 * 86400e3, monthly = emiMonthly(total, months, 0);
    const id = (await DB.prepare(`INSERT INTO emi_plans (shop_id, party_id, bill_id, total, months, paid, next_due_at, status, created_at) VALUES (?, ?, ?, ?, ?, 0, ?, 'active', ?)`).bind(sid, bill.party_id, bill.id, total, months, nextDue, now()).run()).meta.last_row_id;
    await DB.prepare(`UPDATE bills SET emi_json=? WHERE id=?`).bind(JSON.stringify({ id, monthly, months }), bill.id).run();
    await audit(DB, ses, 'emi', 'create', 'emi:' + id, `EMI ${rs(total)} in ${months} months (Bill #${bill.no})`);
    return json({ ok: true, id, monthly, months, total, next_due_at: nextDue });
  }
  if ((m = P(/^\/api\/app\/emi\/(\d+)\/pay$/)) && method === 'POST') {
    const e = await DB.prepare(`SELECT * FROM emi_plans WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).first(); if (!e) return bad('EMI plan not found', 404);
    const amt = money(b && b.amount) || emiMonthly(e.total, e.months, 0);
    const paid = r2(e.paid + amt); const done = paid >= e.total - 0.001;
    await DB.batch([DB.prepare(`INSERT INTO emi_payments (shop_id, emi_id, amount, at) VALUES (?, ?, ?, ?)`).bind(sid, e.id, amt, now()),
      DB.prepare(`UPDATE emi_plans SET paid=?, status=?, next_due_at=? WHERE id=?`).bind(paid, done ? 'done' : 'active', done ? e.next_due_at : now() + 30 * 86400e3, e.id)]);
    if (e.party_id) await partyPay(DB, sid, { party_id: e.party_id, amount: amt, note: 'EMI payment' }).catch(() => {});
    return json({ ok: true, paid, remaining: r2(Math.max(0, e.total - paid)), done });
  }
  // ---- gift cards / wallet / lucky draw
  if (path === '/api/app/giftcards' && method === 'GET') return json({ ok: true, cards: (await DB.prepare(`SELECT * FROM gift_cards WHERE shop_id=? ORDER BY id DESC LIMIT 100`).bind(sid).all()).results });
  if (path === '/api/app/giftcards' && method === 'POST') {
    const amount = money(b && b.amount); if (!(amount > 0)) return bad('Write the amount');
    const code = 'GC' + randHex(4).toUpperCase();
    const id = (await DB.prepare(`INSERT INTO gift_cards (shop_id, code, amount, balance, buyer_phone, receiver_phone, message, hide_sender, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(sid, code, amount, amount, cleanPhone(b.buyer_phone || '') || null, cleanPhone(b.receiver_phone || '') || null, str(b.message, 200), b.hide_sender ? 1 : 0, /^\d{4}-\d{2}-\d{2}$/.test(String(b.expires || '')) ? Date.parse(b.expires + 'T00:00:00Z') - IST + 86400e3 : null, now()).run()).meta.last_row_id;
    return json({ ok: true, id, code });
  }
  if (path === '/api/app/wallets' && method === 'GET') return json({ ok: true, wallets: (await DB.prepare(`SELECT * FROM wallets WHERE shop_id=? ORDER BY balance DESC LIMIT 100`).bind(sid).all()).results });
  if (path === '/api/app/wallets/topup' && method === 'POST') { const r = await walletMove(DB, sid, b && b.phone, b && b.name, Math.max(0, money(b && b.amount) || 0), 'topup', null, 'Owner top-up'); return r.ok ? json(r) : bad(r.error); }
  if (path === '/api/app/luckydraw' && method === 'POST') {
    const from = dayStart(now()) - 30 * 86400e3;
    const entrants = (await DB.prepare(`SELECT DISTINCT phone, name FROM orders WHERE shop_id=? AND created_at>=? AND phone<>'' AND status<>'cancelled'`).bind(sid, from).all()).results;
    if (!entrants.length) return bad('No customers in the last 30 days');
    const winner = entrants[Math.floor(Math.random() * entrants.length)];
    const prize = Math.max(0, Math.round(Number(b && b.prize_coins) || 100));
    await coinMoveByPhone(DB, sid, winner.phone, winner.name, prize, 'lucky', 'luckydraw', 'Lucky Draw winner');
    await notify(DB, sid, 'customer', 'You won the Lucky Draw!', `You won ${prize} Bcoin. Congratulations!`, 'lucky', 'luckydraw', null, winner.phone);
    return json({ ok: true, winner, prize_coins: prize, entrants: entrants.length });
  }
  // ---- reports v2
  if (path === '/api/app/reports/charts' && method === 'GET') { const days = Math.min(90, Math.max(7, Number(url.searchParams.get('days')) || 7)); return json({ ok: true, daily: await dailySales(DB, sid, days) }); }
  if (path === '/api/app/reports/product-profit' && method === 'GET') { const hr = historyRange({ range: url.searchParams.get('range') || 'month' }, now()); return json({ ok: true, items: await productProfit(DB, sid, hr.from, hr.to) }); }
  if (path === '/api/app/reports/peak' && method === 'GET') { const hr = historyRange({ range: url.searchParams.get('range') || 'month' }, now()); return json({ ok: true, ...(await peakHours(DB, sid, hr.from, hr.to)) }); }
  if (path === '/api/app/reports/compare' && method === 'GET') { // Sale Compare (Step 17): this period vs the one before
    const days = Math.min(365, Math.max(1, Number(url.searchParams.get('days')) || 7)); const to = dayStart(now()) + 86400e3; const from = to - days * 86400e3;
    const cur = await report(DB, sid, from, to); const prev = await report(DB, sid, from - days * 86400e3, from);
    const pct = (a, b2) => b2 > 0 ? r2((a - b2) / b2 * 100) : (a > 0 ? 100 : 0);
    return json({ ok: true, days, current: { sales: cur.sales, profit: cur.net_profit, bills: cur.counter.bills, orders: cur.online.orders }, previous: { sales: prev.sales, profit: prev.net_profit, bills: prev.counter.bills, orders: prev.online.orders }, change: { sales_pct: pct(cur.sales, prev.sales), profit_pct: pct(cur.net_profit, prev.net_profit) } });
  }
  if (path === '/api/app/reports/tax' && method === 'GET') {
    const hr = historyRange({ range: url.searchParams.get('range') || 'month' }, now());
    const rows = (await DB.prepare(`SELECT tax_json, total FROM bills WHERE shop_id=? AND status='ok' AND deleted_at IS NULL AND tax_json IS NOT NULL AND created_at>=? AND created_at<?`).bind(sid, hr.from, hr.to).all()).results;
    let taxable = 0, tax = 0, cgst = 0, sgst = 0; for (const r of rows) { try { const t = JSON.parse(r.tax_json); taxable += t.taxable || 0; tax += t.tax || 0; cgst += t.cgst || 0; sgst += t.sgst || 0; } catch (_) {} }
    return json({ ok: true, bills: rows.length, taxable: r2(taxable), tax: r2(tax), cgst: r2(cgst), sgst: r2(sgst), gstin: settings.gstin || '' });
  }
  if (path === '/api/app/reports/health' && method === 'GET') {
    const low = await lowStock(DB, sid); const dead = await deadStock(DB, sid, 60); const dues = await dueTotals(DB, sid);
    const pending = await DB.prepare(`SELECT COUNT(*) c FROM orders WHERE shop_id=? AND status='placed'`).bind(sid).first();
    const exp = await expiryLists(DB, sid);
    const week = await report(DB, sid, dayStart(now()) - 6 * 86400e3, dayStart(now()) + 86400e3); const prevWeek = await report(DB, sid, dayStart(now()) - 13 * 86400e3, dayStart(now()) - 6 * 86400e3);
    const trend = prevWeek.sales > 0 ? r2((week.sales - prevWeek.sales) / prevWeek.sales * 100) : 0;
    return json({ ok: true, ...shopHealthScore({ low_stock: low.length, dead_stock: dead.count, old_dues: dues.collect, pending_orders: pending.c, sales_trend_pct: trend, expiring: exp.expiring_soon.length }), week_sales: week.sales, trend_pct: trend });
  }
  if (path === '/api/app/reports/cashflow' && method === 'GET') {
    const daily = await dailySales(DB, sid, 30); const dues = await dueTotals(DB, sid);
    const exp30 = await DB.prepare(`SELECT COALESCE(SUM(amount), 0) e FROM expenses WHERE shop_id=? AND at>=?`).bind(sid, now() - 30 * 86400e3).first();
    return json({ ok: true, ...cashFlowForecast(daily.map((d) => d.sales), dues.collect, exp30.e) });
  }
  if (path === '/api/app/reports/demand' && method === 'GET') { // Demand Map (Step 22): orders by PIN area
    const rows = (await DB.prepare(`SELECT SUBSTR(pin, 1, 3) area, COUNT(*) orders, ROUND(SUM(total), 2) amount FROM orders WHERE shop_id=? AND status<>'cancelled' GROUP BY area ORDER BY orders DESC LIMIT 30`).bind(sid).all()).results;
    return json({ ok: true, areas: rows });
  }
  if (path === '/api/app/reports/top-customers' && method === 'GET') { const hr = historyRange({ range: url.searchParams.get('range') || 'month' }, now()); return json({ ok: true, customers: await topCustomers(DB, sid, hr.from, hr.to) }); }
  if (path === '/api/app/reports/category-stock' && method === 'GET') return json({ ok: true, categories: await categoryStock(DB, sid) });
  if (path === '/api/app/reports/trend' && method === 'GET') { // Trend Product (Step 25): rising sellers
    const t = now();
    const rows = (await DB.prepare(`SELECT name, SUM(CASE WHEN created_at>=? THEN qty ELSE 0 END) recent, SUM(CASE WHEN created_at<? THEN qty ELSE 0 END) before FROM (
      SELECT i.name, i.qty, b.created_at FROM bill_items i JOIN bills b ON b.id=i.bill_id WHERE b.shop_id=? AND b.status='ok' AND b.created_at>=?
      UNION ALL SELECT i.name, i.qty, o.confirmed_at FROM order_items i JOIN orders o ON o.id=i.order_id WHERE o.shop_id=? AND o.stock_applied=1 AND o.confirmed_at>=?) GROUP BY name ORDER BY recent DESC LIMIT 30`).bind(t - 7 * 86400e3, t - 7 * 86400e3, sid, t - 21 * 86400e3, sid, t - 21 * 86400e3).all()).results;
    return json({ ok: true, items: rows.map((r) => ({ ...r, trend: r.recent > r.before ? 'rising' : r.recent < r.before ? 'falling' : 'steady' })) });
  }
  if (path === '/api/app/reports/staff-work' && method === 'GET') { // Staff Work Report (Step 41)
    const hr = historyRange({ range: url.searchParams.get('range') || 'month' }, now()); if (!hr.ok) return bad(hr.error);
    const rows = (await DB.prepare(`SELECT b.staff_id, COALESCE(st.name, 'Owner') name, COUNT(*) bills, ROUND(SUM(b.total), 2) sales FROM bills b LEFT JOIN staff st ON st.id=b.staff_id WHERE b.shop_id=? AND b.status='ok' AND b.deleted_at IS NULL AND b.created_at>=? AND b.created_at<? GROUP BY b.staff_id ORDER BY sales DESC`).bind(sid, hr.from, hr.to).all()).results;
    return json({ ok: true, staff: rows });
  }
  if (path === '/api/app/price-alerts' && method === 'GET') {
    const price = (await DB.prepare(`SELECT pa.*, p.name product_name, p.sell_price FROM price_alerts pa LEFT JOIN products p ON p.id=pa.product_id WHERE pa.shop_id=? AND pa.active=1 ORDER BY pa.id DESC LIMIT 100`).bind(sid).all()).results;
    const stock = (await DB.prepare(`SELECT sa.*, p.name product_name, p.stock FROM stock_alerts sa LEFT JOIN products p ON p.id=sa.product_id WHERE sa.shop_id=? AND sa.active=1 ORDER BY sa.id DESC LIMIT 100`).bind(sid).all()).results;
    return json({ ok: true, price_alerts: price, stock_alerts: stock });
  }
  if (path === '/api/app/reports/prediction' && method === 'GET') { // AI Sales Prediction (Step 21) with template math
    const daily = await dailySales(DB, sid, 30);
    const pred = pricePrediction(daily.map((d) => ({ price: d.sales, at: Date.parse(d.day + 'T00:00:00Z') })));
    const avg = daily.length ? r2(daily.reduce((a, d) => a + d.sales, 0) / daily.length) : 0;
    const ai = await aiText(env, `A small Indian shop's daily sales for 30 days: ${daily.map((d) => d.sales).join(', ')}. In 2 short lines, predict next week's sales and give one practical tip.`, `Average daily sale is ${rs(avg)}. ${pred.ok ? pred.note + '.' : ''} Keep best sellers in stock and run a weekend offer.`);
    return json({ ok: true, avg_day: avg, prediction: pred, advice: ai.text, ai_used: ai.ai });
  }
  if (path === '/api/app/reports/festival-plan' && method === 'GET') { // Festival Stock Plan (Step 22)
    const top = await productProfit(DB, sid, now() - 60 * 86400e3, now());
    const plan = top.slice(0, 15).map((x) => ({ name: x.name, sold60: x.qty, suggested_stock: Math.ceil(x.qty * 1.5) }));
    return json({ ok: true, plan, note: 'Suggested festival stock = last 60 days sales × 1.5 for your top sellers.' });
  }
  if (path === '/api/app/reports/smart-shelf' && method === 'GET') { // Smart Shelf (Step 21): what to keep at eye level
    const rows = await productProfit(DB, sid, now() - 30 * 86400e3, now());
    return json({ ok: true, eye_level: rows.slice(0, 8).map((r) => ({ name: r.name, reason: `Sold ${r.qty} pcs, profit ${rs(r.profit)}` })), note: 'Keep these at eye level near the counter — they sell fast and earn well.' });
  }
  if (path === '/api/app/reports/price-war' && method === 'GET') { // Price War Alert (Step 21): market posts cheaper than your price
    const rows = (await DB.prepare(`SELECT m.product_name, m.price market_price, p.name, p.sell_price FROM market_posts m JOIN products p ON p.shop_id=? AND LOWER(p.name)=LOWER(m.product_name) WHERE m.shop_id<>? AND m.price<p.sell_price LIMIT 30`).bind(sid, sid).all()).results;
    return json({ ok: true, alerts: rows });
  }
  if (path === '/api/app/reports/crowd' && method === 'GET') {
    let live = 0; try { const map = JSON.parse((await DB.prepare(`SELECT v FROM shop_settings WHERE shop_id=? AND k='live_sessions'`).bind(sid).first() || {}).v || '{}'); const t = now(); live = Object.values(map).filter((x) => t - x < 5 * 60e3).length; } catch (_) {}
    const lastHour = await DB.prepare(`SELECT COUNT(*) c FROM orders WHERE shop_id=? AND created_at>=?`).bind(sid, now() - 3600e3).first();
    return json({ ok: true, live_customers: live, orders_last_hour: lastHour.c, meter: live >= 10 ? 'Busy' : live >= 4 ? 'Active' : 'Quiet' });
  }
  if (path === '/api/app/reports/mood-offer' && method === 'GET') { // Mood Offer (Step 21): time-of-day offer idea
    const h = new Date(now() + IST).getUTCHours();
    const mood = h < 11 ? { title: 'Morning Fresh Offer', text: 'Start the day with fresh stock — morning discount on daily needs!' } : h < 16 ? { title: 'Afternoon Saver', text: 'Beat the afternoon heat with cool deals!' } : h < 21 ? { title: 'Evening Family Offer', text: 'Evening shopping time — family combo offers live now!' } : { title: 'Night Owl Deals', text: 'Late-night order? Extra Bcoin on tonight\'s orders!' };
    return json({ ok: true, ...mood });
  }
  // ---- targets / deposits / insurance / licenses
  if (path === '/api/app/targets' && method === 'GET') {
    const month = monthOk(url.searchParams.get('month'));
    const row = await DB.prepare(`SELECT * FROM targets WHERE shop_id=? AND month=?`).bind(sid, month).first();
    const from = Date.parse(month + '-01T00:00:00Z') - IST;
    const R = await report(DB, sid, from, now());
    const staffRows = (await DB.prepare(`SELECT s.id, s.name, s.target, (SELECT COALESCE(SUM(total), 0) FROM bills WHERE shop_id=? AND staff_id=s.id AND status='ok' AND created_at>=?) sold FROM staff s WHERE s.shop_id=? AND s.active=1`).bind(sid, from, sid).all()).results;
    return json({ ok: true, month, target: row ? row.target_amount : (Number(settings.monthly_target) || 0), achieved: R.sales, staff: staffRows });
  }
  if (path === '/api/app/targets' && method === 'POST') { const month = monthOk(b && b.month); await DB.prepare(`INSERT INTO targets (shop_id, month, target_amount) VALUES (?, ?, ?) ON CONFLICT(shop_id, month) DO UPDATE SET target_amount=excluded.target_amount`).bind(sid, month, Math.max(0, money(b.target) || 0)).run(); return json({ ok: true }); }
  if (path === '/api/app/deposits' && method === 'GET') return json({ ok: true, deposits: (await DB.prepare(`SELECT * FROM bank_deposits WHERE shop_id=? ORDER BY at DESC LIMIT 100`).bind(sid).all()).results });
  if (path === '/api/app/deposits' && method === 'POST') { const amt = money(b && b.amount); if (!(amt > 0)) return bad('Write the amount'); const id = (await DB.prepare(`INSERT INTO bank_deposits (shop_id, amount, bank, ref, at) VALUES (?, ?, ?, ?, ?)`).bind(sid, amt, str(b.bank, 60), str(b.ref, 60), now()).run()).meta.last_row_id; return json({ ok: true, id }); }
  if (path === '/api/app/records' && method === 'GET') return json({ ok: true, insurance: (await DB.prepare(`SELECT * FROM insurance_records WHERE shop_id=? ORDER BY renew_at`).bind(sid).all()).results, licenses: (await DB.prepare(`SELECT * FROM trade_licenses WHERE shop_id=? ORDER BY expires_at`).bind(sid).all()).results });
  if (path === '/api/app/records/insurance' && method === 'POST') { const id = (await DB.prepare(`INSERT INTO insurance_records (shop_id, name, provider, policy_no, premium, renew_at, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).bind(sid, str(b && b.name, 80), str(b && b.provider, 60), str(b && b.policy_no, 40), money(b && b.premium) || null, /^\d{4}-\d{2}-\d{2}$/.test(String(b && b.renew || '')) ? Date.parse(b.renew + 'T00:00:00Z') - IST : null, str(b && b.note, 200), now()).run()).meta.last_row_id; return json({ ok: true, id }); }
  if (path === '/api/app/records/license' && method === 'POST') { const id = (await DB.prepare(`INSERT INTO trade_licenses (shop_id, name, license_no, expires_at, note, created_at) VALUES (?, ?, ?, ?, ?, ?)`).bind(sid, str(b && b.name, 80), str(b && b.license_no, 40), /^\d{4}-\d{2}-\d{2}$/.test(String(b && b.expires || '')) ? Date.parse(b.expires + 'T00:00:00Z') - IST : null, str(b && b.note, 200), now()).run()).meta.last_row_id; return json({ ok: true, id }); }
  // ---- staff v2 (documents, ID card, targets, commission, leave, overtime, incentive, attendance photo/location, fingerprint flag)
  if ((m = P(/^\/api\/app\/staff\/(\d+)\/extra$/)) && method === 'PUT') {
    const s = await DB.prepare(`SELECT * FROM staff WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).first(); if (!s) return bad('Staff not found', 404);
    await DB.prepare(`UPDATE staff SET target=?, commission_pct=?, incentive=?, leave_days=?, overtime_hours=?, salary_date=?, id_card_no=?, doc_json=?, fingerprint_on=? WHERE id=? AND shop_id=?`)
      .bind(Math.max(0, money(b.target ?? s.target) || 0), Math.min(50, Math.max(0, Number(b.commission_pct ?? s.commission_pct) || 0)), Math.max(0, money(b.incentive ?? s.incentive) || 0), Math.max(0, Math.round(Number(b.leave_days ?? s.leave_days) || 0)), Math.max(0, Number(b.overtime_hours ?? s.overtime_hours) || 0), Math.min(28, Math.max(0, Math.round(Number(b.salary_date ?? s.salary_date) || 0))), str(b.id_card_no ?? s.id_card_no, 30) || ('DK-' + s.id), b.doc_json !== undefined ? JSON.stringify(b.doc_json).slice(0, 2000) : s.doc_json, b.fingerprint_on !== undefined ? (b.fingerprint_on ? 1 : 0) : (s.fingerprint_on || 0), s.id, sid).run();
    return json({ ok: true });
  }
  if ((m = P(/^\/api\/app\/staff\/(\d+)\/pin$/)) && method === 'POST') { const st = await DB.prepare(`SELECT doc_json FROM staff WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).first(); if (!st) return bad('Staff not found', 404); const salt = randHex(8); await DB.prepare(`UPDATE staff SET pin_hash=?, photo_id=COALESCE(?, photo_id) WHERE id=? AND shop_id=?`).bind(await hashPw(String(b && b.pin || ''), salt), Number(b && b.photo_id) || null, Number(m[0]), sid).run(); const dj = safeJson(st.doc_json, {}); dj.salt = salt; await DB.prepare(`UPDATE staff SET doc_json=? WHERE id=? AND shop_id=?`).bind(JSON.stringify(dj), Number(m[0]), sid).run(); return json({ ok: true }); }
  if (path === '/api/app/staff/attendance-v2' && method === 'POST') {
    const s = await DB.prepare(`SELECT * FROM staff WHERE id=? AND shop_id=? AND active=1`).bind(Number(b && b.staff_id), sid).first(); if (!s) return bad('Staff not found', 404);
    const day = dayOf(now());
    const ex = await DB.prepare(`SELECT * FROM attendance WHERE shop_id=? AND staff_id=? AND day=?`).bind(sid, s.id, day).first();
    if (ex && ex.present && !ex.out_at) { await DB.prepare(`UPDATE attendance SET out_at=? WHERE id=?`).bind(now(), ex.id).run(); return json({ ok: true, action: 'out' }); }
    if (ex) await DB.prepare(`UPDATE attendance SET present=1, in_at=?, photo_id=?, lat=?, lng=? WHERE id=?`).bind(now(), Number(b.photo_id) || null, Number(b.lat) || null, Number(b.lng) || null, ex.id).run();
    else await DB.prepare(`INSERT INTO attendance (shop_id, staff_id, day, present, in_at, photo_id, lat, lng) VALUES (?, ?, ?, 1, ?, ?, ?, ?)`).bind(sid, s.id, day, now(), Number(b.photo_id) || null, Number(b.lat) || null, Number(b.lng) || null).run();
    if (b.login_photo) await DB.prepare(`UPDATE staff SET login_photo=? WHERE id=?`).bind(Number(b.login_photo), s.id).run();
    return json({ ok: true, action: 'in' });
  }
  if (path === '/api/app/staff/commission' && method === 'GET') {
    const month = monthOk(url.searchParams.get('month')); const from = Date.parse(month + '-01T00:00:00Z') - IST;
    const rows = (await DB.prepare(`SELECT s.id, s.name, s.commission_pct, s.target, s.incentive, (SELECT COALESCE(SUM(total), 0) FROM bills WHERE shop_id=? AND staff_id=s.id AND status='ok' AND created_at>=?) sold, (SELECT COUNT(*) FROM bills WHERE shop_id=? AND staff_id=s.id AND status='ok' AND created_at>=?) bills FROM staff s WHERE s.shop_id=? AND s.active=1`).bind(sid, from, sid, from, sid).all()).results;
    return json({ ok: true, month, staff: rows.map((r) => ({ ...r, commission: r2(r.sold * (r.commission_pct || 0) / 100), target_pct: r.target > 0 ? Math.min(100, r2(r.sold / r.target * 100)) : null })) });
  }
  // ---- market (shop-to-shop), services, rentals, subscriptions
  if (path === '/api/app/market' && method === 'GET') return json({ ok: true, posts: (await DB.prepare(`SELECT m.*, s.name shop_name, s.slug FROM market_posts m JOIN shops s ON s.id=m.shop_id WHERE m.active=1 ORDER BY m.id DESC LIMIT 100`).bind().all()).results, mine: (await DB.prepare(`SELECT * FROM market_posts WHERE shop_id=? ORDER BY id DESC`).bind(sid).all()).results });
  if (path === '/api/app/market' && method === 'POST') { const id = (await DB.prepare(`INSERT INTO market_posts (shop_id, product_name, price, qty, note, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)`).bind(sid, str(b && b.product_name, 100), money(b && b.price) || 0, Math.max(0, Math.round(Number(b && b.qty) || 0)), str(b && b.note, 200), now()).run()).meta.last_row_id; return json({ ok: true, id }); }
  if ((m = P(/^\/api\/app\/market\/(\d+)$/)) && method === 'DELETE') { await DB.prepare(`UPDATE market_posts SET active=0 WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).run(); return json({ ok: true }); }
  if (path === '/api/app/services' && method === 'GET') return json({ ok: true, bookings: (await DB.prepare(`SELECT * FROM service_bookings WHERE shop_id=? ORDER BY id DESC LIMIT 100`).bind(sid).all()).results });
  if (path === '/api/app/services' && method === 'POST') { const id = (await DB.prepare(`INSERT INTO service_bookings (shop_id, service, name, phone, date, time_slot, note, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'booked', ?)`).bind(sid, str(b && b.service, 80), str(b && b.name, 60), cleanPhone(b && b.phone) || null, str(b && b.date, 20), str(b && b.time_slot, 30), str(b && b.note, 200), now()).run()).meta.last_row_id; return json({ ok: true, id }); }
  if ((m = P(/^\/api\/app\/services\/(\d+)$/)) && method === 'PUT') { await DB.prepare(`UPDATE service_bookings SET status=? WHERE id=? AND shop_id=?`).bind(['booked', 'done', 'cancelled'].includes(b.status) ? b.status : 'booked', Number(m[0]), sid).run(); return json({ ok: true }); }
  if (path === '/api/app/rentals' && method === 'GET') return json({ ok: true, rentals: (await DB.prepare(`SELECT r.*, p.name pname FROM rentals r LEFT JOIN products p ON p.id=r.product_id WHERE r.shop_id=? ORDER BY r.due_at LIMIT 100`).bind(sid).all()).results });
  if ((m = P(/^\/api\/app\/rentals\/(\d+)\/return$/)) && method === 'POST') { await DB.prepare(`UPDATE rentals SET status='returned', returned_at=? WHERE id=? AND shop_id=?`).bind(now(), Number(m[0]), sid).run(); return json({ ok: true }); }
  if (path === '/api/app/subscriptions' && method === 'GET') return json({ ok: true, subscriptions: (await DB.prepare(`SELECT * FROM subscriptions WHERE shop_id=? ORDER BY next_at LIMIT 100`).bind(sid).all()).results });
  if ((m = P(/^\/api\/app\/subscriptions\/(\d+)\/order$/)) && method === 'POST') {
    const s = await DB.prepare(`SELECT * FROM subscriptions WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).first(); if (!s) return bad('Subscription not found', 404);
    let items = []; try { items = JSON.parse(s.items_json || '[]'); } catch (_) {}
    const addr = s.customer_id ? await DB.prepare(`SELECT * FROM customer_addresses WHERE customer_id=? ORDER BY is_default DESC LIMIT 1`).bind(s.customer_id).first() : null;
    const r = await placeOrderV2(env, ses.shop, settings, { name: s.name, phone: s.phone, address: addr ? addr.address : 'Shop pickup', pin: addr ? addr.pin : '700001', city: addr ? addr.city : '', state: addr ? addr.state : '', method: 'cod', items: items.map((x) => ({ id: x.product_id, variant_id: x.variant_id, qty: x.qty })) }, {});
    if (!r.ok) return bad(r.error);
    await DB.prepare(`UPDATE subscriptions SET next_at=? WHERE id=?`).bind(now() + s.every_days * 86400e3, s.id).run();
    return json({ ok: true, order: r });
  }
  if ((m = P(/^\/api\/app\/subscriptions\/(\d+)$/)) && method === 'DELETE') { await DB.prepare(`UPDATE subscriptions SET active=0 WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).run(); return json({ ok: true }); }
  // ---- AI tools (free tier + fallback)
  if (path === '/api/app/ai/description' && method === 'POST') {
    const p = b && b.product_id ? await getProduct(DB, sid, b.product_id) : null;
    const name = p ? p.name : str(b && b.name, 100); if (!name) return bad('Write the product name');
    const fallback = aiDescriptionTemplate({ name, category: p ? p.category : str(b && b.category, 40), sell_price: p ? p.sell_price : money(b && b.price), mrp: p ? p.mrp : null });
    const r = await aiText(env, `Write a short, attractive product description (3-4 lines) for an Indian online shop product: ${name}. Price ${p ? rs(p.sell_price) : ''}. Mention quality, use, and Cash on Delivery. Simple English.`, fallback);
    return json({ ok: true, description: r.text, ai_used: r.ai });
  }
  if (path === '/api/app/ai/tags' && method === 'POST') {
    const name = str(b && b.name, 100); if (!name) return bad('Write the product name');
    const r = await aiText(env, `Give 8 short search tags (comma separated, lowercase) for this product: ${name}`, aiTagsTemplate(name, b && b.category));
    return json({ ok: true, tags: r.text.replace(/\n/g, ', ').slice(0, 200), ai_used: r.ai });
  }
  if (path === '/api/app/ai/reply' && method === 'POST') {
    const q = str(b && b.question, 300); if (!q) return bad('Write the customer question');
    const p = b && b.product_id ? await getProduct(DB, sid, b.product_id) : null;
    const kind = /(price|dam|rate)/i.test(q) ? 'price' : /(stock|available)/i.test(q) ? 'stock' : /(deliver|time)/i.test(q) ? 'delivery' : /(return|refund)/i.test(q) ? 'return' : 'general';
    const fallback = aiReplyTemplate(kind, { price: p ? p.sell_price : 0, in_stock: p ? p.stock > 0 : true, days: settings.delivery_eta_days, return_on: String(settings.return_on) !== '0', });
    const r = await aiText(env, `A customer of ${ses.shop.name} asked: "${q}". ${p ? `Product: ${p.name}, price ${rs(p.sell_price)}, stock ${p.stock}.` : ''} Write a short polite reply in simple English (2-3 lines).`, fallback);
    return json({ ok: true, reply: r.text, ai_used: r.ai });
  }
  if (path === '/api/app/ai/banner' && method === 'POST') {
    const offer = str(b && b.offer, 120) || 'Special offer';
    const r = await aiText(env, `Write a catchy banner headline and one short line for this shop offer: ${offer}. Format: HEADLINE | line`, `${aiBannerTextTemplate({ title: offer }).title} | ${aiBannerTextTemplate({}).text}`);
    const parts = r.text.split('|').map((x) => x.trim());
    return json({ ok: true, title: parts[0] || offer, text: parts[1] || '', ai_used: r.ai });
  }
  if (path === '/api/app/ai/social-post' && method === 'POST') { // Auto Social Post draft (Step 21): ready text + share links
    const p = b && b.product_id ? await getProduct(DB, sid, b.product_id) : null; if (!p) return bad('Pick a product');
    const link = `${url.origin}/s/${ses.shop.slug}/p/${p.id}`;
    const fallback = `${p.name} — only ${rs(p.sell_price)}${p.mrp && p.mrp > p.sell_price ? ` (MRP ${rs(p.mrp)})` : ''}! Order now: ${link}`;
    const r = await aiText(env, `Write a short social media post (2 lines + 3 hashtags) for: ${p.name}, price ${rs(p.sell_price)}, shop ${ses.shop.name}.`, fallback);
    const text = r.text + '\n' + link;
    const id = (await DB.prepare(`INSERT INTO social_posts (shop_id, platform, text, link, status, at) VALUES (?, ?, ?, ?, 'draft', ?)`).bind(sid, str(b.platform, 30) || 'whatsapp', text, link, now()).run()).meta.last_row_id;
    return json({ ok: true, id, text, share: { whatsapp: `https://wa.me/?text=${encodeURIComponent(text)}`, telegram: `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(r.text)}`, facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}` }, ai_used: r.ai });
  }
  // ---- bulk price change / price round / bulk barcode helpers
  if (path === '/api/app/items/bulk-price' && method === 'POST') {
    const pct = Number(b && b.pct); if (!Number.isFinite(pct) || pct === 0) return bad('Write the percent change');
    const mode = ['9', '5', '0', ''].includes(String(b.round || '')) ? String(b.round || '') : '';
    const rows = (await DB.prepare(`SELECT id, sell_price, mrp FROM products WHERE shop_id=? AND deleted=0 ${b.category ? 'AND category=?' : ''}`).bind(...(b.category ? [sid, b.category] : [sid])).all()).results;
    let n = 0;
    for (const r of rows) { const price = roundPrice(r.sell_price * (1 + pct / 100), mode); if (price > 0 && price !== r.sell_price) { await DB.prepare(`UPDATE products SET sell_price=?, updated_at=? WHERE id=?`).bind(price, now(), r.id).run(); await recordPrice(DB, sid, r.id, price, r.mrp); n++; } }
    await audit(DB, ses, 'item', 'bulk-price', null, `Prices changed ${pct}% on ${n} items`);
    return json({ ok: true, changed: n });
  }
  if (path === '/api/app/items/deadstock-discount' && method === 'POST') { // one-tap: put a dead-stock item on a 14-day sale (sales event, price itself unchanged)
    const p = await getProduct(DB, sid, b && b.product_id); if (!p) return bad('Item not found');
    const st = await shopSettings(DB, { id: sid, name: '', slug: '' });
    const pct = Math.min(90, Math.max(1, Number(b && b.pct) || Number(st.dead_off_pct) || 15));
    const t = now();
    const id = (await DB.prepare(`INSERT INTO sales_events (shop_id, name, kind, value, scope, scope_ref, starts_at, ends_at, active, created_at) VALUES (?, ?, 'percent', ?, 'product', ?, ?, ?, 1, ?)`).bind(sid, 'Clearance: ' + p.name, pct, String(p.id), t, t + 14 * 86400e3, t).run()).meta.last_row_id;
    await audit(DB, ses, 'item', 'deadstock-discount', p.id, `${p.name} on ${pct}% clearance sale for 14 days`);
    return json({ ok: true, id, pct });
  }
  if (path === '/api/app/abandoned-carts' && method === 'GET') { // prepared WhatsApp list (owner taps Send; nothing auto-sends)
    const rows = (await DB.prepare(`SELECT * FROM saved_carts WHERE shop_id=? ORDER BY updated_at DESC LIMIT 50`).bind(sid).all()).results;
    const carts = [];
    for (const r of rows) { let items = []; try { items = JSON.parse(r.items_json || '[]'); } catch (_) {} const named = []; let total = 0;
      for (const it of items.slice(0, 10)) { const p = await getProduct(DB, sid, it.id || it.product_id); if (p) { named.push(p.name + ' × ' + (it.qty || 1)); total += p.sell_price * (it.qty || 1); } }
      if (named.length) carts.push({ id: r.id, phone: r.phone || '', items: named, total: r2(total), updated_at: r.updated_at, reminded: !!r.notified_at }); }
    return json({ ok: true, carts });
  }
  if (path === '/api/app/items/deadstock-sale' && method === 'POST') { // Dead Stock Sale Post (Step 63)
    const dead = await deadStock(DB, sid, 60); let n = 0; const posts = [];
    for (const p of dead.items.slice(0, 20)) { const s = deadStockSalePrice(p.buy_price, p.sell_price, p.days_idle); if (s.off_pct > 0) { await DB.prepare(`UPDATE products SET sell_price=?, updated_at=? WHERE id=?`).bind(s.price, now(), p.id).run(); await recordPrice(DB, sid, p.id, s.price, null); posts.push({ name: p.name, was: p.sell_price, now: s.price, off: s.off_pct }); n++; } }
    return json({ ok: true, discounted: n, posts });
  }
  if (path === '/api/app/items/price-test' && method === 'POST') {
    const p = await getProduct(DB, sid, b && b.product_id); if (!p) return bad('Item not found');
    const id = (await DB.prepare(`INSERT INTO price_tests (shop_id, product_id, price_a, price_b, active, created_at) VALUES (?, ?, ?, ?, 1, ?)`).bind(sid, p.id, money(b.price_a) || p.sell_price, money(b.price_b) || p.sell_price, now()).run()).meta.last_row_id;
    return json({ ok: true, id });
  }
  if (path === '/api/app/items/price-tests' && method === 'GET') return json({ ok: true, tests: (await DB.prepare(`SELECT t.*, p.name pname FROM price_tests t JOIN products p ON p.id=t.product_id WHERE t.shop_id=? ORDER BY t.id DESC LIMIT 30`).bind(sid).all()).results });
  if ((m = P(/^\/api\/app\/items\/price-test\/(\d+)\/stop$/)) && method === 'POST') { await DB.prepare(`UPDATE price_tests SET active=0 WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).run(); return json({ ok: true }); }
  if (path === '/api/app/items/import-link' && method === 'POST') { // Product Import Link (Step 29): read a product page's title/price
    const link = String((b && b.url) || ''); if (!/^https:\/\//.test(link)) return bad('Paste a product link (https)');
    try {
      const r = await io.fetch(link, { headers: { 'user-agent': 'Mozilla/5.0 DokanlyImporter' } }); const htmlText = (await r.text()).slice(0, 200000);
      const title = (htmlText.match(/<title[^>]*>([^<]{2,120})<\/title>/i) || [])[1] || '';
      const priceM = htmlText.match(/"price"\s*:\s*"?([0-9][0-9,]*\.?[0-9]*)"?/i) || htmlText.match(/₹\s*([0-9][0-9,]*)/);
      const img = (htmlText.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i) || [])[1] || '';
      return json({ ok: true, name: title.replace(/\s+/g, ' ').trim().slice(0, 100), price: priceM ? Number(String(priceM[1]).replace(/,/g, '')) : null, image: img });
    } catch (_) { return bad('Could not read that link. Add the product manually.'); }
  }
  // ---- webhooks / email campaigns / sms queue (WhatsApp links)
  if (path === '/api/app/webhooks' && method === 'GET') return json({ ok: true, webhooks: (await DB.prepare(`SELECT * FROM webhooks WHERE shop_id=? ORDER BY id DESC`).bind(sid).all()).results });
  if (path === '/api/app/webhooks' && method === 'POST') { const u = String((b && b.url) || ''); if (!/^https:\/\//.test(u)) return bad('Webhook URL must start with https://'); const id = (await DB.prepare(`INSERT INTO webhooks (shop_id, url, events, active, created_at) VALUES (?, ?, ?, 1, ?)`).bind(sid, u.slice(0, 300), str(b.events, 100) || 'order.placed,payment.approved', now()).run()).meta.last_row_id; return json({ ok: true, id }); }
  if ((m = P(/^\/api\/app\/webhooks\/(\d+)$/)) && method === 'DELETE') { await DB.prepare(`DELETE FROM webhooks WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).run(); return json({ ok: true }); }
  if (path === '/api/app/email-campaigns' && method === 'GET') return json({ ok: true, campaigns: (await DB.prepare(`SELECT * FROM email_campaigns WHERE shop_id=? ORDER BY id DESC LIMIT 30`).bind(sid).all()).results, mail_ready: !!((await getSetting(DB, 'mail_api_key')) || '') });
  if (path === '/api/app/email-campaigns' && method === 'POST') {
    const id = (await DB.prepare(`INSERT INTO email_campaigns (shop_id, subject, body, segment, status, created_at) VALUES (?, ?, ?, ?, 'draft', ?)`).bind(sid, str(b && b.subject, 120), str(b && b.body, 2000), str(b && b.segment, 40), now()).run()).meta.last_row_id;
    return json({ ok: true, id });
  }
  if ((m = P(/^\/api\/app\/email-campaigns\/(\d+)\/send$/)) && method === 'POST') {
    const c = await DB.prepare(`SELECT * FROM email_campaigns WHERE id=? AND shop_id=?`).bind(Number(m[0]), sid).first(); if (!c) return bad('Campaign not found', 404);
    const customers = (await DB.prepare(`SELECT email FROM customers WHERE email IS NOT NULL AND email<>'' LIMIT 200`).all()).results;
    let sent = 0; for (const cu of customers) { const r = await sendMail(env, DB, cu.email, c.subject, c.body); if (r.ok) sent++; }
    await DB.prepare(`UPDATE email_campaigns SET status=?, sent_at=?, recipients=? WHERE id=?`).bind(sent ? 'sent' : 'failed', now(), sent, c.id).run();
    return json({ ok: true, sent, total: customers.length, note: sent ? '' : 'Email is not set up (platform mail key missing). Ask the platform owner to set it.' });
  }
  if (path === '/api/app/broadcast' && method === 'POST') { // WhatsApp Broadcast (OK-gated): builds the message + links; owner taps send per customer
    if (!b || b.confirmed !== true) return bad('Confirm first: broadcast goes only after your OK');
    const text = str(b.text, 500); if (!text) return bad('Write the message');
    const customers = await partiesList(DB, sid, 'customer');
    const targets = customers.filter((c) => c.phone && (!b.group || c.group_name === b.group)).slice(0, 100).map((c) => ({ name: c.name, phone: c.phone, wa_link: `https://wa.me/91${c.phone}?text=${encodeURIComponent(text)}` }));
    await DB.prepare(`INSERT INTO sms_queue (shop_id, phone, text, kind, status, created_at) VALUES (?, ?, ?, 'broadcast', 'wa-link', ?)`).bind(sid, String(targets.length), text, now()).run();
    return json({ ok: true, targets });
  }
  // ---- Drive backup + combined backup + restore
  if (path === '/api/app/backup/drive-status' && method === 'GET') {
    const tok = await DB.prepare(`SELECT email, connected_at FROM drive_tokens WHERE shop_id=?`).bind(sid).first();
    const log = (await DB.prepare(`SELECT * FROM backup_log WHERE shop_id=? ORDER BY id DESC LIMIT 10`).bind(sid).all()).results;
    const { id } = await googleClient(DB);
    return json({ ok: true, connected: !!tok, email: tok ? tok.email : '', connected_at: tok ? tok.connected_at : null, log, google_ready: !!id });
  }
  if (path === '/api/app/backup/drive-connect' && method === 'GET') {
    const { id } = await googleClient(DB); if (!id) return bad('Google connection is not set up by the platform owner yet');
    const redirect = url.origin + '/api/drive/callback';
    const state = sid + '.' + randHex(8);
    await DB.prepare(`INSERT INTO shop_settings (shop_id, k, v) VALUES (?, 'drive_state', ?) ON CONFLICT(shop_id, k) DO UPDATE SET v=excluded.v`).bind(sid, state).run();
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(id)}&redirect_uri=${encodeURIComponent(redirect)}&response_type=code&scope=${encodeURIComponent('https://www.googleapis.com/auth/drive.file')}&access_type=offline&prompt=consent&state=${encodeURIComponent(state)}`;
    return json({ ok: true, url: authUrl });
  }
  if (path === '/api/app/backup/drive-now' && method === 'POST') { const r = await driveBackupShop(env, DB, sid); return r.ok ? json({ ok: true, file_id: r.file_id }) : bad(r.error); }
  if (path === '/api/app/backup/drive-combined' && method === 'POST') { const r = await driveBackupCombined(env, DB, ses.user.id); return r.ok ? json({ ok: true, file_id: r.file_id, businesses: r.businesses }) : bad(r.error); }
  if (path === '/api/app/backup/combined-download' && method === 'GET') {
    const shops = await ownerShops(DB, ses.user.id); const all = { app: 'dokanly', version: APP_VERSION, kind: 'combined', at: now(), businesses: [] };
    for (const s of shops) all.businesses.push({ shop: { id: s.id, slug: s.slug, name: s.name }, backup: await shopBackup(DB, s.id) });
    return json(all);
  }
  // ---- misc owner tools
  if (path === '/api/app/tools/margin' && method === 'POST') return json({ ok: true, ...marginCalc(b && b.buy, b && b.sell) });
  if (path === '/api/app/tools/unit-convert' && method === 'POST') { const r = unitConvert(b && b.qty, b && b.from, b && b.to); return r === null ? bad('These units cannot convert') : json({ ok: true, result: r }); }
  if (path === '/api/app/tools/size-suggest' && method === 'POST') { const r = sizeSuggest(b && b.height_cm, b && b.weight_kg); return r ? json({ ok: true, ...r }) : bad('Write height or weight'); }
  if (path === '/api/app/tools/fake-discount' && method === 'GET') {
    const rows = (await DB.prepare(`SELECT id, name, sell_price, mrp FROM products WHERE shop_id=? AND deleted=0 AND mrp IS NOT NULL AND mrp>sell_price LIMIT 100`).bind(sid).all()).results;
    const out = []; for (const p of rows) { const h = await priceHistoryOf(DB, p.id, 30); out.push({ id: p.id, name: p.name, price: p.sell_price, mrp: p.mrp, ...fakeDiscount(p.mrp, p.sell_price, h) }); }
    return json({ ok: true, items: out });
  }
  if (path === '/api/app/tools/duplicate-check' && method === 'POST') {
    const name = str(b && b.name, 100); const barcode = b && b.barcode ? cleanBarcode(b.barcode) : '';
    const byName = name ? await DB.prepare(`SELECT id, name FROM products WHERE shop_id=? AND deleted=0 AND LOWER(name)=LOWER(?) LIMIT 3`).bind(sid, name).all() : { results: [] };
    const byCode = barcode ? await DB.prepare(`SELECT id, name FROM products WHERE shop_id=? AND deleted=0 AND barcode=? LIMIT 3`).bind(sid, barcode).all() : { results: [] };
    return json({ ok: true, duplicates: [...byName.results, ...byCode.results] });
  }
  if (path === '/api/app/orders/packing-list' && method === 'GET') {
    const orders = (await DB.prepare(`SELECT * FROM orders WHERE shop_id=? AND status IN ('confirmed', 'placed') ORDER BY urgent DESC, id LIMIT 50`).bind(sid).all()).results;
    for (const o of orders) o.items = await orderItems(DB, sid, o.id);
    return json({ ok: true, orders });
  }
  if (path === '/api/app/orders/delivery-route' && method === 'GET') {
    const orders = (await DB.prepare(`SELECT id, no, name, phone, address, pin, landmark, total, pay_method, urgent, slot_date, slot_label FROM orders WHERE shop_id=? AND status IN ('confirmed', 'shipped') ORDER BY slot_date IS NULL, slot_date, slot_label, pin, id LIMIT 100`).bind(sid).all()).results;
    return json({ ok: true, route: orders });
  }
  if (path === '/api/app/customers/leaderboard' && method === 'GET') {
    const hr = historyRange({ range: 'month' }, now());
    const rows = await topCustomers(DB, sid, hr.from, hr.to);
    return json({ ok: true, leaderboard: rows.map((r, i) => ({ rank: i + 1, ...r })) });
  }
  if (path === '/api/app/customers/winback' && method === 'GET') { // Customer Winback (Step 23): quiet customers to message
    const rows = (await DB.prepare(`SELECT p.id, p.name, p.phone, p.last_order_at, p.total_spent FROM parties p WHERE p.shop_id=? AND p.type='customer' AND p.phone<>'' AND (p.last_order_at IS NULL OR p.last_order_at<?) ORDER BY p.total_spent DESC LIMIT 50`).bind(sid, now() - 45 * 86400e3).all()).results;
    return json({ ok: true, customers: rows.map((r) => ({ ...r, wa_link: `https://wa.me/91${r.phone}?text=${encodeURIComponent(`Hello ${r.name || ''}! We miss you at ${ses.shop.name}. Come back for a special offer!`)}` })) });
  }
  if (path === '/api/app/customers/birthdays' && method === 'GET') {
    const rows = (await DB.prepare(`SELECT id, name, phone, birthday, anniversary FROM parties WHERE shop_id=? AND type='customer' AND (birthday IS NOT NULL OR anniversary IS NOT NULL) ORDER BY birthday LIMIT 100`).bind(sid).all()).results;
    return json({ ok: true, customers: rows });
  }
  if (path === '/api/app/customers/referrals' && method === 'GET') {
    const rows = (await DB.prepare(`SELECT * FROM customer_referrals WHERE shop_id=? ORDER BY id DESC LIMIT 100`).bind(sid).all()).results;
    const parties = (await DB.prepare(`SELECT id, name, phone, referral_code FROM parties WHERE shop_id=? AND type='customer' AND phone<>'' LIMIT 200`).bind(sid).all()).results;
    for (const p of parties) if (!p.referral_code) { p.referral_code = 'R' + p.id.toString(36).toUpperCase() + 'DK'; await DB.prepare(`UPDATE parties SET referral_code=? WHERE id=?`).bind(p.referral_code, p.id).run(); }
    return json({ ok: true, referrals: rows, codes: parties });
  }
  if (path === '/api/app/coins/gift' && method === 'POST') { // Coin Gift (Step 45)
    if (String(settings.coin_gift_on) === '0') return bad('Coin gifting is off in Settings');
    const phone = cleanPhone(b && b.phone); const coins = Math.floor(Number(b && b.coins) || 0);
    if (!phone || coins <= 0) return bad('Write the mobile number and coins');
    await coinMoveByPhone(DB, sid, phone, b.name, coins, 'gift', 'gift', str(b.note, 100) || 'Gift from shop');
    await notify(DB, sid, 'customer', 'Bcoin gift!', `You received ${coins} Bcoin from ${ses.shop.name}.`, 'coin', 'gift', null, phone);
    return json({ ok: true, balance: await bcoinBalance(DB, sid, null, phone) });
  }
  if (path === '/api/app/coins/donate' && method === 'POST') { // Coin Donate (Step 55): customer donates coins to a cause the shop runs
    const phone = cleanPhone(b && b.phone); const coins = Math.floor(Number(b && b.coins) || 0);
    if (!phone || coins <= 0) return bad('Write the mobile number and coins');
    const bal = await bcoinBalance(DB, sid, null, phone); if (bal < coins) return bad(`Only ${bal} Bcoin available`);
    await coinMoveByPhone(DB, sid, phone, '', -coins, 'donate', 'donate', str(b.cause, 100) || 'Donation');
    return json({ ok: true, balance: await bcoinBalance(DB, sid, null, phone) });
  }
  if (path === '/api/app/coins/history' && method === 'GET') {
    const phone = cleanPhone(url.searchParams.get('phone') || '');
    if (!phone) return bad('Write the mobile number');
    const acc = await bcoinAccount(DB, sid, null, phone);
    const rows = acc ? (await DB.prepare(`SELECT l.*, s.name shop_name FROM bcoin_ledger l LEFT JOIN shops s ON s.id=l.shop_id WHERE l.account_id=? ORDER BY l.id DESC LIMIT 100`).bind(acc.id).all()).results : [];
    return json({ ok: true, balance: acc ? acc.balance : 0, history: rows });
  }
  if (path === '/api/app/coins/leaderboard' && method === 'GET') {
    const ownerId = await ownerOfShop(DB, sid);
    const rows = (await DB.prepare(`SELECT phone, balance FROM bcoin_accounts WHERE owner_id=? ORDER BY balance DESC LIMIT 20`).bind(ownerId).all()).results;
    return json({ ok: true, leaders: rows });
  }
  // ---- v2.0.4: Money, Users, Khata ageing, Quotations, Accounting, GST
  if (path === '/api/app/money' && method === 'GET') { const rg = historyRange({ range: url.searchParams.get('range') || 'today' }, now()); return json({ ok: true, ...(await moneySummary(DB, sid, rg.from, rg.to)) }); }
  if (path === '/api/app/users' && method === 'GET') return json({ ok: true, ...(await usersList(DB, sid)) });
  if (path === '/api/app/users/website' && method === 'POST') { const r = await addWebsiteUser(DB, sid, b || {}); return r.ok ? json(r) : bad(r.error); }
  if (path === '/api/app/khata/ageing' && method === 'GET') return json({ ok: true, ...(await ageingData(DB, sid)) });
  if (path === '/api/app/quotations' && method === 'GET') return json({ ok: true, quotations: (await DB.prepare(`SELECT q.*, (SELECT COUNT(*) FROM quotation_items qi WHERE qi.quotation_id=q.id) items_n FROM quotations q WHERE q.shop_id=? ORDER BY q.id DESC LIMIT 100`).bind(sid).all()).results });
  if (path === '/api/app/quotations' && method === 'POST') { const r = await quotationCreate(DB, sid, b || {}); return r.ok ? json(r) : bad(r.error); }
  const qm = path.match(/^\/api\/app\/quotations\/(\d+)$/);
  if (qm && method === 'GET') { const q = await DB.prepare(`SELECT * FROM quotations WHERE id=? AND shop_id=?`).bind(Number(qm[1]), sid).first(); if (!q) return bad('Quotation not found', 404); const items = (await DB.prepare(`SELECT * FROM quotation_items WHERE quotation_id=? AND shop_id=? ORDER BY id`).bind(q.id, sid).all()).results; return json({ ok: true, quotation: q, items }); }
  const qcm = path.match(/^\/api\/app\/quotations\/(\d+)\/convert$/);
  if (qcm && method === 'POST') { const r = await quotationConvert(DB, sid, Number(qcm[1]), b || {}); return r.ok ? json(r) : bad(r.error, r.status || 400); }
  if (path === '/api/app/best-sellers' && method === 'GET') return json({ ok: true, items: await bestSellers(DB, sid) });
  if (path === '/api/app/accounting' && method === 'GET') { const rg = historyRange({ range: url.searchParams.get('range') || 'month' }, now()); return json({ ok: true, range: url.searchParams.get('range') || 'month', ...(await accountingData(DB, sid, rg.from, rg.to)) }); }
  if (path === '/api/app/accounting/ledger' && method === 'GET') {
    const acc = str(url.searchParams.get('account') || '', 60); if (!acc) return bad('Choose an account');
    const entries = (await accountingEntries(DB, sid)).filter((e) => e.debit === acc || e.credit === acc);
    let bal = 0; const rows = entries.map((e) => { const dr = e.debit === acc ? e.amount : 0; const cr = e.credit === acc ? e.amount : 0; bal = r2(bal + dr - cr); return { at: e.at, note: e.note, kind: e.kind, debit: dr, credit: cr, balance: bal }; });
    return json({ ok: true, account: acc, rows, balance: bal });
  }
  if (path === '/api/app/accounting/journal' && method === 'POST') {
    const dr = str(b && b.debit_account, 60); const cr = str(b && b.credit_account, 60); const amt = money(b && b.amount);
    if (!dr || !cr) return bad('Write both accounts (Debit and Credit)');
    if (dr.toLowerCase() === cr.toLowerCase()) return bad('Debit and Credit accounts must be different');
    if (!(amt > 0)) return bad('Write the amount');
    const id = (await DB.prepare(`INSERT INTO journal_entries (shop_id, debit_account, credit_account, amount, note, at) VALUES (?, ?, ?, ?, ?, ?)`).bind(sid, dr, cr, amt, str(b.note, 200), now()).run()).meta.last_row_id;
    return json({ ok: true, id });
  }
  if (path === '/api/app/gst' && method === 'GET') { const rg = historyRange({ range: url.searchParams.get('range') || 'month' }, now()); return json({ ok: true, range: url.searchParams.get('range') || 'month', ...(await gstData(DB, sid, rg.from, rg.to)) }); }
  if (path === '/api/app/accounting/ca-export' && method === 'GET') { const rg = historyRange({ range: url.searchParams.get('range') || 'month' }, now()); const a = await accountingData(DB, sid, rg.from, rg.to); return json({ ok: true, range: url.searchParams.get('range') || 'month', pl: a.pl, tb: a.tb, bs: a.bs, gst: a.gst, ageing: a.ageing, cashflow: a.cashflow, daybook: a.daybook.map((d) => ({ date: d.date, cash_in: d.cash_in, upi_in: d.upi_in, online_in: d.online_in, due_in: d.due_in, out: d.out })) }); }
  return null;
}
// ---- platform owner (App Owner Panel) v2 additions
async function apiOwnerV2(req, env, ses, path, method, url) {
  const DB = env.DB; const b = method === 'GET' ? null : await body(req);
  if (path === '/api/owner/apps' && method === 'GET') {
    const prices = await appPrices(DB);
    let off = []; try { off = JSON.parse((await getSetting(DB, 'apps_off')) || '[]'); } catch (_) {}
    const purchases = (await DB.prepare(`SELECT ap.*, s.name shop_name, s.slug FROM app_purchases ap JOIN shops s ON s.id=ap.shop_id ORDER BY ap.id DESC LIMIT 100`).bind().all()).results;
    const cfg = premCfg(await getPlatform(DB));
    return json({ ok: true, apps: STORE_APPS.map((a) => ({ ...a, price: prices[a.id] !== undefined ? prices[a.id] : a.premium, available: !off.includes(a.id) })), purchases, pay_upi: cfg.prem_upi || '', pay_upi_name: cfg.prem_upi_name || '', pay_ready: validUpiId(cfg.prem_upi) });
  }
  if (path === '/api/owner/apps' && method === 'PUT') {
    if (b && b.prices && typeof b.prices === 'object') { const clean = {}; for (const a of STORE_APPS) if (b.prices[a.id] !== undefined) clean[a.id] = Math.max(0, Math.round(Number(b.prices[a.id]) || 0)); await setSetting(DB, 'app_prices', JSON.stringify(clean)); }
    if (b && Array.isArray(b.off)) await setSetting(DB, 'apps_off', JSON.stringify(b.off.filter((x) => STORE_APP_IDS.includes(x))));
    // the receiving UPI for app sales lives here too — same stored value as the Premium tab (prem_upi), so both stay in sync
    if (b && (b.pay_upi !== undefined || b.pay_upi_name !== undefined)) {
      const upi = String(b.pay_upi ?? '').trim(); if (upi && !validUpiId(upi)) return bad('UPI ID looks wrong (example: 9876543210@ybl)');
      await setPlatform(DB, 'prem_upi', upi); await setPlatform(DB, 'prem_upi_name', str(b.pay_upi_name, 60));
    }
    return json({ ok: true });
  }
  let m = path.match(/^\/api\/owner\/apps\/purchases\/(\d+)\/(approve|reject)$/);
  if (m && method === 'POST') {
    const p = await DB.prepare(`SELECT * FROM app_purchases WHERE id=?`).bind(Number(m[1])).first(); if (!p) return bad('Purchase not found', 404);
    if (p.status !== 'pending') return bad('Already ' + p.status);
    await DB.prepare(`UPDATE app_purchases SET status=?, decided_at=? WHERE id=?`).bind(m[2] === 'approve' ? 'approved' : 'rejected', now(), p.id).run();
    if (m[2] === 'approve') await DB.prepare(`INSERT INTO store_apps (shop_id, app_id, installed, enabled, purchased, created_at) VALUES (?, ?, 1, 1, 1, ?) ON CONFLICT(shop_id, app_id) DO UPDATE SET purchased=1, installed=1, enabled=1`).bind(p.shop_id, p.app_id, now()).run();
    return json({ ok: true });
  }
  if (path === '/api/owner/platform-settings' && method === 'GET') {
    return json({ ok: true, google_client_id: (await getSetting(DB, 'google_client_id')) || '', google_secret_set: !!((await getSetting(DB, 'google_client_secret')) || ''), mail_from: (await getSetting(DB, 'mail_from')) || '', mail_key_set: !!((await getSetting(DB, 'mail_api_key')) || '') });
  }
  if (path === '/api/owner/platform-settings' && method === 'PUT') {
    if (b && b.google_client_id !== undefined) await setSetting(DB, 'google_client_id', str(b.google_client_id, 200));
    if (b && b.google_client_secret) await setSetting(DB, 'google_client_secret', str(b.google_client_secret, 200));
    if (b && b.mail_from !== undefined) await setSetting(DB, 'mail_from', str(b.mail_from, 120));
    if (b && b.mail_api_key) await setSetting(DB, 'mail_api_key', str(b.mail_api_key, 200));
    return json({ ok: true });
  }
  return null;
}
// Drive OAuth callback (top-level route; state carries the shop)
async function apiDriveCallback(req, env, url) {
  const DB = env.DB;
  const code = url.searchParams.get('code'); const state = url.searchParams.get('state') || '';
  const sid = Number(state.split('.')[0]);
  if (!code || !sid) return html('<p>Drive connection failed. Go back and try again.</p>');
  const saved = await DB.prepare(`SELECT v FROM shop_settings WHERE shop_id=? AND k='drive_state'`).bind(sid).first();
  if (!saved || saved.v !== state) return html('<p>Drive connection failed (state mismatch). Go back and try again.</p>');
  const { id, secret } = await googleClient(DB);
  const r = await io.fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code, client_id: id, client_secret: secret, redirect_uri: url.origin + '/api/drive/callback', grant_type: 'authorization_code' }) });
  const j = await r.json().catch(() => null);
  if (!j || !j.refresh_token) return html('<p>Drive connection failed. Go back and try again.</p>');
  let email = ''; try { const ui = await (await io.fetch('https://www.googleapis.com/oauth2/v2/userinfo', { headers: { authorization: 'Bearer ' + j.access_token } })).json(); email = ui.email || ''; } catch (_) {}
  await DB.prepare(`INSERT INTO drive_tokens (shop_id, refresh_token, email, connected_at) VALUES (?, ?, ?, ?) ON CONFLICT(shop_id) DO UPDATE SET refresh_token=excluded.refresh_token, email=excluded.email, connected_at=excluded.connected_at`).bind(sid, j.refresh_token, email, now()).run();
  await setShopSetting(DB, sid, 'drive_on', '1');
  return html('<p>Google Drive connected! Taking you back to Dokanly…</p><meta http-equiv="refresh" content="1;url=/app#backup">');
}
