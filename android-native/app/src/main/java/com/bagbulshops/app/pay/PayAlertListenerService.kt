package com.bagbulshops.app.pay

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.bagbulshops.app.domain.PayAlertFilter

/**
 * Watches bank / merchant app notifications for "money received" alerts and
 * forwards likely credits to the Dokanly server for matching (Free QR
 * auto-verify). The shopkeeper turns this on once in Android settings:
 * Settings → Notifications → Device & app notifications → Dokanly.
 *
 * Only allowlisted apps and credit-looking texts leave the phone; the server
 * does the real parsing. See [PayAlertFilter].
 */
class PayAlertListenerService : NotificationListenerService() {

    // Notification updates can repeat the same alert; remember recent ones.
    private val recent = LinkedHashMap<String, Long>()

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        sbn ?: return
        val pkg = sbn.packageName ?: return
        if (!PayAlertFilter.isAllowedPackage(pkg)) return
        val extras = sbn.notification?.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()
        val combined = PayAlertFilter.combine(title, text, bigText)
        if (!PayAlertFilter.looksLikeCredit(combined)) return
        if (isDuplicate(pkg, combined)) return
        PayAlertPoster.postOrQueue(applicationContext, "notification", pkg, combined)
    }

    private fun isDuplicate(pkg: String, text: String): Boolean {
        val now = System.currentTimeMillis()
        val key = pkg + "|" + text.hashCode()
        synchronized(recent) {
            val last = recent[key]
            if (last != null && now - last < DEDUPE_WINDOW_MS) return true
            recent[key] = now
            // Keep the map small: drop entries older than the window.
            val iterator = recent.entries.iterator()
            while (iterator.hasNext()) {
                if (now - iterator.next().value > DEDUPE_WINDOW_MS) iterator.remove()
            }
        }
        return false
    }

    companion object {
        private const val DEDUPE_WINDOW_MS = 5 * 60_000L
    }
}
