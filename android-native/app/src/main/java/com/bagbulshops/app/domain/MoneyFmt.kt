package com.bagbulshops.app.domain

import kotlin.math.abs
import kotlin.math.round

/** Indian-format money: ₹1,25,000 and ₹1,250.50 (paise shown only when present). */
object MoneyFmt {
    fun r2(v: Double): Double = round(v * 100.0) / 100.0

    fun indian(v: Double): String {
        val neg = v < 0
        val a = abs(r2(v))
        val whole = a.toLong()
        val paise = round((a - whole) * 100).toInt()
        val grouped = groupIndian(whole)
        val body = if (paise == 0) grouped else "$grouped.${paise.toString().padStart(2, '0')}"
        return (if (neg) "−" else "") + body
    }

    fun rs(v: Double): String = "₹" + indian(v)

    /** Always two decimals — payment amounts must be paid exactly (paise matching). */
    fun rsExact(v: Double): String {
        val neg = v < 0
        val a = abs(r2(v))
        val whole = a.toLong()
        val paise = round((a - whole) * 100).toInt()
        return (if (neg) "−" else "") + "₹" + groupIndian(whole) + "." + paise.toString().padStart(2, '0')
    }

    fun groupIndian(n: Long): String {
        val s = n.toString()
        if (s.length <= 3) return s
        val last3 = s.takeLast(3)
        var rest = s.dropLast(3)
        val parts = mutableListOf<String>()
        while (rest.length > 2) {
            parts.add(0, rest.takeLast(2))
            rest = rest.dropLast(2)
        }
        if (rest.isNotEmpty()) parts.add(0, rest)
        return (parts + last3).joinToString(",")
    }

    /** Parse a user-typed amount; null when not a clean number. */
    fun parse(text: String): Double? {
        val t = text.trim().replace(",", "").replace("₹", "").trim()
        if (t.isEmpty()) return null
        return t.toDoubleOrNull()?.takeIf { it.isFinite() }
    }
}
