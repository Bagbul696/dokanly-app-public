# Dokanly — Set up with Gmail (payment email alerts)

Free QR Auto-Verify can confirm UPI payments from **Gmail payment emails** —
no phone notification/SMS permission needed. BharatPe (or your bank) emails
"payment received" to your Gmail, a small Google Apps Script forwards it to
Dokanly every minute, and Dokanly matches the exact amount to the waiting
payment and marks it **Paid** by itself.

Phone notification/SMS reading in the Android app keeps working too — Gmail
is an extra route. Use either or both.

## Bagbul's only steps

1. In the **BharatPe app**, turn on **email alerts** for payments received
   (Settings → notifications/email alerts; make sure the email is the Gmail
   used here). If your bank UPI is the receiver, turn on credit email alerts
   in the bank app instead.
2. When Google asks, **approve the Apps Script authorization once**.

Everything else (filter, script, token paste) is done during setup.

## Setup steps

### 1. Dokanly token + endpoint

Dokanly → **Settings → Payment Gateway → Set up with Gmail**:

- Copy the **Gmail endpoint** (looks like
  `https://dokanlyapp.pages.dev/api/pay/alert/bagbul-shops`).
- Tap **Make alert token** and copy the token (shown once; making a new one
  stops the old script until the new token is pasted).

### 2. Gmail filter

Gmail → Settings (gear) → **See all settings → Filters and blocked
addresses → Create a new filter**.

In **From**, paste the sender list below, then **Create filter** →
tick **Apply the label** → choose/create **Dokanly-Payments** →
tick **Also apply filter to matching conversations** → Create filter.

```
bharatpe.com OR paytm.com OR phonepe.com OR fampay.in OR slice.bank.in OR sliceit.com OR sbi.co.in OR onlinesbi.sbi OR hdfcbank.net OR hdfcbank.com OR icicibank.com OR axisbank.com OR kotak.com OR pnb.co.in OR pnbindia.in OR bankofbaroda.co.in OR canarabank.com OR unionbankofindia.co.in OR idbi.com OR yesbank.in OR indusind.com OR federalbank.co.in OR bandhanbank.com OR aubank.in OR equitasbank.com OR ujjivansfb.in OR janabank.com OR fincarebank.com OR esafbank.com OR dhanbank.com OR kvb.co.in OR cityunionbank.com OR tmb.in OR southindianbank.com OR jkbank.com OR karnatakabank.com OR mahabank.co.in OR centralbankofindia.co.in OR indianbank.in OR iob.in OR ucobank.com OR psbindia.com
```

Debit/OTP/other emails from these senders are forwarded too, but Dokanly
rejects everything that is not a credit/payment-received alert.

### 3. Apps Script

1. Open <https://script.google.com> → **New project**.
2. Delete the sample code, paste **`Code.gs`** from this folder.
3. **Project Settings** (gear icon) → **Script Properties** → add:
   - `DOKANLY_ENDPOINT` = the endpoint copied from Dokanly
   - `DOKANLY_TOKEN` = the token copied from Dokanly
4. Run **`setupDokanlyGmail`** → approve the authorization → the log should
   end with `OK — endpoint and token are working.`
5. The script now checks Gmail **every minute** and forwards new
   `Dokanly-Payments` emails. Sent threads get the
   `Dokanly-Payments-Done` label so nothing is sent twice.

### 4. Test

Dokanly → Settings → Payment Gateway → **Send test (₹1)** → pay ₹1 with any
UPI app. Within 1–2 minutes the test turns **Paid** by itself, and
"Last Gmail alert received" shows in the Gmail setup card.

## Security & privacy

- One token per shop; rotate it any time in Dokanly Settings (then update
  `DOKANLY_TOKEN` in the script).
- Dokanly accepts only BharatPe/bank sender domains and only
  credit/payment-received parses; debit/OTP/card-bill emails are rejected.
- Email bodies are **not stored** — Dokanly keeps only the parsed
  amount/UTR/bank, a hash for duplicate protection, and a short subject line.
- Matching uses the email's received time with the same exact-amount +
  time-window rules, auto-approve limit and FamPay holds as phone alerts.
- Apps Script free quota is far above a small shop's volume.

## Roman Bangla short guide

1. BharatPe app-e **email alert ON** koro (payment ele Gmail-e email asbe).
2. Dokanly Settings → Payment Gateway → **Set up with Gmail** → endpoint copy
   koro, **Make alert token** diye token copy koro.
3. Gmail-e filter banao: uporer sender list → label **Dokanly-Payments**.
4. script.google.com-e notun project → `Code.gs` paste → Script Properties-e
   `DOKANLY_ENDPOINT` ar `DOKANLY_TOKEN` bosao.
5. `setupDokanlyGmail` run kore Google permission **Allow** koro (ekbar-i).
6. Dokanly-te **Send test (₹1)** → ₹1 pay koro → 1–2 minute-e nije Paid hobe.
