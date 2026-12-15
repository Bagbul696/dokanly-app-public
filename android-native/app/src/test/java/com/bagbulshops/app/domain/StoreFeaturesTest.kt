package com.bagbulshops.app.domain

import com.bagbulshops.app.data.api.ProductProfitDto
import com.bagbulshops.app.data.api.ProductProfitResponse
import com.bagbulshops.app.data.api.dokanlyJson
import kotlinx.serialization.decodeFromString
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PrintOptionsTest {
    private fun opts(vararg pairs: Pair<String, String>): PrintOptions {
        val map = mapOf(*pairs)
        return PrintOptions.fromSettings { map[it] ?: "" }
    }

    @Test fun defaultsWhenSettingsMissing() {
        val o = opts()
        assertEquals("classic", o.a4Design)
        assertEquals("pos80", o.thermalDesign)
        assertEquals("round", o.stamp)
        assertNull(o.stampImgId)
        assertFalse(o.stampOn)
        assertFalse(o.showReviewQr)
    }

    @Test fun readsChosenDesigns() {
        val o = opts("bill_a4_design" to "maroon", "bill_thermal_design" to "gst80")
        assertEquals("maroon", o.a4Design)
        assertEquals("gst80", o.thermalDesign)
    }

    @Test fun unknownDesignsFallBack() {
        val o = opts("bill_a4_design" to "fancy", "bill_thermal_design" to "wide")
        assertEquals("classic", o.a4Design)
        assertEquals("pos80", o.thermalDesign)
    }

    @Test fun roundStampUsesRoundImage() {
        val o = opts("bill_stamp" to "round", "bill_stamp_img" to "42", "bill_stamp_img_rect" to "77")
        assertEquals(42L, o.stampImgId)
        assertTrue(o.stampOn)
    }

    @Test fun rectStampUsesRectImage() {
        val o = opts("bill_stamp" to "rect", "bill_stamp_img" to "42", "bill_stamp_img_rect" to "77")
        assertEquals(77L, o.stampImgId)
        assertTrue(o.stampOn)
    }

    @Test fun stampOffNeverPrints() {
        val o = opts("bill_stamp" to "off", "bill_stamp_img" to "42")
        assertNull(o.stampImgId)
        assertFalse(o.stampOn)
    }

    @Test fun stampWithoutImageIsOff() {
        val o = opts("bill_stamp" to "round", "bill_stamp_img" to "")
        assertNull(o.stampImgId)
        assertFalse(o.stampOn)
    }

    @Test fun reviewQrNeedsHttpsLinkAndToggleOn() {
        assertTrue(opts("google_review_link" to "https://g.page/r/x", "review_qr_on" to "1").showReviewQr)
        assertFalse(opts("google_review_link" to "https://g.page/r/x", "review_qr_on" to "0").showReviewQr)
        assertFalse(opts("google_review_link" to "http://g.page/r/x", "review_qr_on" to "1").showReviewQr)
        assertFalse(opts("google_review_link" to "", "review_qr_on" to "1").showReviewQr)
    }

    @Test fun reviewQrDefaultsOnWhenKeyMissing() {
        assertTrue(opts("google_review_link" to "https://g.page/r/x").showReviewQr)
    }
}

class SlotCodecTest {
    @Test fun parseEditorLines() {
        val slots = SlotCodec.parseLines("Morning | 08:00 | 11:00 | 20\nEvening | 17:00 | 20:00 |")
        assertEquals(2, slots.size)
        assertEquals(SlotDef("Morning", "08:00", "11:00", 20, ""), slots[0])
        assertEquals(SlotDef("Evening", "17:00", "20:00", 0, ""), slots[1])
    }

    @Test fun blankAndLabelLessLinesAreSkipped() {
        val slots = SlotCodec.parseLines("\n  \n| 08:00 | 11:00 | 5\nNoon")
        assertEquals(listOf(SlotDef("Noon")), slots)
    }

    @Test fun lineRoundTrip() {
        val original = listOf(
            SlotDef("Morning", "08:00", "11:00", 20),
            SlotDef("Evening", "17:00", "20:00", 0)
        )
        assertEquals(original, SlotCodec.parseLines(SlotCodec.formatLines(original)))
    }

    @Test fun jsonRoundTrip() {
        val original = listOf(SlotDef("Morning", "08:00", "11:00", 20, "10:30"))
        val json = SlotCodec.toJson(original)
        assertEquals(original, SlotCodec.parseJson(json))
        assertTrue(json.contains("\"cap\":20"))
    }

    @Test fun legacyStringSlotsParse() {
        val slots = SlotCodec.parseJson("[\"Morning\", \"Evening\"]")
        assertEquals(listOf(SlotDef("Morning"), SlotDef("Evening")), slots)
    }

    @Test fun badJsonGivesEmpty() {
        assertEquals(emptyList<SlotDef>(), SlotCodec.parseJson("not json"))
        assertEquals(emptyList<SlotDef>(), SlotCodec.parseJson(""))
    }

    @Test fun labelIsCappedAt60() {
        val slots = SlotCodec.parseLines("x".repeat(80) + " | 08:00")
        assertEquals(60, slots[0].label.length)
    }
}

class ProfitMathTest {
    private val known = ProductProfitDto(name = "Bulb", qty = 12.0, sales = 5556.0, cost = 3600.0, profit = 1956.0, marginPct = 35.2, costSet = true)
    private val unknown = ProductProfitDto(name = "Cable", qty = 30.0, sales = 4470.0, cost = 0.0, profit = null, marginPct = null, costSet = false)

    @Test fun costNotSetProfitIsUnknown() {
        assertEquals(1956.0, ProfitMath.knownProfit(known)!!, 0.001)
        assertNull(ProfitMath.knownProfit(unknown))
    }

    @Test fun totalsExcludeCostNotSetRows() {
        val rows = listOf(known, unknown)
        assertEquals(10026.0, ProfitMath.totalSales(rows), 0.001)
        assertEquals(1956.0, ProfitMath.totalKnownProfit(rows), 0.001)
        assertEquals(1, ProfitMath.costNotSetCount(rows))
    }

    @Test fun serverJsonWithNullProfitDecodes() {
        val json = """
            {"ok":true,"items":[
              {"name":"Bulb","qty":12,"sales":5556,"cost":3600,"costed_qty":12,"cost_set":true,"profit":1956,"margin_pct":35.2},
              {"name":"Cable","qty":30,"sales":4470,"cost":900,"costed_qty":10,"cost_set":false,"profit":null,"margin_pct":null}
            ]}
        """.trimIndent()
        val resp = dokanlyJson.decodeFromString<ProductProfitResponse>(json)
        assertEquals(2, resp.items.size)
        assertTrue(resp.items[0].costSet)
        assertEquals(1956.0, resp.items[0].profit!!, 0.001)
        assertFalse(resp.items[1].costSet)
        assertNull(resp.items[1].profit)
        assertNull(resp.items[1].marginPct)
    }

    @Test fun csvMarksCostNotSet() {
        val csv = ProfitMath.csv(listOf(known, unknown))
        assertTrue(csv.contains("cost not set"))
        assertTrue(csv.contains("TOTAL"))
        assertTrue(csv.lines().first().startsWith("Product,Qty sold"))
    }
}

class StoreFeatureMathTest {
    @Test fun deadDaysClampsToServerValues() {
        assertEquals(30, StoreFeatureMath.deadDays("30"))
        assertEquals(60, StoreFeatureMath.deadDays("60"))
        assertEquals(90, StoreFeatureMath.deadDays("90"))
        assertEquals(60, StoreFeatureMath.deadDays("45"))
        assertEquals(60, StoreFeatureMath.deadDays(""))
    }

    @Test fun dkBarcodeFormat() {
        assertEquals("DK000001", StoreFeatureMath.dkBarcode(1))
        assertEquals("DK000123", StoreFeatureMath.dkBarcode(123))
        assertEquals("DK1234567", StoreFeatureMath.dkBarcode(1234567))
    }

    @Test fun topDealPicksBiggestRealDiscount() {
        val deal = StoreFeatureMath.topDeal(
            listOf(
                Triple("Saree", 559.0, 999.0),
                Triple("Cable", 99.0, 499.0),
                Triple("Bulb", 463.0, null),
                Triple("NoDeal", 100.0, 100.0)
            )
        )
        assertEquals("Cable", deal!!.name)
        assertEquals(80, deal.offPct)
        assertTrue(StoreFeatureMath.topDealLine(deal).contains("80% OFF"))
    }

    @Test fun topDealNullWhenNoDiscount() {
        assertNull(StoreFeatureMath.topDeal(listOf(Triple("Bulb", 463.0, null))))
        assertEquals("", StoreFeatureMath.topDealLine(null))
    }
}
