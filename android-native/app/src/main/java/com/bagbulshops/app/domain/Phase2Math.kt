package com.bagbulshops.app.domain

import com.bagbulshops.app.data.api.DaybookDayDto
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.round

/** GST split, mirrored exactly from the server gstCalc. */
data class GstResult(
    val taxable: Double,
    val tax: Double,
    val cgst: Double,
    val sgst: Double,
    val total: Double
)

object GstMath {
    fun calc(amount: Double, rate: Double, inclusive: Boolean): GstResult {
        val a = maxOf(0.0, amount)
        val r = rate.coerceIn(0.0, 28.0)
        if (r == 0.0) return GstResult(MoneyFmt.r2(a), 0.0, 0.0, 0.0, MoneyFmt.r2(a))
        return if (inclusive) {
            val tax = MoneyFmt.r2(a - a / (1 + r / 100))
            GstResult(MoneyFmt.r2(a - tax), tax, MoneyFmt.r2(tax / 2), MoneyFmt.r2(tax - tax / 2), MoneyFmt.r2(a))
        } else {
            val tax = MoneyFmt.r2(a * r / 100)
            GstResult(MoneyFmt.r2(a), tax, MoneyFmt.r2(tax / 2), MoneyFmt.r2(tax - tax / 2), MoneyFmt.r2(a + tax))
        }
    }
}

data class Installment(val n: Int, val amount: Double, val dueAt: Long)

object EmiMath {
    private const val DAY_MS = 86400_000L

    fun monthly(total: Double, months: Int): Double {
        val m = months.coerceIn(1, 60)
        return MoneyFmt.r2(total / m)
    }

    /** Instalments every 30 days; the last one absorbs the rounding remainder so the sum equals the total. */
    fun schedule(total: Double, months: Int, fromMs: Long): List<Installment> {
        val m = months.coerceIn(1, 60)
        val per = monthly(total, m)
        return (1..m).map { i ->
            val amount = if (i == m) MoneyFmt.r2(total - per * (m - 1)) else per
            Installment(i, amount, fromMs + i * 30 * DAY_MS)
        }
    }
}

object AgeingMath {
    val bucketKeys = listOf("0-30", "31-60", "61-90", "90+")

    fun bucketFor(days: Int): String = when {
        days <= 30 -> "0-30"
        days <= 60 -> "31-60"
        days <= 90 -> "61-90"
        else -> "90+"
    }

    fun bucketLabel(bucket: String): String = when (bucket) {
        "0-30" -> "0–30 days"
        "31-60" -> "31–60 days"
        "61-90" -> "61–90 days"
        "90+" -> "90+ days"
        else -> bucket
    }
}

data class DaybookRow(
    val day: DaybookDayDto,
    val moneyIn: Double,
    val net: Double,
    val balance: Double
)

object MoneyMath {
    /** Running cash-book balance: accumulate oldest → newest, return newest first. Online is part of UPI-in on the server. */
    fun daybookWithBalance(days: List<DaybookDayDto>): List<DaybookRow> {
        var balance = 0.0
        val rows = days.sortedBy { it.date }.map { d ->
            val moneyIn = MoneyFmt.r2(d.cashIn + d.upiIn)
            val net = MoneyFmt.r2(moneyIn - d.out)
            balance = MoneyFmt.r2(balance + net)
            DaybookRow(d, moneyIn, net, balance)
        }
        return rows.reversed()
    }
}

object ReturnMath {
    private const val DAY_MS = 86400_000.0

    /** Days left in the return window (server returnWindowOk mirror). Negative = window over. */
    fun daysLeft(billCreatedAt: Long, returnDays: Int, nowMs: Long): Int {
        val days = if (returnDays <= 0) 7 else returnDays
        return ceil((billCreatedAt + days * DAY_MS - nowMs) / DAY_MS).toInt()
    }

    fun windowOk(billCreatedAt: Long, returnDays: Int, nowMs: Long): Boolean =
        daysLeft(billCreatedAt, returnDays, nowMs) >= 0
}

/** Amount in words, Indian system (lakh / crore) — mirrors the server amountInWords. */
object AmountWords {
    private val ones = listOf(
        "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
        "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"
    )
    private val tens = listOf("", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety")

    private fun two(x: Int): String = if (x < 20) ones[x] else tens[x / 10] + if (x % 10 != 0) " " + ones[x % 10] else ""

    private fun three(x: Int): String {
        val h = x / 100
        val rest = x % 100
        return (if (h > 0) ones[h] + " Hundred" + if (rest != 0) " " else "" else "") + if (rest != 0) two(rest) else ""
    }

    fun inWords(n: Double): String {
        var v = round(abs(n)).toLong()
        if (v == 0L) return "Zero rupees only"
        val parts = mutableListOf<String>()
        val cr = (v / 10_000_000L).toInt(); v %= 10_000_000L
        val lk = (v / 100_000L).toInt(); v %= 100_000L
        val th = (v / 1_000L).toInt(); v %= 1_000L
        val rest = v.toInt()
        if (cr > 0) parts += (if (cr < 100) two(cr) else three(cr)) + " Crore"
        if (lk > 0) parts += two(lk) + " Lakh"
        if (th > 0) parts += two(th) + " Thousand"
        if (rest > 0) parts += three(rest)
        return parts.joinToString(" ") + " rupees only"
    }
}
