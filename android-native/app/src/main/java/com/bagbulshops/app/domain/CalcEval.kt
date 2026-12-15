package com.bagbulshops.app.domain

import kotlin.math.round

/** Mirrors the server calcEval: safe arithmetic for "3×50", "120+80", "200−30" (× first, then +/−). */
object CalcEval {
    private fun r2(v: Double): Double = round(v * 100.0) / 100.0

    fun eval(expr: String?): Double? {
        val s = (expr ?: "").replace(Regex("\\s+"), "").replace("×", "*").replace("x", "*").replace("X", "*").replace("−", "-")
        if (s.isEmpty() || s.length > 60 || !Regex("^[0-9.+\\-*]+$").matches(s)) return null
        val toks = Regex("\\d+(?:\\.\\d*)?|\\.\\d+|[+\\-*]").findAll(s).map { it.value }.toList()
        if (toks.isEmpty() || toks.joinToString("") != s) return null
        val nums = mutableListOf<Double>()
        val ops = mutableListOf<String>()
        for (i in toks.indices) {
            if (i % 2 == 0) {
                if (!toks[i][0].isDigit() && toks[i][0] != '.') return null
                val n = toks[i].toDoubleOrNull() ?: return null
                if (!n.isFinite()) return null
                nums.add(n)
            } else {
                if (toks[i] !in listOf("+", "-", "*")) return null
                ops.add(toks[i])
            }
        }
        if (nums.isEmpty() || ops.size != nums.size - 1) return null
        val n2 = mutableListOf(nums[0])
        val o2 = mutableListOf<String>()
        for (i in ops.indices) {
            if (ops[i] == "*") n2[n2.lastIndex] = r2(n2.last() * nums[i + 1])
            else { o2.add(ops[i]); n2.add(nums[i + 1]) }
        }
        var v = n2[0]
        for (i in o2.indices) v = if (o2[i] == "+") r2(v + n2[i + 1]) else r2(v - n2[i + 1])
        return if (v.isFinite()) v else null
    }

    /** "3x50" -> "3 × 50"; a plain number gets no label. */
    fun label(expr: String?): String {
        val s = (expr ?: "").replace(Regex("\\s+"), "").replace("*", "×").replace("x", "×").replace("X", "×").replace("-", "−")
        if (!Regex("^[0-9.+×−]+$").matches(s) || !Regex("[+×−]").containsMatchIn(s)) return ""
        return s.replace(Regex("([+×−])"), " $1 ")
    }
}
