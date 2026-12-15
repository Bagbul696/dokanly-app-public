package com.bagbulshops.app.domain

import com.bagbulshops.app.data.api.MeResponse
import com.bagbulshops.app.data.api.ProductProfitDto
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/**
 * v3.5.0 owner-parity helpers shared by Settings, print renderers and the
 * store-feature screens. Everything here is pure Kotlin (no Android types)
 * so unit tests can cover the parsing rules directly.
 */

// ---------------- Bill designs & print options ----------------

object BillDesigns {
    /** A4 bill designs (server ids): classic / maroon / minimal / bold / half. */
    val A4: List<Pair<String, String>> = listOf(
        "classic" to "Classic GST",
        "maroon" to "Maroon Gold",
        "minimal" to "Minimal Clean",
        "bold" to "Bold Header",
        "half" to "Half Page"
    )

    /** Thermal bill designs (server ids): pos80 / savings / qrpay / gst80 / mini58. */
    val THERMAL: List<Pair<String, String>> = listOf(
        "pos80" to "Standard POS 80mm",
        "savings" to "Savings Highlight",
        "qrpay" to "UPI QR Pay",
        "gst80" to "GST Detailed",
        "mini58" to "Mini 58mm"
    )

    val STAMPS: List<Pair<String, String>> = listOf(
        "off" to "Off",
        "round" to "Round",
        "rect" to "Rectangular"
    )

    fun a4Label(id: String): String = A4.firstOrNull { it.first == id }?.second ?: "Classic"
    fun thermalLabel(id: String): String = THERMAL.firstOrNull { it.first == id }?.second ?: "POS 80"
}

/**
 * Everything a bill renderer needs from shop settings: chosen designs,
 * the stamp image to print (null = no stamp) and the Google review QR.
 */
data class PrintOptions(
    val a4Design: String = "classic",
    val thermalDesign: String = "pos80",
    val stamp: String = "round",
    val stampImgId: Long? = null,
    val googleReviewLink: String = "",
    val reviewQrOn: Boolean = true
) {
    /** Review QR prints only when the toggle is on and a real https link is set. */
    val showReviewQr: Boolean
        get() = reviewQrOn && googleReviewLink.startsWith("https://")

    val stampOn: Boolean get() = stamp != "off" && stampImgId != null

    companion object {
        fun fromSettings(get: (String) -> String): PrintOptions {
            val a4 = get("bill_a4_design").trim().lowercase()
            val thermal = get("bill_thermal_design").trim().lowercase()
            val stampRaw = get("bill_stamp").trim().lowercase()
            val stamp = if (stampRaw in listOf("off", "round", "rect")) stampRaw else "round"
            val imgRaw = if (stamp == "rect") get("bill_stamp_img_rect") else get("bill_stamp_img")
            val imgId = imgRaw.trim().toLongOrNull()?.takeIf { it > 0 }
            return PrintOptions(
                a4Design = if (BillDesigns.A4.any { it.first == a4 }) a4 else "classic",
                thermalDesign = if (BillDesigns.THERMAL.any { it.first == thermal }) thermal else "pos80",
                stamp = stamp,
                stampImgId = if (stamp == "off") null else imgId,
                googleReviewLink = get("google_review_link").trim(),
                reviewQrOn = get("review_qr_on") != "0"
            )
        }

        fun fromMe(me: MeResponse?): PrintOptions =
            if (me == null) PrintOptions() else fromSettings { me.setting(it) }
    }
}

// ---------------- Delivery slots ----------------

/** One delivery slot definition, same shape the server stores in delivery_slots. */
data class SlotDef(
    val label: String,
    val start: String = "",
    val end: String = "",
    val cap: Int = 0,
    val cutoff: String = ""
)

object SlotCodec {
    /**
     * Settings editor format, one slot per line:
     *   Morning | 08:00 | 11:00 | 20
     * Label is required; start/end are HH:MM text; max orders 0/blank = no limit.
     * Blank lines are skipped. A line without a label is dropped.
     */
    fun parseLines(text: String): List<SlotDef> =
        text.lines().mapNotNull { raw ->
            val parts = raw.split("|").map { it.trim() }
            val label = parts.getOrNull(0).orEmpty().take(60)
            if (label.isBlank()) return@mapNotNull null
            SlotDef(
                label = label,
                start = parts.getOrNull(1).orEmpty(),
                end = parts.getOrNull(2).orEmpty(),
                cap = parts.getOrNull(3)?.toIntOrNull()?.coerceAtLeast(0) ?: 0,
                cutoff = parts.getOrNull(4).orEmpty()
            )
        }

    fun formatLines(slots: List<SlotDef>): String =
        slots.joinToString("\n") { s ->
            listOf(s.label, s.start, s.end, if (s.cap > 0) s.cap.toString() else "")
                .joinToString(" | ").trimEnd()
        }

    /** Server JSON: array of {label,start,end,cap,cutoff} (legacy plain strings also parse). */
    fun parseJson(json: String): List<SlotDef> {
        if (json.isBlank()) return emptyList()
        val el = try { Json.parseToJsonElement(json) } catch (_: Exception) { return emptyList() }
        val arr = el as? JsonArray ?: return emptyList()
        return arr.mapNotNull { item ->
            when (item) {
                is JsonPrimitive -> item.content.take(60).takeIf { it.isNotBlank() }?.let { SlotDef(it) }
                is JsonObject -> {
                    fun s(k: String) = (item[k] as? JsonPrimitive)?.content ?: ""
                    val label = s("label").take(60)
                    if (label.isBlank()) null
                    else SlotDef(
                        label = label,
                        start = s("start"),
                        end = s("end"),
                        cap = s("cap").toIntOrNull()?.coerceAtLeast(0) ?: 0,
                        cutoff = s("cutoff")
                    )
                }
                else -> null
            }
        }
    }

    fun toJson(slots: List<SlotDef>): String =
        buildJsonArray {
            slots.forEach { s ->
                add(buildJsonObject {
                    put("label", s.label)
                    put("start", s.start)
                    put("end", s.end)
                    put("cap", s.cap)
                    put("cutoff", s.cutoff)
                })
            }
        }.toString()
}

// ---------------- Misc setting helpers ----------------

object StoreFeatureMath {
    /** Server dead-stock endpoint only accepts 30/60/90 days (anything else = 30). */
    fun deadDays(settingValue: String): Int {
        val n = settingValue.trim().toIntOrNull()
        return if (n == 30 || n == 60 || n == 90) n else 60
    }

    fun deadOffPct(settingValue: String): Int =
        settingValue.trim().toIntOrNull()?.coerceIn(1, 90) ?: 15

    /** Bool settings are stored as "1"/"0"; default-on keys treat anything but "0" as on. */
    fun boolOn(settingValue: String, defaultOn: Boolean): Boolean =
        if (defaultOn) settingValue != "0" else settingValue == "1"

    /** Auto barcode for label printing: "DK" + zero-padded item id (min 6 digits). */
    fun dkBarcode(itemId: Long): String = "DK" + itemId.toString().padStart(6, '0')

    data class TopDeal(val name: String, val sellPrice: Double, val mrp: Double, val offPct: Int)

    /** Best genuine discount (MRP above sell price) for the counter poster deal line. */
    fun topDeal(items: List<Triple<String, Double, Double?>>): TopDeal? =
        items.mapNotNull { (name, sell, mrp) ->
            if (mrp == null || mrp <= sell || sell <= 0) null
            else TopDeal(name, sell, mrp, ((mrp - sell) / mrp * 100).toInt())
        }.maxByOrNull { it.offPct }

    fun topDealLine(deal: TopDeal?): String =
        if (deal == null) "" else "Up to ${deal.offPct}% OFF — ${deal.name} now ${MoneyFmt.rs(deal.sellPrice)} (MRP ${MoneyFmt.rs(deal.mrp)})"
}

// ---------------- Product profit ----------------

object ProfitMath {
    /** Profit is known only when the server says cost is fully set. */
    fun knownProfit(p: ProductProfitDto): Double? = if (p.costSet) p.profit else null

    fun totalSales(rows: List<ProductProfitDto>): Double = MoneyFmt.r2(rows.sumOf { it.sales })

    /** Sum of profits that are actually known (cost-not-set rows are excluded). */
    fun totalKnownProfit(rows: List<ProductProfitDto>): Double =
        MoneyFmt.r2(rows.sumOf { knownProfit(it) ?: 0.0 })

    fun costNotSetCount(rows: List<ProductProfitDto>): Int = rows.count { !it.costSet || it.profit == null }

    fun csv(rows: List<ProductProfitDto>): String {
        fun esc(v: Any?): String {
            val s = v?.toString() ?: ""
            return if (s.contains(",") || s.contains("\"") || s.contains("\n")) "\"" + s.replace("\"", "\"\"") + "\"" else s
        }
        fun row(vararg cells: Any?): String = cells.joinToString(",") { esc(it) }
        val lines = mutableListOf<String>()
        lines += row("Product", "Qty sold", "Sales", "Cost", "Profit", "Margin %", "Cost set")
        rows.forEach { p ->
            lines += row(
                p.name, p.qty, p.sales, p.cost,
                knownProfit(p)?.toString() ?: "cost not set",
                p.marginPct?.toString() ?: "",
                if (p.costSet) "yes" else "no"
            )
        }
        lines += row("TOTAL", "", totalSales(rows), "", totalKnownProfit(rows), "", "")
        return lines.joinToString("\n")
    }
}
