package com.bagbulshops.app.pay

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import com.bagbulshops.app.domain.PayAlertFilter
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/**
 * Reads incoming bank SMS alerts (RECEIVE_SMS, asked in Settings → Payment
 * Gateway) and forwards likely credits to the server for matching. The SMS
 * itself is never blocked or hidden — Dokanly only listens.
 */
class PaySmsReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val messages = try {
            Telephony.Sms.Intents.getMessagesFromIntent(intent)
        } catch (_: Exception) {
            null
        } ?: return
        if (messages.isEmpty()) return
        val sender = messages.firstOrNull()?.originatingAddress ?: ""
        val body = messages.joinToString("") { it.messageBody ?: "" }
        if (!PayAlertFilter.looksLikeCredit(body)) return
        val appContext = context.applicationContext
        val pending = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                PayAlertPoster.postOrQueueNow(appContext, "sms", sender, body)
            } finally {
                pending.finish()
            }
        }
    }
}
