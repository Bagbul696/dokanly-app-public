package com.bagbulshops.app.domain

/**
 * Light on-phone pre-filter for bank/merchant credit alerts (v3.3.0).
 *
 * This only decides whether a notification or SMS is worth sending to the
 * server — the server does the real parsing and matching. Keep it generous
 * for credits and strict against debits, OTPs and promos so the shop's
 * private messages are not uploaded needlessly.
 */
object PayAlertFilter {

    /** Apps whose notifications may carry a "money received" alert. */
    val ALLOWED_PACKAGES: Set<String> = setOf(
        // Merchant / UPI apps
        "com.bharatpe.app",
        "com.paytm.business",
        "net.one97.paytm",
        "com.phonepe.app",
        "com.phonepe.app.business",
        "com.google.android.apps.nbu.paisa.user", // Google Pay
        "com.freecharge.android",
        "com.mobikwik_new",
        "com.dreamplug.androidapp", // CRED
        "com.amazon.mShop.android.shopping", // Amazon Pay
        "com.razorpay.pos",
        "com.fampay.in", // FamPay wallet alerts (accepted, never the only path — server enforces limits)
        // Bank apps
        "com.sbi.lotusintouch",
        "com.sbi.SBIFreedomPlus",
        "com.csam.icici.bank.imobile",
        "com.hdfcbank.payzapp",
        "com.snapwork.hdfc",
        "com.axis.mobile",
        "com.msf.kbank.mobile", // Kotak
        "com.kotak811mobilebankingapp",
        "com.pnb.pnbone",
        "com.bankofbaroda.mconnect",
        "com.canarabank.mobility",
        "com.unionbankofindia",
        "com.idbibank.mobile",
        "com.fedmobile",
        "com.indusind.mobile",
        "com.yesbank",
        "com.rblbank.mobank",
        "com.bandhanbank.mobile",
        "com.aubank.mobile",
        // SMS apps (bank SMS alerts arrive as notifications here)
        "com.google.android.apps.messaging",
        "com.android.mms",
        "com.samsung.android.messaging",
        "com.truecaller"
    )

    private val CREDIT_PHRASES = listOf(
        "credited", "received", "money received", "payment received",
        "amount received", "has been credited", "is credited", "upi credit",
        "deposited", "added to your account", "added to your bank",
        "payment successful", "paid you", "sent you", "credit of",
        "credited to", "cr of", "inr credited"
    )

    private val DEBIT_PHRASES = listOf(
        "debited", "you paid", "paid to", "sent to", "payment sent",
        "money sent", "withdrawn", "withdrawal", "spent", "purchase of",
        "dr of", "debited from"
    )

    private val BLOCK_PHRASES = listOf(
        "otp", "do not share", "one time password", "verification code",
        "offer", "discount", "cashback offer", "win ", "congratulations you won"
    )

    private val AMOUNT_REGEX = Regex(
        """(?i)(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)|([0-9][0-9,]*\.[0-9]{2})\b"""
    )

    fun isAllowedPackage(packageName: String?): Boolean =
        packageName != null && packageName in ALLOWED_PACKAGES

    /** Join notification title/text/big-text into one searchable string. */
    fun combine(title: String?, text: String?, bigText: String?): String =
        listOfNotNull(title, bigText?.ifBlank { null } ?: text)
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .distinct()
            .joinToString(" — ")

    /** First money amount in the text, or null. */
    fun extractAmount(text: String): Double? {
        val m = AMOUNT_REGEX.find(text) ?: return null
        val raw = (m.groupValues[1].ifBlank { m.groupValues[2] }).replace(",", "")
        return raw.toDoubleOrNull()?.takeIf { it > 0 }
    }

    /**
     * True when the text looks like a credit (money-in) alert with an amount.
     * Debit-only, OTP and promo messages return false.
     */
    fun looksLikeCredit(text: String): Boolean {
        if (text.isBlank()) return false
        val lower = text.lowercase()
        if (BLOCK_PHRASES.any { lower.contains(it) }) return false
        if (extractAmount(text) == null) return false
        val hasCredit = CREDIT_PHRASES.any { lower.contains(it) }
        if (!hasCredit) return false
        val hasDebit = DEBIT_PHRASES.any { lower.contains(it) }
        // "credited ... debited" style balance messages: a credit word wins,
        // the server does the real parse. Pure debits have no credit word.
        return hasCredit && !(hasDebit && !lower.contains("credited") && !lower.contains("received"))
    }
}

/** Small pure formatting helpers for the payment screens (unit-tested). */
object PayFmt {

    fun providerLabel(provider: String): String = when (provider.lowercase()) {
        "freeqr" -> "Free QR"
        "phonepe" -> "PhonePe"
        "paytm" -> "Paytm"
        "manual" -> "Manual UPI"
        "" -> "UPI"
        else -> provider.replaceFirstChar { it.uppercase() }
    }

    fun statusLabel(status: String): String = when (status.lowercase()) {
        "waiting" -> "Waiting"
        "paid" -> "Paid"
        "expired" -> "Expired"
        "failed" -> "Failed"
        "cancelled", "canceled" -> "Cancelled"
        else -> status.replaceFirstChar { it.uppercase() }
    }

    fun kindLabel(kind: String, refLabel: String): String =
        refLabel.ifBlank {
            when (kind.lowercase()) {
                "bill" -> "Bill payment"
                "order" -> "Order payment"
                "baki" -> "Baki payment"
                "group" -> "Group payment"
                else -> "Payment"
            }
        }

    /** Seconds left → "4:32"; 0 or negative → "0:00". */
    fun countdownText(secondsLeft: Long): String {
        val s = secondsLeft.coerceAtLeast(0)
        return "${s / 60}:${(s % 60).toString().padStart(2, '0')}"
    }

    /** True when the collect button should show for a bill. */
    fun billCollectable(status: String, payMode: String, due: Double): Boolean =
        status.equals("ok", ignoreCase = true) && (due > 0 || payMode.equals("upi", ignoreCase = true))

    /** True when the collect button should show for an online order. */
    fun orderCollectable(status: String, payMethod: String, payStatus: String): Boolean =
        status.lowercase() in setOf("placed", "confirmed", "shipped") &&
            payMethod.equals("upi", ignoreCase = true) &&
            !payStatus.equals("paid", ignoreCase = true)

    fun receiverLabel(receiver: String): String = when (receiver.lowercase()) {
        "bharatpe" -> "BharatPe"
        "bank" -> "Bank Merchant UPI"
        "fampay" -> "FamPay"
        "other" -> "Other UPI"
        else -> "BharatPe"
    }

    private val UPI_ID_REGEX = Regex("""^[A-Za-z0-9.\-_]{2,}@[A-Za-z][A-Za-z0-9.\-]*$""")

    /** Basic UPI ID (VPA) shape check, e.g. bagbulshops@okhdfcbank or 9000000001@upi. */
    fun isValidUpiId(upiId: String): Boolean = UPI_ID_REGEX.matches(upiId.trim())

    data class UpiQr(val upiId: String, val name: String)

    /**
     * Parse a UPI QR string like upi://pay?pa=shop@upi&pn=My%20Shop&am=100.
     * Returns null when there is no usable pa= UPI ID.
     */
    fun parseUpiQr(text: String): UpiQr? {
        val trimmed = text.trim()
        if (!trimmed.lowercase().startsWith("upi://")) return null
        val query = trimmed.substringAfter("?", "")
        if (query.isEmpty()) return null
        var pa: String? = null
        var pn: String? = null
        for (part in query.split("&")) {
            val key = part.substringBefore("=").trim().lowercase()
            val value = part.substringAfter("=", "")
            val decoded = try {
                java.net.URLDecoder.decode(value, "UTF-8")
            } catch (_: Exception) {
                value
            }.trim()
            when (key) {
                "pa" -> pa = decoded
                "pn" -> pn = decoded
            }
        }
        val id = pa?.takeIf { it.isNotBlank() } ?: return null
        return UpiQr(id, pn ?: "")
    }

    /**
     * FamPay guardrail level from this month's received total:
     * 0 = fine, 1 = nearing ₹5,000 fee start, 2 = fee applies, 3 = near wallet cap.
     */
    fun famWarningLevel(monthInflow: Double): Int = when {
        monthInflow >= 9500 -> 3
        monthInflow >= 5000 -> 2
        monthInflow >= 4500 -> 1
        else -> 0
    }

    fun famWarningText(monthInflow: Double, famFee: Double): String? = when (famWarningLevel(monthInflow)) {
        1 -> "Close to ₹5,000 received this month — FamPay fee starts after ₹5,000."
        2 -> "Over ₹5,000 received this month — FamPay fee is about ${MoneyFmt.rs(famFee)} this month (FamPay app charges, can change)."
        3 -> "Near the ₹10,000 FamPay wallet limit — switch your receiving UPI to BharatPe or bank now, or payments may start failing."
        else -> null
    }
}
