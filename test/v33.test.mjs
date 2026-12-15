import test from 'node:test'; import assert from 'node:assert/strict';
import { boot, bootPlatform, signup, item, setShop, ORIGIN } from './helpers.mjs';

// v2.0.6 — payment gateway: free QR auto-verify + PhonePe/Paytm (mocked providers)

const addr = { name: 'Test Buyer', phone: '9876543211', address: 'House 1, Main Road', city: 'Demo Town', pin: '700001', state: 'West Bengal' };

test('v33 alert parser: bank formats, debit/OTP rejection', async () => {
  const { I } = await boot();
  const p = I.parsePayAlert;
  assert.deepEqual(p('Rs.500.37 credited to your A/c XX1234 on 08-12-26 by UPI. UTR 412345678901 -SBI', 'VM-SBIINB'), { amount: 500.37, utr: '412345678901', bank: 'SBI' });
  assert.equal(p('INR 1,250.00 credited to HDFC Bank A/c **5678 via UPI. UPI Ref No 512345678902', 'AD-HDFCBK').amount, 1250);
  assert.equal(p('Your ICICI Bank account has been credited with Rs 250.11. Info: UPI/612345678903', 'ICICIB').utr, '612345678903');
  assert.equal(p('Rs 99.05 received in your BharatPe account from Rahul. Txn ID 712345678904', 'BharatPe').amount, 99.05);
  assert.equal(p('Payment received: ₹750.50 from Amit via UPI. UTR: 812345678905', 'Paytm Business').utr, '812345678905');
  assert.equal(p('Rs.500 debited from your account towards UPI payment. UTR 412345678901', 'VM-SBIINB'), null);
  assert.equal(p('Your OTP is 123456. Do not share it with anyone.', 'VM-SBIINB'), null);
  assert.equal(p('Available balance is Rs.5,432.10 in your account', 'VM-SBIINB'), null);
  assert.equal(p('Payment of Rs.200 failed. Amount will be refunded.', 'PhonePe'), null);
  assert.equal(p('hello there', ''), null);
});

test('v33 free QR: unique amount, alert auto-pays order, duplicates and fakes rejected', async () => {
  const b = await bootPlatform();
  const c = await signup(b);
  await setShop(c, { upi_id: 'bagbul@ybl', upi_name: 'Bagbul Shops', pay_method: 'freeqr' });
  const pid = await item(c, { sell_price: 500, mrp: 500, stock: 5 });
  const cust = b.client();
  const slug = (await c.req('/api/app/me')).json.shop.slug;
  const ord = await cust.req(`/api/s/${slug}/order`, { method: 'POST', body: { ...addr, method: 'upi', items: [{ id: pid, qty: 1 }] } });
  assert.equal(ord.status, 200, ord.text);
  const token = ord.json.token;
  const st = await cust.req(`/api/s/${slug}/pay-start`, { method: 'POST', body: { token } });
  assert.equal(st.status, 200, st.text);
  assert.equal(st.json.provider, 'freeqr');
  assert.ok(st.json.amount_pay > 500 && st.json.amount_pay < 501, 'paise-tagged amount');
  assert.match(st.json.upi_link, /upi:\/\/pay\?/);
  assert.match(st.json.upi_link, /tr=DK/);
  const amt = st.json.amount_pay.toFixed(2);
  // wrong amount alert does not pay
  const bad = await c.req('/api/app/pay/paste-alert', { method: 'POST', body: { text: `Rs.499.00 credited to your account. UTR 111111111111` } });
  assert.equal(bad.json.matched, false);
  // exact alert pays + confirms
  const ok = await c.req('/api/app/pay/paste-alert', { method: 'POST', body: { text: `Rs.${amt} credited to your A/c XX1234 by UPI. UTR 412345678901 -SBI`, sender: 'VM-SBIINB' } });
  assert.equal(ok.json.matched, true, ok.text);
  const ps = await cust.req(`/api/s/${slug}/pay-status?attempt=${st.json.attempt_id}`);
  assert.equal(ps.json.paid, true);
  const orders = await c.req('/api/app/orders');
  const o = orders.json.orders.find((x) => x.token === token);
  assert.equal(o.pay_status, 'paid'); assert.equal(o.status, 'confirmed');
  // same alert again = duplicate, no double settle
  const dup = await c.req('/api/app/pay/paste-alert', { method: 'POST', body: { text: `Rs.${amt} credited to your A/c XX1234 by UPI. UTR 412345678901 -SBI`, sender: 'VM-SBIINB' } });
  assert.equal(dup.json.status, 'duplicate');
  // same UTR with different text also rejected
  const dup2 = await c.req('/api/app/pay/paste-alert', { method: 'POST', body: { text: `INR ${amt} received via UPI Ref No 412345678901`, sender: 'AD-HDFCBK' } });
  assert.equal(dup2.json.matched, false);
});

test('v33 free QR: two waiting bills get different paise tags; bill collect settles due', async () => {
  const b = await bootPlatform();
  const c = await signup(b);
  await setShop(c, { upi_id: 'bagbul@ybl', pay_method: 'freeqr' });
  const pid = await item(c, { sell_price: 200, stock: 10 });
  const mk = async () => (await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: pid, qty: 1 }], pay_mode: 'due', customer_name: 'Rahul', phone: '9876543210' } })).json;
  const b1 = await mk(); const b2 = await mk();
  const a1 = await c.req('/api/app/pay/collect', { method: 'POST', body: { bill_id: b1.id } });
  const a2 = await c.req('/api/app/pay/collect', { method: 'POST', body: { bill_id: b2.id } });
  assert.equal(a1.status, 200, a1.text); assert.equal(a2.status, 200, a2.text);
  assert.notEqual(a1.json.amount_pay, a2.json.amount_pay);
  const ok = await c.req('/api/app/pay/paste-alert', { method: 'POST', body: { text: `Rs.${a2.json.amount_pay.toFixed(2)} credited. UTR 222222222222` } });
  assert.equal(ok.json.matched, true);
  const bills = await c.req('/api/app/bills?day=' + new Date().toISOString().slice(0, 10));
  const bb2 = bills.json.bills.find((x) => x.id === b2.id); const bb1 = bills.json.bills.find((x) => x.id === b1.id);
  assert.equal(bb2.due, 0); assert.equal(bb1.due, 200);
  // manual confirm fallback for the other bill
  const conf = await c.req('/api/app/pay/attempt-confirm', { method: 'POST', body: { id: a1.json.attempt_id } });
  assert.equal(conf.json.status, 'paid');
});

test('v33 auto limit holds big payments for owner OK', async () => {
  const b = await bootPlatform();
  const c = await signup(b);
  await setShop(c, { upi_id: 'bagbul@ybl', pay_method: 'freeqr', pay_auto_limit: '100' });
  const pid = await item(c, { sell_price: 500, mrp: 500, stock: 5 });
  const slug = (await c.req('/api/app/me')).json.shop.slug;
  const cust = b.client();
  const ord = await cust.req(`/api/s/${slug}/order`, { method: 'POST', body: { ...addr, method: 'upi', items: [{ id: pid, qty: 1 }] } });
  const st = await cust.req(`/api/s/${slug}/pay-start`, { method: 'POST', body: { token: ord.json.token } });
  const r = await c.req('/api/app/pay/paste-alert', { method: 'POST', body: { text: `Rs.${st.json.amount_pay.toFixed(2)} credited. UTR 333333333333` } });
  assert.equal(r.json.status, 'held');
  const ps = await cust.req(`/api/s/${slug}/pay-status?attempt=${st.json.attempt_id}`);
  assert.equal(ps.json.paid, false);
});

test('v33 alert token webhook: token required, per-shop isolation', async () => {
  const b = await bootPlatform();
  const c1 = await signup(b); const c2 = await signup(b);
  await setShop(c1, { upi_id: 'one@ybl', pay_method: 'freeqr' });
  await setShop(c2, { upi_id: 'two@ybl', pay_method: 'freeqr' });
  const slug1 = (await c1.req('/api/app/me')).json.shop.slug;
  const slug2 = (await c2.req('/api/app/me')).json.shop.slug;
  const tok = await c1.req('/api/app/pay/alert-token', { method: 'POST', body: {} });
  assert.equal(tok.status, 200, tok.text);
  const pid = await item(c1, { sell_price: 100, stock: 5 });
  const cust = b.client();
  const ord = await cust.req(`/api/s/${slug1}/order`, { method: 'POST', body: { ...addr, method: 'upi', items: [{ id: pid, qty: 1 }] } });
  const st = await cust.req(`/api/s/${slug1}/pay-start`, { method: 'POST', body: { token: ord.json.token } });
  const text = `Rs.${st.json.amount_pay.toFixed(2)} credited. UTR 444444444444`;
  const noTok = await cust.req(`/api/pay/alert/${slug1}`, { method: 'POST', body: { source: 'sms', sender: 'VM-SBIINB', text } });
  assert.equal(noTok.status, 403);
  const wrongShop = await cust.req(`/api/pay/alert/${slug2}`, { method: 'POST', headers: { 'x-pay-token': tok.json.token }, body: { source: 'sms', sender: 'VM-SBIINB', text } });
  assert.equal(wrongShop.status, 403);
  const ok = await cust.req(`/api/pay/alert/${slug1}`, { method: 'POST', headers: { 'x-pay-token': tok.json.token }, body: { source: 'sms', sender: 'VM-SBIINB', text } });
  assert.equal(ok.json.matched, true, ok.text);
  // secrets never echo back in settings
  const me = await c1.req('/api/app/me');
  assert.equal(me.json.settings.pay_alert_token, '');
  assert.equal(me.json.settings.pay_alert_token_set, true);
});

test('v34 gmail email alerts: credit email auto-pays, debit/OTP rejected, duplicate + token + isolation', async () => {
  const b = await bootPlatform();
  const c1 = await signup(b); const c2 = await signup(b);
  await setShop(c1, { upi_id: 'gmailone@ybl', pay_method: 'freeqr' });
  await setShop(c2, { upi_id: 'gmailtwo@ybl', pay_method: 'freeqr' });
  const slug1 = (await c1.req('/api/app/me')).json.shop.slug;
  const slug2 = (await c2.req('/api/app/me')).json.shop.slug;
  const tok = await c1.req('/api/app/pay/alert-token', { method: 'POST', body: {} });
  const H = { 'x-pay-token': tok.json.token };
  const pid = await item(c1, { sell_price: 200, stock: 5 });
  const cust = b.client();
  const ord = await cust.req(`/api/s/${slug1}/order`, { method: 'POST', body: { ...addr, method: 'upi', items: [{ id: pid, qty: 1 }] } });
  const st = await cust.req(`/api/s/${slug1}/pay-start`, { method: 'POST', body: { token: ord.json.token } });
  const amt = st.json.amount_pay.toFixed(2);
  const mail = { source: 'gmail', sender: 'BharatPe <alerts@bharatpe.com>', subject: 'Payment received on BharatPe', body: `Dear merchant, Rs.${amt} credited to your BharatPe account. UPI Ref No: 555555555555. SecretBodyPhraseXYZ. Available balance Rs.9999.00`, message_id: 'msg-abc-1', received_at: Date.now() };
  const wrongTok = await cust.req(`/api/pay/alert/${slug1}`, { method: 'POST', headers: { 'x-pay-token': 'dkpay_wrong' }, body: mail });
  assert.equal(wrongTok.status, 403);
  const wrongShop = await cust.req(`/api/pay/alert/${slug2}`, { method: 'POST', headers: H, body: mail });
  assert.equal(wrongShop.status, 403);
  const ok = await cust.req(`/api/pay/alert/${slug1}`, { method: 'POST', headers: H, body: mail });
  assert.equal(ok.json.matched, true, ok.text);
  const ps = await cust.req(`/api/s/${slug1}/pay-status?attempt=${st.json.attempt_id}`);
  assert.equal(ps.json.paid, true);
  const orders = await c1.req('/api/app/orders');
  const o = orders.json.orders.find((x) => x.token === ord.json.token);
  assert.equal(o.pay_status, 'paid');
  assert.notEqual(o.status, 'placed');
  const dup = await cust.req(`/api/pay/alert/${slug1}`, { method: 'POST', headers: H, body: mail });
  assert.equal(dup.json.status, 'duplicate');
  const debit = await cust.req(`/api/pay/alert/${slug1}`, { method: 'POST', headers: H, body: { source: 'gmail', sender: 'alerts@sbi.co.in', subject: 'Debit alert', body: 'Rs.500.00 debited from your account. UTR 666666666666', message_id: 'msg-debit-1' } });
  assert.equal(debit.json.status, 'rejected');
  const otp = await cust.req(`/api/pay/alert/${slug1}`, { method: 'POST', headers: H, body: { source: 'gmail', sender: 'alerts@hdfcbank.net', subject: 'Your OTP', body: '123456 is your one time password. Do not share it with anyone.', message_id: 'msg-otp-1' } });
  assert.equal(otp.json.status, 'rejected');
  const badSender = await cust.req(`/api/pay/alert/${slug1}`, { method: 'POST', headers: H, body: { source: 'gmail', sender: 'promo@example.com', subject: 'Payment received', body: `Rs.${amt} credited. UTR 777777777777`, message_id: 'msg-bad-1' } });
  assert.equal(badSender.json.status, 'rejected');
  const atts = await c1.req('/api/app/pay/attempts');
  assert.equal(atts.json.gmail_endpoint, '/api/pay/alert/' + slug1);
  assert.ok(atts.json.gmail_last_at > 0);
  const gmailAlert = atts.json.alerts.find((a) => a.source === 'gmail' && a.status === 'matched');
  assert.ok(gmailAlert, 'gmail alert stored');
  assert.ok(!String(gmailAlert.raw_excerpt).includes('SecretBodyPhraseXYZ'), 'email body must not be stored');
});

test('v33 PhonePe: create order + webhook settle; bad webhook signature rejected', async () => {
  const b = await bootPlatform();
  const c = await signup(b);
  await setShop(c, { upi_id: 'bagbul@ybl', pay_method: 'phonepe', pp_client_id: 'CID', pp_client_secret: 'SECRET', pp_wh_user: 'whuser', pp_wh_pass: 'whpass' });
  const slug = (await c.req('/api/app/me')).json.shop.slug;
  b.I.mock = (u) => {
    if (u.includes('/v1/oauth/token')) return new Response(JSON.stringify({ access_token: 'tok123', expires_at: Math.floor(Date.now() / 1000) + 3600 }), { status: 200, headers: { 'content-type': 'application/json' } });
    if (u.includes('/pg/checkout/v2/pay')) return new Response(JSON.stringify({ orderId: 'OMO123', redirectUrl: 'https://phonepe.example/pay' }), { status: 200, headers: { 'content-type': 'application/json' } });
    return new Response('{}', { status: 200 });
  };
  const pid = await item(c, { sell_price: 300, mrp: 300, stock: 5 });
  const cust = b.client();
  const ord = await cust.req(`/api/s/${slug}/order`, { method: 'POST', body: { ...addr, method: 'phonepe', items: [{ id: pid, qty: 1 }] } });
  assert.equal(ord.status, 200, ord.text);
  const st = await cust.req(`/api/s/${slug}/pay-start`, { method: 'POST', body: { token: ord.json.token } });
  assert.equal(st.status, 200, st.text);
  assert.equal(st.json.redirect_url, 'https://phonepe.example/pay');
  const whBody = JSON.stringify({ event: 'checkout.order.completed', payload: { merchantOrderId: st.json.merchant_ref, state: 'COMPLETED', amount: 30000, paymentDetails: [{ transactionId: 'TXN9' }] } });
  const badWh = await cust.req(`/api/pay/phonepe/webhook/${slug}`, { method: 'POST', headers: { authorization: 'deadbeef', 'content-type': 'application/json' }, body: whBody });
  assert.equal(badWh.status, 403);
  const crypto = await import('node:crypto');
  const sig = crypto.createHash('sha256').update('whuser:whpass').digest('hex');
  const okWh = await cust.req(`/api/pay/phonepe/webhook/${slug}`, { method: 'POST', headers: { authorization: sig, 'content-type': 'application/json' }, body: whBody });
  assert.equal(okWh.status, 200, okWh.text);
  const ps = await cust.req(`/api/s/${slug}/pay-status?attempt=${st.json.attempt_id}`);
  assert.equal(ps.json.paid, true);
  const orders = await c.req('/api/app/orders');
  assert.equal(orders.json.orders.find((x) => x.token === ord.json.token).pay_status, 'paid');
  // wrong amount webhook does not settle a second order
  const ord2 = await cust.req(`/api/s/${slug}/order`, { method: 'POST', body: { ...addr, method: 'phonepe', items: [{ id: pid, qty: 1 }] } });
  const st2 = await cust.req(`/api/s/${slug}/pay-start`, { method: 'POST', body: { token: ord2.json.token } });
  const wh2 = JSON.stringify({ event: 'checkout.order.completed', payload: { merchantOrderId: st2.json.merchant_ref, state: 'COMPLETED', amount: 100, paymentDetails: [{ transactionId: 'TXN10' }] } });
  await cust.req(`/api/pay/phonepe/webhook/${slug}`, { method: 'POST', headers: { authorization: sig, 'content-type': 'application/json' }, body: wh2 });
  const ps2 = await cust.req(`/api/s/${slug}/pay-status?attempt=${st2.json.attempt_id}`);
  assert.equal(ps2.json.paid, false);
});

test('v33 Paytm: checksum round-trip + callback settle; tamper rejected', async () => {
  const b = await bootPlatform();
  const c = await signup(b);
  const KEY = '1234567890abcdef';
  await setShop(c, { upi_id: 'bagbul@ybl', pay_method: 'paytm', pt_mid: 'MID123', pt_key: KEY });
  const slug = (await c.req('/api/app/me')).json.shop.slug;
  // checksum helpers round-trip
  const bodyStr = 'ORDERID=DK1|STATUS=TXN_SUCCESS';
  const sum = await b.I.ptChecksum(bodyStr, KEY);
  assert.equal(await b.I.ptVerify(bodyStr, KEY, sum), true);
  assert.equal(await b.I.ptVerify(bodyStr + 'X', KEY, sum), false);
  b.I.mock = (u) => {
    if (u.includes('initiateTransaction')) return new Response(JSON.stringify({ body: { txnToken: 'ttok' } }), { status: 200, headers: { 'content-type': 'application/json' } });
    if (u.includes('/v3/order/status')) return new Response(JSON.stringify({ body: { resultInfo: { resultStatus: 'PENDING' } } }), { status: 200, headers: { 'content-type': 'application/json' } });
    return new Response('{}', { status: 200 });
  };
  const pid = await item(c, { sell_price: 150, stock: 5 });
  const cust = b.client();
  const ord = await cust.req(`/api/s/${slug}/order`, { method: 'POST', body: { ...addr, method: 'paytm', items: [{ id: pid, qty: 1 }] } });
  assert.equal(ord.status, 200, ord.text);
  const st = await cust.req(`/api/s/${slug}/pay-start`, { method: 'POST', body: { token: ord.json.token } });
  assert.equal(st.status, 200, st.text);
  assert.match(st.json.redirect_url, /showPaymentPage/);
  const params = { ORDERID: st.json.merchant_ref, STATUS: 'TXN_SUCCESS', TXNAMOUNT: '150.00', BANKTXNID: 'BT1', MID: 'MID123' };
  const sorted = Object.keys(params).sort().map((k) => k + '=' + params[k]).join('|');
  const goodSum = await b.I.ptChecksum(sorted, KEY);
  const form = new URLSearchParams({ ...params, CHECKSUMHASH: goodSum }).toString();
  const badCb = await cust.req(`/api/pay/paytm/callback/${slug}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form.replace('150.00', '1.00') });
  assert.equal(badCb.status, 403);
  const okCb = await cust.req(`/api/pay/paytm/callback/${slug}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form });
  assert.equal(okCb.status, 302);
  const ps = await cust.req(`/api/s/${slug}/pay-status?attempt=${st.json.attempt_id}`);
  assert.equal(ps.json.paid, true);
});

test('v33 amendment: FamPay fee slabs + BharatPe default receiver', async () => {
  const { I } = await boot();
  assert.equal(I.famFeeEstimate(0), 0);
  assert.equal(I.famFeeEstimate(5000), 0);
  assert.equal(I.famFeeEstimate(5001), 39);
  assert.equal(I.famFeeEstimate(10000), 39);
  assert.equal(I.famFeeEstimate(10001), 49);
  assert.equal(I.famFeeEstimate(15001), 59);
  assert.equal(I.famFeeEstimate(60000), 119);
  assert.equal(I.payReceiverOf({}), 'bharatpe');
  assert.equal(I.payReceiverOf({ pay_receiver: 'fampay' }), 'fampay');
  assert.equal(I.payReceiverOf({ pay_receiver: 'junk' }), 'bharatpe');
  assert.equal(I.DEFAULTS.pay_receiver, 'bharatpe');
});

test('v33 amendment: ₹1 test attempt auto-confirms and counts out of inflow', async () => {
  const b = await bootPlatform();
  const c = await signup(b);
  await setShop(c, { upi_id: 'bagbul@ybl', pay_method: 'freeqr', pay_receiver: 'fampay' });
  const t = await c.req('/api/app/pay/test', { method: 'POST', body: { provider: 'freeqr' } });
  assert.equal(t.status, 200, t.text);
  assert.ok(t.json.attempt_id); assert.match(t.json.upi_link, /upi:\/\/pay\?/);
  const amt = t.json.amount_pay.toFixed(2);
  const ok = await c.req('/api/app/pay/paste-alert', { method: 'POST', body: { text: `Rs.${amt} credited to your account. UTR 666666666666` } });
  assert.equal(ok.json.matched, true, ok.text);
  const st = await c.req('/api/app/pay/attempt?id=' + t.json.attempt_id);
  assert.equal(st.json.paid, true);
  const list = await c.req('/api/app/pay/attempts');
  assert.equal(list.json.receiver, 'fampay');
  assert.equal(list.json.month_inflow, 0); // test payments never count toward the FamPay counter
  assert.equal(list.json.fam_fee, 0);
});

test('v33 contract: UPI bill collect verifies once; manual collect gives QR without auto-match', async () => {
  const b = await bootPlatform();
  const c = await signup(b);
  await setShop(c, { upi_id: 'bagbul@ybl', pay_method: 'freeqr' });
  const pid = await item(c, { sell_price: 200, mrp: 200, stock: 10 });
  const bill = (await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: pid, qty: 1 }], pay_mode: 'upi', paid: 200 } })).json;
  const a1 = await c.req('/api/app/pay/collect', { method: 'POST', body: { bill_id: bill.id } });
  assert.equal(a1.status, 200, a1.text);
  const ok = await c.req('/api/app/pay/paste-alert', { method: 'POST', body: { text: `Rs.${a1.json.amount_pay.toFixed(2)} credited. UTR 777777777777` } });
  assert.equal(ok.json.matched, true);
  const a2 = await c.req('/api/app/pay/collect', { method: 'POST', body: { bill_id: bill.id } });
  assert.equal(a2.status, 400);
  assert.match(a2.json.error, /already verified/);
  // manual mode: collect returns a QR attempt, alerts do not auto-match it, owner confirm settles
  await setShop(c, { pay_method: 'manual' });
  const bill2 = (await c.req('/api/app/bills', { method: 'POST', body: { items: [{ product_id: pid, qty: 1 }], pay_mode: 'due', customer_name: 'Rahul', phone: '9876543210' } })).json;
  const m1 = await c.req('/api/app/pay/collect', { method: 'POST', body: { bill_id: bill2.id } });
  assert.equal(m1.status, 200, m1.text);
  assert.equal(m1.json.provider, 'manual');
  assert.equal(m1.json.amount_pay, 200);
  const noAuto = await c.req('/api/app/pay/paste-alert', { method: 'POST', body: { text: 'Rs.200.00 credited. UTR 888888888888' } });
  assert.equal(noAuto.json.matched, false);
  const conf = await c.req('/api/app/pay/attempt-confirm', { method: 'POST', body: { id: m1.json.attempt_id } });
  assert.equal(conf.json.status, 'paid');
});

test('v33 amendment: FamPay alert above ₹5,000 is held even with no auto limit', async () => {
  const b = await bootPlatform();
  const c = await signup(b);
  await setShop(c, { upi_id: 'bagbul@fam', pay_method: 'freeqr', pay_receiver: 'fampay' });
  const pid = await item(c, { sell_price: 6000, mrp: 6000, stock: 5 });
  const slug = (await c.req('/api/app/me')).json.shop.slug;
  const cust = b.client();
  const ord = await cust.req(`/api/s/${slug}/order`, { method: 'POST', body: { ...addr, method: 'upi', items: [{ id: pid, qty: 1 }] } });
  const st = await cust.req(`/api/s/${slug}/pay-start`, { method: 'POST', body: { token: ord.json.token } });
  const r = await c.req('/api/app/pay/paste-alert', { method: 'POST', body: { text: `Rs.${st.json.amount_pay.toFixed(2)} received in your FamPay account. UTR 999999999999`, sender: 'FamPay' } });
  assert.equal(r.json.status, 'held', r.text);
});

test('v33 manual mode unchanged: pay-start refused, UTR flow still works', async () => {
  const b = await bootPlatform();
  const c = await signup(b);
  await setShop(c, { upi_id: 'bagbul@ybl' });
  const slug = (await c.req('/api/app/me')).json.shop.slug;
  const pid = await item(c, { sell_price: 100, stock: 5 });
  const cust = b.client();
  const ord = await cust.req(`/api/s/${slug}/order`, { method: 'POST', body: { ...addr, method: 'upi', items: [{ id: pid, qty: 1 }] } });
  const st = await cust.req(`/api/s/${slug}/pay-start`, { method: 'POST', body: { token: ord.json.token } });
  assert.equal(st.status, 400);
  const page = await cust.req(`/o/${ord.json.token}`, { raw: true });
  const html = await page.text();
  assert.match(html, /Step 2: Enter UTR number/);
  const utr = await cust.req(`/api/s/${slug}/utr`, { method: 'POST', body: { token: ord.json.token, utr: '555555555555' } });
  assert.equal(utr.status, 200, utr.text);
});

test('platform privacy policy page is public (Google OAuth requirement)', async () => {
  const b = await bootPlatform(); const anon = b.client();
  const r = await anon.req('/privacy-policy');
  assert.equal(r.status, 200, r.text);
  assert.match(r.text, /Privacy Policy/);
  assert.match(r.text, /Google/);
  const r2 = await anon.req('/privacy');
  assert.equal(r2.status, 200, r2.text);
});
