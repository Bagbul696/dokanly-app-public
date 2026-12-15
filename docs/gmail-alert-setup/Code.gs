/**
 * Dokanly — Gmail payment-alert forwarder (Google Apps Script)
 *
 * What it does:
 *   Every minute it looks for new BharatPe / bank "payment received" emails
 *   in your Gmail label "Dokanly-Payments" and sends each one to your Dokanly
 *   shop. Dokanly matches the exact amount to the waiting payment and marks
 *   it Paid by itself. Debit, OTP and other emails are rejected by Dokanly.
 *
 * Setup (one time):
 *   1. In Dokanly: Settings -> Payment Gateway -> "Set up with Gmail".
 *      Copy the Gmail endpoint and make an alert token.
 *   2. In this script: Project Settings (gear icon) -> Script Properties ->
 *      add two properties:
 *        DOKANLY_ENDPOINT = https://dokanlyapp.pages.dev/api/pay/alert/YOUR-SHOP
 *        DOKANLY_TOKEN    = dkpay_...   (the token from Dokanly Settings)
 *   3. Run setupDokanlyGmail once and approve the Google authorization.
 *   4. Run testDokanlyConnection — the log should say "OK".
 *   5. In Dokanly tap "Send test (Rs.1)", pay Rs.1, wait 1-2 minutes.
 *
 * Security:
 *   - The token stays in Script Properties (never in this code file).
 *   - Only emails under the "Dokanly-Payments" label are forwarded.
 *   - Dokanly stores only the parsed amount/UTR/hash, never the email body.
 *   - If the token is rotated in Dokanly, update DOKANLY_TOKEN here.
 *
 * Free quota: a small shop uses a tiny part of the free Apps Script quota
 * (UrlFetch + triggers). One check per minute is well inside the limits.
 */

var LABEL_IN = 'Dokanly-Payments';
var LABEL_DONE = 'Dokanly-Payments-Done';

function dokanlyProps_() {
  var p = PropertiesService.getScriptProperties();
  var endpoint = p.getProperty('DOKANLY_ENDPOINT');
  var token = p.getProperty('DOKANLY_TOKEN');
  if (!endpoint || !token) {
    throw new Error('Set DOKANLY_ENDPOINT and DOKANLY_TOKEN in Project Settings -> Script Properties first.');
  }
  return { endpoint: endpoint, token: token };
}

/** Run once: creates labels + the every-minute trigger, then tests the link. */
function setupDokanlyGmail() {
  dokanlyProps_();
  getOrCreateLabel_(LABEL_IN);
  getOrCreateLabel_(LABEL_DONE);
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'checkDokanlyPayments') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('checkDokanlyPayments').timeBased().everyMinutes(1).create();
  Logger.log('Dokanly Gmail trigger is ON (checks every minute).');
  testDokanlyConnection();
}

/** Sends a harmless non-payment message to prove endpoint + token work. */
function testDokanlyConnection() {
  var cfg = dokanlyProps_();
  var res = postToDokanly_(cfg, {
    source: 'gmail',
    sender: 'alerts@bharatpe.com',
    subject: 'Dokanly connection test',
    body: 'This is a connection test from your Gmail script. No payment in this email.',
    message_id: 'dokanly-test-' + new Date().getTime(),
    received_at: new Date().getTime()
  });
  Logger.log('Dokanly replied HTTP ' + res.code + ': ' + res.text);
  if (res.code === 200) Logger.log('OK — endpoint and token are working.');
  if (res.code === 403) Logger.log('Token problem: copy a fresh token from Dokanly Settings into DOKANLY_TOKEN.');
}

/** Trigger target: forwards new labeled payment emails to Dokanly. */
function checkDokanlyPayments() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return; // another run is already working
  try {
    var cfg = dokanlyProps_();
    var doneLabel = getOrCreateLabel_(LABEL_DONE);
    var threads = GmailApp.search('label:' + LABEL_IN + ' -label:' + LABEL_DONE + ' newer_than:3d', 0, 20);
    for (var t = 0; t < threads.length; t++) {
      var messages = threads[t].getMessages();
      var allDone = true;
      for (var m = 0; m < messages.length; m++) {
        var msg = messages[m];
        var res = postToDokanly_(cfg, {
          source: 'gmail',
          sender: msg.getFrom(),
          subject: msg.getSubject(),
          body: String(msg.getPlainBody() || '').slice(0, 8000),
          message_id: msg.getId(),
          received_at: msg.getDate().getTime()
        });
        if (res.code === 200) {
          Logger.log('Sent "' + msg.getSubject() + '" -> ' + res.text);
        } else {
          allDone = false;
          Logger.log('Dokanly HTTP ' + res.code + ' for "' + msg.getSubject() + '": ' + res.text);
          if (res.code === 403) Logger.log('Token problem: update DOKANLY_TOKEN from Dokanly Settings.');
          if (res.code === 429) { lock.releaseLock(); return; } // slow down, next minute retries
        }
      }
      if (allDone) threads[t].addLabel(doneLabel);
    }
  } finally {
    lock.releaseLock();
  }
}

function postToDokanly_(cfg, payload) {
  var resp = UrlFetchApp.fetch(cfg.endpoint, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-pay-token': cfg.token },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  return { code: resp.getResponseCode(), text: resp.getContentText() };
}

function getOrCreateLabel_(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}
