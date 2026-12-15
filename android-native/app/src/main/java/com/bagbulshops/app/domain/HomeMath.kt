package com.bagbulshops.app.domain

import com.bagbulshops.app.data.api.ShopUserDto
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/** Pure helpers for the v3.4.0 Home screens (unit-tested). */

/** Coupon expiry/start dates round-trip as IST calendar dates (server stores IST day bounds). */
fun couponDateKey(epochMs: Long): String {
    val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.ENGLISH)
    fmt.timeZone = TimeZone.getTimeZone("Asia/Kolkata")
    return fmt.format(Date(epochMs))
}

fun isValidCouponCode(code: String): Boolean {
    val c = code.trim().uppercase()
    return c.length in 3..20 && c.all { it.isLetterOrDigit() }
}

fun bcoinWorth(coins: Long, coinValue: Double): Double =
    MoneyFmt.r2(coins * if (coinValue > 0) coinValue else 0.5)

/** Users tabs: "all" | "website" | "normal", plus a name/phone/email search. */
fun filterUsers(users: List<ShopUserDto>, tab: String, query: String): List<ShopUserDto> {
    val q = query.trim().lowercase()
    return users.filter { u ->
        val tabOk = when (tab) {
            "website" -> u.website
            "normal" -> u.normal
            else -> true
        }
        val qOk = q.isBlank() ||
            u.name.lowercase().contains(q) ||
            u.phone.contains(q) ||
            u.email.lowercase().contains(q)
        tabOk && qOk
    }
}

data class QuotationTotals(val subtotal: Double, val discount: Double, val total: Double)

/** lines = (qty, price) pairs. Discount is clamped to the subtotal, like the server. */
fun quotationTotals(lines: List<Pair<Double, Double>>, discount: Double): QuotationTotals {
    val subtotal = MoneyFmt.r2(lines.sumOf { MoneyFmt.r2(it.first * it.second) })
    val d = MoneyFmt.r2(discount.coerceIn(0.0, subtotal))
    return QuotationTotals(subtotal, d, MoneyFmt.r2(subtotal - d))
}

/**
 * LazyColumn item index for a Home GST & Reports tile (v3.4.0 section routing).
 * Each screen optionally starts with an offline note item, hence [offline].
 * Returns -1 when the section needs no scroll.
 */
fun gstSectionIndex(section: String, offline: Boolean): Int {
    val base = if (offline) 1 else 0
    return when (section) {
        "gstr1" -> base + 1
        "gstr3b" -> base + 2
        "hsn" -> base + 3
        "einvoice", "eway" -> base + 4
        else -> -1
    }
}

fun caSectionIndex(section: String, offline: Boolean): Int {
    val base = if (offline) 1 else 0
    return when (section) {
        "pl" -> base + 0
        "daybook" -> base + 5
        "ledger" -> base + 6
        "export" -> base + 7
        else -> -1
    }
}

fun reportsSectionIndex(section: String, offline: Boolean): Int {
    val base = if (offline) 1 else 0
    return when (section) {
        "sales" -> base + 2
        "profit" -> base + 3
        "stock" -> base + 4
        else -> -1
    }
}

fun gstSectionLabel(section: String): String = when (section) {
    "einvoice" -> "E-Invoice"
    "eway" -> "E-Way Bill"
    "gstr1" -> "GSTR-1"
    "gstr3b" -> "GSTR-3B"
    "hsn" -> "HSN summary"
    "daybook" -> "Day Book"
    "pl" -> "Profit & Loss"
    "export" -> "CA Export"
    "ledger" -> "Account Ledger"
    "stock" -> "Stock Report"
    "profit" -> "Product profit"
    "sales" -> "Sales chart"
    else -> ""
}

/** GST chip state for Home: "ready" | "add-gstin" | "off". */
fun gstChipState(gstOn: Boolean, gstin: String): String = when {
    gstOn && gstin.trim().isNotBlank() -> "ready"
    gstOn -> "add-gstin"
    else -> "off"
}
