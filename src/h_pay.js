// ---------------------------------------------------------------- v2.0.6 payment gateway: Free QR Auto-Verify + PhonePe PG + Paytm PG
// Every shop connects its OWN account/UPI; Dokanly never holds money. Manual UPI+UTR stays as fallback.
// Free route: dynamic UPI QR/intent with a unique paise-tagged amount; the shop's own bank/merchant
// alerts (native-app notification listener, SMS receiver, or pasted alert) are parsed and matched —
// no third-party wrapper, no credentials leave the shop's own devices.

// ---- alert parsing (pure; bank/merchant credit alerts → {amount, utr, bank}) ----
const PAY_CREDIT_WORDS = /(credited|received|credit alert|payment received|money received|deposited|added to your|cr\b|inward|upi credit|amount credit|settled|settlement)/i;
const PAY_DEBIT_WORDS = /(debited|debit alert|paid to|sent to|withdrawn|deducted|purchase of|payment of rs|you paid)/i;
const PAY_IGNORE_WORDS = /(otp|one time password|do not share|verification code|balance enquiry|mini statement|available balance is|avl bal|a\/c balance)/i;
const PAY_CARD_BILL_WORDS = /(credit card|card bill|bill due|minimum due|payment due|due date|statement generated|total amount due)/i;
function parsePayAlert(text, sender = '') {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (t.length < 15) return null;
  if (PAY_IGNORE_WORDS.test(t) && !PAY_CREDIT_WORDS.test(t)) return null;
  if (PAY_DEBIT_WORDS.test(t) && !/credited|received/i.test(t)) return null;
  if (PAY_CARD_BILL_WORDS.test(t) && !/credited|received|settled/i.test(t)) return null;
  if (!PAY_CREDIT_WORDS.test(t)) return null;
  // amount: prefer the number tied to the credit phrase, else the first Rs/INR/₹ amount
  let amt = null;
  const near = t.match(/(?:rs\.?|inr|₹)\s*([0-9][0-9,]*\.?[0-9]{0,2})\s*(?:credited|received|added|deposited|settled|cr\b)/i)
    || t.match(/(?:credited|received|added|deposited|settled)(?:\s+with)?\s*(?:rs\.?|inr|₹)?\s*([0-9][0-9,]*\.?[0-9]{0,2})/i)
    || t.match(/(?:amount|payment|upi credit|credit)(?:\s+of)?\s*(?:rs\.?|inr|₹)\s*([0-9][0-9,]*\.?[0-9]{0,2})/i)
    || t.match(/(?:rs\.?|inr|₹)\s*([0-9][0-9,]*\.?[0-9]{0,2})/i)
    || t.match(/([0-9][0-9,]*\.[0-9]{2})\s*(?:cr\b|credited)/i);
  if (near) amt = Number(String(near[1]).replace(/,/g, ''));
  if (!(amt > 0) || amt > 10000000) return null;
  // UTR / RRN / reference: 12-digit UPI ref, or labelled reference numbers
  let utr = '';
  const um = t.match(/(?:utr|rrn|upi ref(?:erence)?(?: no)?|ref(?:erence)? no|txn id|transaction id|upi txn)[:\s#]*([0-9]{12})/i)
    || t.match(/\b([0-9]{12})\b/);
  if (um) utr = um[1];
  const bankM = String(sender || '').toUpperCase().match(/(SBI|HDFC|ICICI|AXIS|KOTAK|PNB|BOB|CANARA|UNION|IDBI|YES|INDUS|FEDERAL|BHARATPE|PAYTM|PHONEPE|GPAY|FAMPAY)/)
    || t.toUpperCase().match(/\b(SBI|HDFC BANK|ICICI|AXIS BANK|KOTAK|PNB|BANK OF BARODA|CANARA|UNION BANK|BHARATPE|PAYTM|PHONEPE|FAMPAY)\b/);
  return { amount: Math.round(amt * 100) / 100, utr, bank: bankM ? bankM[1] : '' };
}
// ---- Gmail email-alert route (v2.0.8): Apps Script forwards BharatPe/bank credit emails ----
// Same parser, token, matching, dedupe and limits as phone alerts. Email bodies are never stored:
// only the parsed amount/UTR/bank, a hash, and a short subject line are kept for audit.
const PAY_EMAIL_SENDER_OK = /(bharatpe|paytm|phonepe|fampay|slice|sbi|hdfc|icici|axis|kotak|pnb|punjabnational|bankofbaroda|bob|canara|unionbank|idbi|yesbank|indusind|federal|bandhan|aubank|au small|equitas|ujjivan|jana|fincare|esaf|northeast|dhanlaxmi|karur|kvb|cityunion|tmb|tamilnad|southindian|sib|jammu|jkbank|karnataka|ktk|maharashtra|bankofmaharashtra|centralbank|indianbank|iob|uco|psb|punjabandsind|andhra|vijaya|dena|syndicate|allahabad|corporation|oriental|statebank|onlinesbi)/i;
function payEmailSenderOk(sender) {
  const s = String(sender || '').toLowerCase();
  if (!s.includes('@')) return PAY_EMAIL_SENDER_OK.test(s);
  const domain = s.split('@').pop().replace(/[^a-z0-9.-]/g, '');
  return PAY_EMAIL_SENDER_OK.test(domain) || PAY_EMAIL_SENDER_OK.test(s);
}
function payEmailText(subject, bodyText) {
  let b = String(bodyText || '');
  if (/<[a-z][^>]*>/i.test(b)) b = b.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ');
  b = b.replace(/&nbsp;/gi, ' ').replace(/&#8377;|&#x20b9;/gi, '₹').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'");
  return (String(subject || '') + '. ' + b).replace(/\s+/g, ' ').trim().slice(0, 12000);
}
function payEventAt(v) {
  let t = 0;
  if (typeof v === 'number' && v > 0) t = v < 1e12 ? v * 1000 : v;
  else if (typeof v === 'string' && v.trim()) { const n = Number(v); t = Number.isFinite(n) && n > 0 ? (n < 1e12 ? n * 1000 : n) : (Date.parse(v) || 0); }
  const n = now();
  return t > n - 7 * 24 * 3600e3 && t < n + 10 * 60e3 ? t : 0;
}
const payPaise = (x) => Math.round((Number(x) || 0) * 100);
function payMethodOf(settings) { const m = String(settings.pay_method || 'manual'); return ['freeqr', 'phonepe', 'paytm'].includes(m) ? m : 'manual'; }
function payReady(settings) {
  const m = payMethodOf(settings);
  if (m === 'freeqr') return validUpiId(settings.upi_id);
  if (m === 'phonepe') return !!(String(settings.pp_client_id || '').trim() && String(settings.pp_client_secret || '').trim());
  if (m === 'paytm') return !!(String(settings.pt_mid || '').trim() && String(settings.pt_key || '').trim());
  return false;
}
const PAY_EXPIRY_MS = 15 * 60e3;
// ---- attempts ----
async function payExpireOld(DB, sid) { await DB.prepare(`UPDATE pay_attempts SET status='expired' WHERE shop_id=? AND status='waiting' AND expires_at<?`).bind(sid, now()).run(); }
async function payCreateAttempt(DB, shop, settings, { kind, ref_id = null, ref_token = null, amount_base, provider = null }) {
  const sid = shop.id; const prov = provider || payMethodOf(settings);
  const base = r2(amount_base); if (!(base > 0)) return { ok: false, error: 'Nothing to pay' };
  await payExpireOld(DB, sid);
  // reuse a live attempt for the same target+provider so refreshes don't burn paise tags
  const live = await DB.prepare(`SELECT * FROM pay_attempts WHERE shop_id=? AND kind=? AND ref_id IS ? AND provider=? AND status='waiting' AND amount_base=? ORDER BY id DESC LIMIT 1`).bind(sid, kind, ref_id, prov, base).first();
  if (live) return { ok: true, attempt: live, existing: true };
  let tag = 0, payAmt = base;
  if (prov === 'freeqr') {
    const used = new Set(((await DB.prepare(`SELECT paise_tag FROM pay_attempts WHERE shop_id=? AND status='waiting'`).bind(sid).all()).results).map((r) => r.paise_tag));
    for (let i = 1; i <= 99; i++) if (!used.has(i)) { tag = i; break; }
    if (!tag) return { ok: false, error: 'Too many payments waiting. Try again in a few minutes.' };
    payAmt = r2(base + tag / 100);
  }
  const ref = 'DK' + sid + 'X' + randHex(8).toUpperCase();
  const t = now();
  const id = (await DB.prepare(`INSERT INTO pay_attempts (shop_id, kind, ref_id, ref_token, provider, amount_base, amount_pay, paise_tag, merchant_ref, status, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'waiting', ?, ?)`)
    .bind(sid, kind, ref_id, ref_token, prov, base, payAmt, tag, ref, t, t + PAY_EXPIRY_MS).run()).meta.last_row_id;
  const attempt = await DB.prepare(`SELECT * FROM pay_attempts WHERE id=?`).bind(id).first();
  return { ok: true, attempt };
}
function payUpiLink(settings, shop, attempt, note) {
  return upiLink({ pa: String(settings.upi_id || '').trim(), pn: settings.upi_name || settings.shop_name || shop.name, am: attempt.amount_pay, tn: note || ('Payment ' + attempt.merchant_ref) }) + '&tr=' + encodeURIComponent(attempt.merchant_ref);
}
// ---- settling a paid attempt (mirrors decideUtr approve branches; amount_base settles, paise tag is only a marker) ----
async function paySettle(DB, shop, settings, attempt, via, utr = '', payerName = '') {
  const sid = shop.id; const t = now();
  const claim = await DB.prepare(`UPDATE pay_attempts SET status='paid', paid_at=?, matched_via=?, utr=?, payer_name=? WHERE id=? AND status='waiting'`).bind(t, via, utr || attempt.utr || null, payerName || attempt.payer_name || null, attempt.id).run();
  if (!claim.meta.changes) return { ok: false, error: 'Already settled' };
  const amt = attempt.amount_base;
  try {
    if (attempt.kind === 'order' && attempt.ref_id) {
      const o = await DB.prepare(`SELECT * FROM orders WHERE id=? AND shop_id=?`).bind(attempt.ref_id, sid).first();
      if (o && o.pay_status !== 'paid') {
        await DB.prepare(`UPDATE orders SET pay_status='paid', utr=COALESCE(?, utr), updated_at=? WHERE id=?`).bind(utr || null, t, o.id).run();
        const r = await orderAction(DB, sid, o.id, { action: 'approve' });
        if (!r.ok && o.status === 'placed') await DB.prepare(`UPDATE orders SET pay_status='paid', updated_at=? WHERE id=?`).bind(t, o.id).run();
        if (o.pay_method === 'cod' && amt > 0 && amt < o.total) await DB.prepare(`UPDATE orders SET pay_status='partial', updated_at=? WHERE id=?`).bind(t, o.id).run();
      }
    } else if (attempt.kind === 'bill' && attempt.ref_id) {
      let bl = await DB.prepare(`SELECT * FROM bills WHERE id=? AND shop_id=?`).bind(attempt.ref_id, sid).first();
      if (bl && bl.status === 'hold') { await finalizeBill(DB, sid, bl.id); bl = await DB.prepare(`SELECT * FROM bills WHERE id=? AND shop_id=?`).bind(attempt.ref_id, sid).first(); }
      if (bl) {
        const settle = Math.min(bl.due || 0, amt > 0 ? amt : (bl.due || 0));
        if (settle > 0 && bl.party_id) await partyPay(DB, sid, { party_id: bl.party_id, amount: settle, note: 'Online payment ' + attempt.merchant_ref });
        if (settle > 0) await DB.prepare(`UPDATE bills SET pay_mode='upi', paid=paid+?, due=due-? WHERE id=?`).bind(settle, settle, bl.id).run();
      }
    } else if (attempt.kind === 'baki' && attempt.ref_id) {
      if (amt > 0) await partyPay(DB, sid, { party_id: attempt.ref_id, amount: amt, note: 'Online payment ' + attempt.merchant_ref });
    } else if (attempt.kind === 'group' && attempt.ref_token) {
      const g = await DB.prepare(`SELECT * FROM order_groups WHERE token=?`).bind(attempt.ref_token).first();
      if (g) { const orders = (await DB.prepare(`SELECT id, shop_id FROM orders WHERE group_id=?`).bind(g.id).all()).results; for (const o of orders) await orderAction(DB, o.shop_id, o.id, { action: 'approve' }); await DB.prepare(`UPDATE order_groups SET status='paid' WHERE id=?`).bind(g.id).run(); }
    }
  } catch (e) { /* attempt stays paid; owner can see it in Payments and fix by hand */ }
  if (attempt.kind === 'test') await notify(DB, sid, 'owner', 'Test payment successful ✓', 'Your ₹1 test payment was verified automatically. Auto payments are working.', 'payment', 'pay:' + attempt.id);
  else await notify(DB, sid, 'owner', 'Payment received ✓', `${rs(amt)} received (${attempt.provider === 'freeqr' ? 'UPI' : attempt.provider}) — ${attempt.kind} auto-marked paid.`, 'payment', 'pay:' + attempt.id);
  await fireWebhooks(DB, sid, 'payment.approved', { attempt: attempt.merchant_ref, amount: amt, kind: attempt.kind, via });
  return { ok: true };
}
// FamPay add-money fee estimate (Bagbul's app screenshot 2026-12-08): first ₹5,000/month free,
// ₹39 at ₹5,000–10,000, +₹10 per extra ₹5,000 slab, stops rising after ₹50,000.
function famFeeEstimate(inflow) {
  const x = Number(inflow) || 0;
  if (x <= 5000) return 0;
  if (x > 50000) return 39 + 10 * 8;
  return 39 + 10 * Math.floor((x - 5000 - 1) / 5000);
}
async function payMonthInflow(DB, sid) {
  const d = new Date(now() + 5.5 * 3600e3); // IST month boundary
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - 5.5 * 3600e3;
  const r = await DB.prepare(`SELECT COALESCE(SUM(amount_base),0) AS s FROM pay_attempts WHERE shop_id=? AND status='paid' AND kind<>'test' AND paid_at>=?`).bind(sid, start).first();
  return r2(r ? r.s : 0);
}
const payReceiverOf = (settings) => ['bharatpe', 'bank', 'fampay', 'other'].includes(String(settings.pay_receiver || '')) ? String(settings.pay_receiver) : 'bharatpe';
// ---- alert ingestion + matching ----
async function payIngestAlert(DB, shop, settings, { source = 'paste', sender = '', text = '', subject = '', messageId = '', eventAt = 0 }) {
  const sid = shop.id; const isEmail = source === 'gmail';
  const raw = String(text || '').slice(0, isEmail ? 12000 : 2000);
  const hash = await sha256hex(isEmail && messageId ? 'gmail:' + String(messageId).slice(0, 200) : raw.trim().toLowerCase());
  const dup = await DB.prepare(`SELECT id, status FROM pay_alerts WHERE shop_id=? AND raw_hash=?`).bind(sid, hash).first();
  if (dup) return { ok: true, matched: false, status: 'duplicate' };
  const parsed = parsePayAlert(raw, sender);
  const excerpt = isEmail
    ? ('Gmail alert · ' + (parsed && parsed.bank ? parsed.bank : 'Bank') + (parsed ? ' · ₹' + parsed.amount : '') + (parsed && parsed.utr ? ' · UTR ' + parsed.utr : '') + ' · ' + String(subject || '').slice(0, 90)).slice(0, 240)
    : raw.slice(0, 300);
  const ins = async (status, attemptId = null) => { try { return (await DB.prepare(`INSERT INTO pay_alerts (shop_id, source, sender, amount, utr, raw_hash, raw_excerpt, status, attempt_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(sid, str(source, 20), str(sender, 80), parsed ? parsed.amount : null, parsed ? (parsed.utr || null) : null, hash, excerpt, status, attemptId, now()).run()).meta.last_row_id; } catch (_) { return 0; } };
  if (!parsed) { await ins('rejected'); return { ok: true, matched: false, status: 'rejected' }; }
  if (parsed.utr) {
    const uDup = await DB.prepare(`SELECT id FROM pay_alerts WHERE shop_id=? AND utr=? AND status IN ('matched','held')`).bind(sid, parsed.utr).first()
      || await DB.prepare(`SELECT id FROM pay_attempts WHERE shop_id=? AND utr=? AND status='paid'`).bind(sid, parsed.utr).first()
      || await DB.prepare(`SELECT id FROM utr_payments WHERE shop_id=? AND utr=?`).bind(sid, parsed.utr).first();
    if (uDup) { await ins('duplicate'); return { ok: true, matched: false, status: 'duplicate' }; }
  }
  const t = eventAt > 0 ? eventAt : now();
  if (!eventAt) await payExpireOld(DB, sid);
  const waiting = (await DB.prepare(eventAt > 0
    ? `SELECT * FROM pay_attempts WHERE shop_id=? AND status IN ('waiting','expired') AND provider='freeqr' ORDER BY id`
    : `SELECT * FROM pay_attempts WHERE shop_id=? AND status='waiting' AND provider='freeqr' ORDER BY id`).bind(sid).all()).results;
  const inWindow = (a) => t >= a.created_at - 2 * 60e3 && t <= a.expires_at + 30 * 60e3;
  let match = waiting.find((a) => payPaise(a.amount_pay) === payPaise(parsed.amount) && inWindow(a)) || null;
  let via = isEmail ? 'gmail-exact' : 'alert-exact';
  if (!match) {
    const byBase = waiting.filter((a) => payPaise(a.amount_base) === payPaise(parsed.amount) && inWindow(a));
    if (byBase.length === 1) { match = byBase[0]; via = isEmail ? 'gmail-base' : 'alert-base'; }
  }
  if (!match) { await ins('unmatched'); return { ok: true, matched: false, status: 'unmatched', amount: parsed.amount }; }
  if (match.status === 'expired') { await DB.prepare(`UPDATE pay_attempts SET status='waiting' WHERE id=? AND status='expired'`).bind(match.id).run(); match.status = 'waiting'; }
  const limit = money(settings.pay_auto_limit) || 0;
  // FamPay alerts are never the only path for bigger amounts: above the auto limit (or ₹5,000 when no limit is set) they wait for the owner's OK
  const famAlert = parsed.bank === 'FAMPAY' || /fam/i.test(String(sender || ''));
  const effLimit = famAlert && payReceiverOf(settings) === 'fampay' ? (limit > 0 ? limit : 5000) : limit;
  if (effLimit > 0 && match.amount_base > effLimit) {
    await ins('held', match.id);
    await notify(DB, sid, 'owner', 'Payment needs your OK', `${rs(match.amount_base)} received but above your auto-approve limit. Open Payments to confirm.`, 'payment', 'pay:' + match.id);
    return { ok: true, matched: false, status: 'held', attempt_id: match.id };
  }
  await ins('matched', match.id);
  const r = await paySettle(DB, shop, settings, match, via, parsed.utr, '');
  return { ok: true, matched: r.ok, status: r.ok ? 'paid' : 'unmatched', attempt_id: match.id };
}
// ---- PhonePe Payment Gateway v2 (Standard Checkout) ----
const ppBase = (settings) => String(settings.pp_env || 'prod') === 'uat' ? 'https://api-preprod.phonepe.com/apis/pg-sandbox' : 'https://api.phonepe.com/apis/hermes';
async function ppToken(DB, shop, settings) {
  const cached = String(settings.pp_token || '');
  if (cached) { const [tok, exp] = cached.split('|'); if (tok && Number(exp) > now() + 60e3) return { ok: true, token: tok }; }
  const body = new URLSearchParams({ client_id: String(settings.pp_client_id || '').trim(), client_version: String(settings.pp_client_version || '1').trim(), client_secret: String(settings.pp_client_secret || '').trim(), grant_type: 'client_credentials' });
  const r = await io.fetch(ppBase(settings) + '/v1/oauth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: body.toString() });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || !j.access_token) return { ok: false, error: 'PhonePe login failed. Check Client ID/Secret in Settings.' };
  await setShopSetting(DB, shop.id, 'pp_token', j.access_token + '|' + ((j.expires_at ? j.expires_at * 1000 : now() + 3600e3)));
  return { ok: true, token: j.access_token };
}
async function ppCreateOrder(DB, shop, settings, attempt, origin) {
  const tk = await ppToken(DB, shop, settings); if (!tk.ok) return tk;
  const r = await io.fetch(ppBase(settings) + '/pg/checkout/v2/pay', { method: 'POST', headers: { authorization: 'O-Bearer ' + tk.token, 'content-type': 'application/json' },
    body: JSON.stringify({ merchantOrderId: attempt.merchant_ref, amount: payPaise(attempt.amount_base), expireAfter: 900, metaInfo: { udf1: String(shop.id), udf2: attempt.kind }, paymentFlow: { type: 'PG_CHECKOUT', merchantUrls: { redirectUrl: origin + '/s/' + shop.slug + '/pay-return?attempt=' + attempt.id } } }) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || !j.redirectUrl) return { ok: false, error: 'PhonePe could not start the payment. Check gateway settings.' };
  await DB.prepare(`UPDATE pay_attempts SET provider_ref=? WHERE id=?`).bind(j.orderId || attempt.merchant_ref, attempt.id).run();
  return { ok: true, redirect_url: j.redirectUrl };
}
async function ppStatus(DB, shop, settings, attempt) {
  const tk = await ppToken(DB, shop, settings); if (!tk.ok) return tk;
  const r = await io.fetch(ppBase(settings) + '/pg/checkout/v2/order/' + encodeURIComponent(attempt.merchant_ref) + '/status', { headers: { authorization: 'O-Bearer ' + tk.token } });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) return { ok: false, error: 'PhonePe status check failed' };
  const state = String(j.state || '').toUpperCase();
  if (state === 'COMPLETED' && Number(j.amount) === payPaise(attempt.amount_base)) {
    const pd = (j.paymentDetails && j.paymentDetails[0]) || {};
    return paySettle(DB, shop, settings, attempt, 'phonepe-status', String(pd.transactionId || ''), '');
  }
  if (state === 'FAILED') { await DB.prepare(`UPDATE pay_attempts SET status='failed' WHERE id=? AND status='waiting'`).bind(attempt.id).run(); return { ok: true, status: 'failed' }; }
  return { ok: true, status: 'waiting' };
}
async function apiPhonePeWebhook(req, env, slug) {
  const DB = env.DB; const shop = await DB.prepare(`SELECT * FROM shops WHERE slug=?`).bind(slug).first(); if (!shop) return bad('Not found', 404);
  const settings = await shopSettings(DB, shop);
  const user = String(settings.pp_wh_user || '').trim(), pass = String(settings.pp_wh_pass || '').trim();
  if (!user || !pass) return bad('Webhook not set up', 403);
  const expect = await sha256hex(user + ':' + pass);
  if (!safeEq(expect, String(req.headers.get('authorization') || '').toLowerCase())) return bad('Bad signature', 403);
  const j = await req.json().catch(() => null); const p = j && j.payload; if (!p || !p.merchantOrderId) return json({ ok: true });
  const attempt = await DB.prepare(`SELECT * FROM pay_attempts WHERE merchant_ref=? AND shop_id=?`).bind(String(p.merchantOrderId), shop.id).first();
  if (!attempt || attempt.status !== 'waiting') return json({ ok: true });
  const state = String(p.state || '').toUpperCase();
  if ((j.event === 'checkout.order.completed' || state === 'COMPLETED') && Number(p.amount) === payPaise(attempt.amount_base)) {
    const pd = (p.paymentDetails && p.paymentDetails[0]) || {};
    await paySettle(DB, shop, settings, attempt, 'phonepe-webhook', String(pd.transactionId || ''), '');
  } else if (state === 'FAILED') await DB.prepare(`UPDATE pay_attempts SET status='failed' WHERE id=? AND status='waiting'`).bind(attempt.id).run();
  return json({ ok: true });
}
// ---- Paytm Payment Gateway (checksum-signed) ----
const ptBase = (settings) => String(settings.pt_env || 'prod') === 'uat' ? 'https://securegw-stage.paytm.in' : 'https://securegw.paytm.in';
async function ptAesKey(key) { return crypto.subtle.importKey('raw', new TextEncoder().encode(String(key).slice(0, 16).padEnd(16, ' ')), { name: 'AES-CBC' }, false, ['encrypt', 'decrypt']); }
async function ptChecksum(bodyStr, key) {
  const salt = randHex(2).slice(0, 4);
  const hash = await sha256hex(bodyStr + '|' + salt);
  const plain = new TextEncoder().encode(hash + salt);
  const iv = new TextEncoder().encode('@@@@&&&&####$$$$');
  const enc = await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, await ptAesKey(key), plain);
  return btoa(String.fromCharCode(...new Uint8Array(enc)));
}
async function ptVerify(bodyStr, key, checksum) {
  try {
    const iv = new TextEncoder().encode('@@@@&&&&####$$$$');
    const raw = Uint8Array.from(atob(String(checksum || '')), (c) => c.charCodeAt(0));
    const dec = await crypto.subtle.decrypt({ name: 'AES-CBC', iv }, await ptAesKey(key), raw);
    const s = new TextDecoder().decode(dec);
    const salt = s.slice(-4), hash = s.slice(0, -4);
    return safeEq(await sha256hex(bodyStr + '|' + salt), hash);
  } catch (_) { return false; }
}
async function ptCreateOrder(DB, shop, settings, attempt, origin) {
  const mid = String(settings.pt_mid || '').trim(), key = String(settings.pt_key || '').trim();
  const body = { requestType: 'Payment', mid, websiteName: String(settings.pt_env || 'prod') === 'uat' ? 'WEBSTAGING' : 'DEFAULT', orderId: attempt.merchant_ref, callbackUrl: origin + '/api/pay/paytm/callback/' + shop.slug, txnAmount: { value: attempt.amount_base.toFixed(2), currency: 'INR' }, userInfo: { custId: 'DK' + shop.id } };
  const sig = await ptChecksum(JSON.stringify(body), key);
  const r = await io.fetch(ptBase(settings) + '/theia/api/v1/initiateTransaction?mid=' + encodeURIComponent(mid) + '&orderId=' + encodeURIComponent(attempt.merchant_ref), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ body, head: { signature: sig } }) });
  const j = await r.json().catch(() => null);
  const token = j && j.body && j.body.txnToken;
  if (!r.ok || !token) return { ok: false, error: 'Paytm could not start the payment. Check MID/key in Settings.' };
  await DB.prepare(`UPDATE pay_attempts SET provider_ref=? WHERE id=?`).bind(token, attempt.id).run();
  return { ok: true, redirect_url: ptBase(settings) + '/theia/api/v1/showPaymentPage?mid=' + encodeURIComponent(mid) + '&orderId=' + encodeURIComponent(attempt.merchant_ref) + '&txnToken=' + encodeURIComponent(token) };
}
async function ptStatus(DB, shop, settings, attempt) {
  const mid = String(settings.pt_mid || '').trim(), key = String(settings.pt_key || '').trim();
  const body = { mid, orderId: attempt.merchant_ref };
  const sig = await ptChecksum(JSON.stringify(body), key);
  const r = await io.fetch(ptBase(settings) + '/v3/order/status', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ body, head: { signature: sig } }) });
  const j = await r.json().catch(() => null); const b = j && j.body;
  if (!r.ok || !b) return { ok: false, error: 'Paytm status check failed' };
  const st = String((b.resultInfo && b.resultInfo.resultStatus) || '').toUpperCase();
  if (st === 'TXN_SUCCESS' && payPaise(b.txnAmount) === payPaise(attempt.amount_base)) return paySettle(DB, shop, settings, attempt, 'paytm-status', String(b.bankTxnId || b.txnId || ''), '');
  if (st === 'TXN_FAILURE') { await DB.prepare(`UPDATE pay_attempts SET status='failed' WHERE id=? AND status='waiting'`).bind(attempt.id).run(); return { ok: true, status: 'failed' }; }
  return { ok: true, status: 'waiting' };
}
async function apiPaytmCallback(req, env, slug) {
  const DB = env.DB; const shop = await DB.prepare(`SELECT * FROM shops WHERE slug=?`).bind(slug).first(); if (!shop) return bad('Not found', 404);
  const settings = await shopSettings(DB, shop);
  const key = String(settings.pt_key || '').trim(); if (!key) return bad('Not set up', 403);
  const form = await req.formData().catch(() => null); if (!form) return bad('Bad callback');
  const p = {}; for (const [k, v] of form.entries()) p[k] = String(v);
  const checksum = p.CHECKSUMHASH || ''; delete p.CHECKSUMHASH;
  const bodyStr = Object.keys(p).sort().map((k) => k + '=' + p[k]).join('|');
  if (!(await ptVerify(bodyStr, key, checksum))) return bad('Bad signature', 403);
  const attempt = await DB.prepare(`SELECT * FROM pay_attempts WHERE merchant_ref=? AND shop_id=?`).bind(String(p.ORDERID || ''), shop.id).first();
  if (attempt && attempt.status === 'waiting') {
    if (String(p.STATUS || '').toUpperCase() === 'TXN_SUCCESS' && payPaise(p.TXNAMOUNT) === payPaise(attempt.amount_base)) await paySettle(DB, shop, settings, attempt, 'paytm-callback', String(p.BANKTXNID || p.TXNID || ''), '');
    else if (String(p.STATUS || '').toUpperCase() === 'TXN_FAILURE') await DB.prepare(`UPDATE pay_attempts SET status='failed' WHERE id=? AND status='waiting'`).bind(attempt.id).run();
  }
  const dest = attempt && attempt.kind === 'order' && attempt.ref_token ? '/o/' + attempt.ref_token : '/s/' + shop.slug;
  return new Response(null, { status: 302, headers: headers({ location: dest, 'cache-control': 'no-store' }) });
}
// ---- shared start/status used by store pages + app ----
async function payStart(DB, shop, settings, target, origin) {
  const method = payMethodOf(settings);
  if (method === 'manual' || !payReady(settings)) return { ok: false, error: 'Auto payment is not set up for this shop' };
  const c = await payCreateAttempt(DB, shop, settings, target); if (!c.ok) return c;
  const a = c.attempt;
  const out = { ok: true, attempt_id: a.id, provider: a.provider, amount_base: a.amount_base, amount_pay: a.amount_pay, merchant_ref: a.merchant_ref, expires_at: a.expires_at, status: a.status, upi_link: '', redirect_url: '' };
  if (a.status === 'paid') return out;
  if (a.provider === 'freeqr') out.upi_link = payUpiLink(settings, shop, a, target.note);
  else if (a.provider === 'phonepe') { const r = await ppCreateOrder(DB, shop, settings, a, origin); if (!r.ok) return r; out.redirect_url = r.redirect_url; }
  else if (a.provider === 'paytm') { const r = await ptCreateOrder(DB, shop, settings, a, origin); if (!r.ok) return r; out.redirect_url = r.redirect_url; }
  return out;
}
async function payCheckStatus(DB, shop, settings, attemptId) {
  const a = await DB.prepare(`SELECT * FROM pay_attempts WHERE id=? AND shop_id=?`).bind(Number(attemptId), shop.id).first();
  if (!a) return { ok: false, error: 'Payment not found', status: 404 };
  if (a.status === 'waiting' && a.expires_at < now()) { await DB.prepare(`UPDATE pay_attempts SET status='expired' WHERE id=?`).bind(a.id).run(); a.status = 'expired'; }
  if (a.status === 'waiting' && a.provider === 'phonepe') await ppStatus(DB, shop, settings, a);
  if (a.status === 'waiting' && a.provider === 'paytm') await ptStatus(DB, shop, settings, a);
  const fresh = await DB.prepare(`SELECT * FROM pay_attempts WHERE id=?`).bind(a.id).first();
  return { ok: true, status: fresh.status, paid: fresh.status === 'paid', amount_pay: fresh.amount_pay, amount_base: fresh.amount_base, utr: fresh.utr || '', paid_at: fresh.paid_at };
}
// ---- alert webhook (native app with per-shop token; no session needed) ----
async function apiPayAlert(req, env, slug) {
  const DB = env.DB; const shop = await DB.prepare(`SELECT * FROM shops WHERE slug=?`).bind(slug).first(); if (!shop) return bad('Not found', 404);
  const settings = await shopSettings(DB, shop);
  const token = String(settings.pay_alert_token || '');
  if (!token || !safeEq(token, String(req.headers.get('x-pay-token') || ''))) return bad('Bad token', 403);
  if (!(await rateOk(DB, 'payalert:' + shop.id, 120, 60e3))) return bad('Too many alerts', 429);
  const b = await body(req); if (!b) return bad('Bad request');
  if (b.source === 'gmail' || b.subject || b.body) {
    const subject = str(b.subject || '', 300), emailBody = String(b.body || b.text || '');
    if (!subject && !emailBody.trim()) return bad('Bad request');
    if (!payEmailSenderOk(b.sender || '')) return json({ ok: true, matched: false, status: 'rejected', reason: 'sender' });
    const r = await payIngestAlert(DB, shop, settings, { source: 'gmail', sender: b.sender || '', text: payEmailText(subject, emailBody), subject, messageId: b.message_id || b.messageId || '', eventAt: payEventAt(b.received_at || b.receivedAt) });
    return json(r);
  }
  if (!b.text) return bad('Bad request');
  const r = await payIngestAlert(DB, shop, settings, { source: b.source || 'notification', sender: b.sender || '', text: b.text });
  return json(r);
}
// ---- app (owner) payment APIs ----
async function apiAppPay(req, env, ses, path, method, url) {
  const DB = env.DB; const sid = ses.shop.id; const shop = ses.shop; const settings = await shopSettings(DB, shop);
  const b = method === 'GET' ? null : await body(req);
  if (path === '/api/app/pay/collect' && method === 'POST') {
    let target = null;
    if (b && b.bill_id) {
      const bl = await DB.prepare(`SELECT * FROM bills WHERE id=? AND shop_id=?`).bind(Number(b.bill_id), sid).first();
      if (!bl) return bad('Bill not found', 404);
      let due = bl.status === 'hold' ? bl.total : bl.due;
      if (!(due > 0)) {
        // fresh UPI bills are saved paid=total; collect verifies the counter payment unless one already verified it
        if (bl.pay_mode !== 'upi' || bl.status === 'void') return bad('This bill is already paid');
        const verified = await DB.prepare(`SELECT id FROM pay_attempts WHERE shop_id=? AND kind='bill' AND ref_id=? AND status='paid'`).bind(sid, bl.id).first();
        if (verified) return bad('Payment already verified for this bill');
        due = bl.total;
      }
      target = { kind: 'bill', ref_id: bl.id, ref_token: bl.token, amount_base: due, note: 'Bill ' + bl.no };
    } else if (b && b.order_id) {
      const o = await DB.prepare(`SELECT * FROM orders WHERE id=? AND shop_id=?`).bind(Number(b.order_id), sid).first();
      if (!o) return bad('Order not found', 404);
      if (o.pay_status === 'paid') return bad('This order is already paid');
      target = { kind: 'order', ref_id: o.id, ref_token: o.token, amount_base: o.total, note: 'Order ' + o.no };
    } else if (b && b.party_id && money(b.amount) > 0) {
      target = { kind: 'baki', ref_id: Number(b.party_id), amount_base: money(b.amount), note: 'Baki payment' };
    } else return bad('Pick a bill or order to collect');
    if (payMethodOf(settings) === 'manual') {
      // manual mode still gets a collect screen: exact-amount QR + UPI-apps button, owner confirms by hand (alerts never auto-match these)
      if (!validUpiId(settings.upi_id)) return bad('Add your UPI ID in Settings first, or turn on Free QR Auto-Verify.');
      const c = await payCreateAttempt(DB, shop, settings, { ...target, provider: 'manual' });
      if (!c.ok) return bad(c.error);
      const a = c.attempt;
      return json({ ok: true, attempt_id: a.id, provider: 'manual', amount_base: a.amount_base, amount_pay: a.amount_pay, merchant_ref: a.merchant_ref, expires_at: a.expires_at, status: a.status, upi_link: payUpiLink(settings, shop, a, target.note), redirect_url: '' });
    }
    const r = await payStart(DB, shop, settings, target, url.origin);
    return r.ok ? json(r) : bad(r.error);
  }
  if (path === '/api/app/pay/attempt' && method === 'GET') {
    const r = await payCheckStatus(DB, shop, settings, url.searchParams.get('id'));
    return r.ok ? json(r) : bad(r.error, r.status || 400);
  }
  if (path === '/api/app/pay/attempts' && method === 'GET') {
    await payExpireOld(DB, sid);
    const rows = (await DB.prepare(`SELECT * FROM pay_attempts WHERE shop_id=? ORDER BY id DESC LIMIT 100`).bind(sid).all()).results;
    const alerts = (await DB.prepare(`SELECT * FROM pay_alerts WHERE shop_id=? ORDER BY id DESC LIMIT 50`).bind(sid).all()).results;
    const inflow = await payMonthInflow(DB, sid);
    const lastGmail = alerts.find((a) => a.source === 'gmail');
    return json({ ok: true, attempts: rows, alerts, method: payMethodOf(settings), ready: payReady(settings), receiver: payReceiverOf(settings), month_inflow: inflow, fam_fee: famFeeEstimate(inflow), gmail_last_at: lastGmail ? lastGmail.created_at : 0, gmail_last_status: lastGmail ? lastGmail.status : '', gmail_endpoint: '/api/pay/alert/' + shop.slug });
  }
  if (path === '/api/app/pay/attempt-cancel' && method === 'POST') {
    await DB.prepare(`UPDATE pay_attempts SET status='cancelled' WHERE id=? AND shop_id=? AND status='waiting'`).bind(Number(b && b.id), sid).run();
    return json({ ok: true });
  }
  if (path === '/api/app/pay/attempt-confirm' && method === 'POST') {
    const a = await DB.prepare(`SELECT * FROM pay_attempts WHERE id=? AND shop_id=?`).bind(Number(b && b.id), sid).first();
    if (!a) return bad('Payment not found', 404);
    if (a.status === 'paid') return json({ ok: true, status: 'paid' });
    if (a.status !== 'waiting') { await DB.prepare(`UPDATE pay_attempts SET status='waiting' WHERE id=?`).bind(a.id).run(); a.status = 'waiting'; }
    const r = await paySettle(DB, shop, settings, a, 'manual-confirm', String((b && b.utr) || ''), '');
    await audit(DB, ses, 'payment', 'confirm', 'pay:' + a.id, 'Manual payment confirm ' + rs(a.amount_base));
    return r.ok ? json({ ok: true, status: 'paid' }) : bad(r.error);
  }
  if (path === '/api/app/pay/alert' && method === 'POST') {
    if (!b || !b.text) return bad('Bad request');
    return json(await payIngestAlert(DB, shop, settings, { source: b.source || 'notification', sender: b.sender || '', text: b.text }));
  }
  if (path === '/api/app/pay/paste-alert' && method === 'POST') {
    if (!b || !b.text) return bad('Paste the bank SMS or notification text');
    return json(await payIngestAlert(DB, shop, settings, { source: 'paste', sender: b.sender || '', text: b.text }));
  }
  if (path === '/api/app/pay/alert-token' && method === 'POST') {
    const token = 'dkpay_' + randHex(20);
    await setShopSetting(DB, sid, 'pay_alert_token', token);
    await audit(DB, ses, 'payment', 'alert-token', null, 'Payment alert token regenerated');
    return json({ ok: true, token });
  }
  if (path === '/api/app/pay/test' && method === 'POST') {
    const prov = String((b && b.provider) || '');
    if (prov === 'freeqr') {
      if (!validUpiId(settings.upi_id)) return bad('UPI ID is not set. Add your UPI ID first.');
      const c = await payCreateAttempt(DB, shop, settings, { kind: 'test', amount_base: 1, provider: 'freeqr' });
      if (!c.ok) return bad(c.error);
      const a = c.attempt;
      return json({ ok: true, message: 'Pay ₹1 with any UPI app — this screen will confirm by itself.', attempt_id: a.id, amount_pay: a.amount_pay, upi_link: payUpiLink(settings, shop, a, 'Dokanly test payment') });
    }
    if (prov === 'phonepe') {
      if (!payReady({ ...settings, pay_method: 'phonepe' })) return bad('Add PhonePe Client ID and Client Secret first.');
      await setShopSetting(DB, sid, 'pp_token', '');
      const tk = await ppToken(DB, shop, { ...settings, pp_token: '' });
      return tk.ok ? json({ ok: true, message: 'PhonePe connection OK ✓' }) : bad(tk.error);
    }
    if (prov === 'paytm') {
      if (!payReady({ ...settings, pay_method: 'paytm' })) return bad('Add Paytm MID and Merchant Key first.');
      const a = { merchant_ref: 'DKTEST' + randHex(4).toUpperCase(), amount_base: 1 };
      const r = await ptStatus(DB, shop, settings, a);
      return r.ok || /status check failed/.test(r.error || '') ? json({ ok: true, message: 'Paytm keys accepted (test order not found is normal) ✓' }) : bad(r.error);
    }
    return bad('Pick a provider to test');
  }
  return null;
}

// ---- gateway return landing (PhonePe redirect / Paytm fallback): verify then bounce to the order page ----
async function payReturnPage(req, env, c, url) {
  const DB = env.DB; const id = Number(url.searchParams.get('attempt'));
  const a = id ? await DB.prepare(`SELECT * FROM pay_attempts WHERE id=? AND shop_id=?`).bind(id, c.shop.id).first() : null;
  if (a) await payCheckStatus(DB, c.shop, c.s, a.id);
  const dest = a && a.kind === 'order' && a.ref_token ? '/o/' + a.ref_token : a && a.kind === 'bill' && a.ref_token ? '/b/' + a.ref_token : c.base;
  return new Response(null, { status: 302, headers: headers({ location: dest, 'cache-control': 'no-store' }) });
}
// ---- public pay endpoints (store checkout / order page / bill page) ----
async function apiPublicPay(req, env, shop, settings, sub, method, url) {
  const DB = env.DB; const sid = shop.id;
  if (sub === 'pay-start' && method === 'POST') {
    if (!sameOrigin(req)) return bad('Bad origin', 403);
    if (!(await rateOk(DB, 'paystart:' + await ipKey(req), 30, 15 * 60e3))) return bad('Too many tries. Wait a few minutes.', 429);
    const b = await body(req); if (!b) return bad('Bad request');
    let target = null;
    if (b.group_token) {
      const g = await DB.prepare(`SELECT * FROM order_groups WHERE token=?`).bind(String(b.group_token)).first(); if (!g) return bad('Order group not found', 404);
      target = { kind: 'group', ref_token: g.token, amount_base: g.total, note: 'Group order' };
    } else if (b.bill_token) {
      const bl = await DB.prepare(`SELECT * FROM bills WHERE token=? AND shop_id=?`).bind(String(b.bill_token), sid).first(); if (!bl) return bad('Bill not found', 404);
      const due = bl.status === 'hold' ? bl.total : bl.due; if (!(due > 0)) return bad('This bill is already paid');
      target = { kind: 'bill', ref_id: bl.id, ref_token: bl.token, amount_base: due, note: 'Bill ' + bl.no };
    } else {
      const o = await DB.prepare(`SELECT * FROM orders WHERE token=? AND shop_id=?`).bind(String(b.token || ''), sid).first(); if (!o) return bad('Order not found', 404);
      if (o.pay_status === 'paid') return bad('This order is already paid');
      const advanceDue = o.pay_method === 'cod' && String(settings.cod_partial_on) === '1' && o.status === 'placed' && o.pay_status === 'cod' ? r2(o.total * Math.min(90, Math.max(1, Number(settings.cod_partial_pct) || 20)) / 100) : 0;
      target = { kind: 'order', ref_id: o.id, ref_token: o.token, amount_base: advanceDue > 0 ? advanceDue : o.total, note: 'Order ' + o.no };
    }
    const r = await payStart(DB, shop, settings, target, url.origin);
    return r.ok ? json(r) : bad(r.error);
  }
  if (sub === 'pay-status' && method === 'GET') {
    const r = await payCheckStatus(DB, shop, settings, url.searchParams.get('attempt'));
    return r.ok ? json(r) : bad(r.error, r.status || 400);
  }
  return null;
}
