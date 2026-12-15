package com.bagbulshops.app.domain

import com.bagbulshops.app.data.api.DaybookDayDto
import com.bagbulshops.app.ui.BillingState
import com.bagbulshops.app.ui.CartLine
import com.bagbulshops.app.ui.PayMode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class CalcEvalTest {
    @Test fun plainAmount() = assertEquals(120.0, CalcEval.eval("120")!!, 0.001)
    @Test fun multiply() = assertEquals(150.0, CalcEval.eval("3×50")!!, 0.001)
    @Test fun multiplyAscii() = assertEquals(150.0, CalcEval.eval("3x50")!!, 0.001)
    @Test fun precedence() = assertEquals(170.0, CalcEval.eval("120+3×50-100")!!, 0.001)
    @Test fun decimals() = assertEquals(99.5, CalcEval.eval("49.75×2")!!, 0.001)
    @Test fun subtraction() = assertEquals(70.0, CalcEval.eval("100-30")!!, 0.001)
    @Test fun rejectsLetters() = assertNull(CalcEval.eval("abc"))
    @Test fun rejectsDoubleOp() = assertNull(CalcEval.eval("3++50"))
    @Test fun rejectsTrailingOp() = assertNull(CalcEval.eval("3×"))
    @Test fun rejectsEmpty() = assertNull(CalcEval.eval(""))
    @Test fun rejectsDivision() = assertNull(CalcEval.eval("10/2"))
    @Test fun labelMultiply() = assertEquals("3 × 50", CalcEval.label("3x50"))
    @Test fun labelPlainIsEmpty() = assertEquals("", CalcEval.label("120"))
}

class MoneyFmtTest {
    @Test fun indianGrouping() = assertEquals("1,25,000", MoneyFmt.indian(125000.0))
    @Test fun thousands() = assertEquals("1,250", MoneyFmt.indian(1250.0))
    @Test fun paise() = assertEquals("1,250.50", MoneyFmt.indian(1250.5))
    @Test fun small() = assertEquals("99", MoneyFmt.indian(99.0))
    @Test fun rsPrefix() = assertEquals("₹463", MoneyFmt.rs(463.0))
    @Test fun lakh() = assertEquals("10,00,000", MoneyFmt.indian(1000000.0))
    @Test fun parsePlain() = assertEquals(250.5, MoneyFmt.parse("250.5")!!, 0.001)
    @Test fun parseWithCommas() = assertEquals(1250.0, MoneyFmt.parse("1,250")!!, 0.001)
    @Test fun parseBad() = assertNull(MoneyFmt.parse("12a"))
}

class StockRulesTest {
    private data class Row(val name: String, val stock: Int, val preorder: Boolean)

    @Test fun outOfStockSortsLast() {
        val rows = listOf(
            Row("AAA Out", 0, false),
            Row("ZZZ In", 5, false),
            Row("MMM Preorder", 0, true),
            Row("BBB Low", 1, false)
        )
        val sorted = StockRules.sortItems(rows, { it.stock }, { it.preorder }, { it.name })
        assertEquals(listOf("BBB Low", "MMM Preorder", "ZZZ In", "AAA Out"), sorted.map { it.name })
    }

    @Test fun preorderIsNotOutOfStock() {
        assertEquals(false, StockRules.isOutOfStock(0, true))
        assertEquals(true, StockRules.isOutOfStock(0, false))
    }

    @Test fun lowIncludesOutOfStock() {
        assertEquals(true, StockRules.isLow(0, 3))
        assertEquals(true, StockRules.isLow(3, 3))
        assertEquals(false, StockRules.isLow(4, 3))
    }

    @Test fun summaryWording() {
        assertEquals("Low stock: 5 items, 2 out of stock", StockRules.summaryText(5, 2))
    }
}

class QueueRulesTest {
    @Test fun networkErrorGoesBackToPending() {
        assertEquals(QueueState.PENDING, QueueRules.nextOnNetworkError(QueueState.SENDING))
    }

    @Test fun serverRejectFails() {
        assertEquals(QueueState.FAILED, QueueRules.nextOnServerReject(QueueState.SENDING))
    }

    @Test fun ackSyncs() {
        assertEquals(QueueState.SYNCED, QueueRules.nextOnAck(QueueState.SENDING))
    }

    @Test fun labelsAreClear() {
        assertEquals("Saved on phone — will sync", QueueRules.label(QueueState.PENDING))
        assertEquals("Synced", QueueRules.label(QueueState.SYNCED))
    }
}

class GstMathTest {
    @Test fun exclusive18() {
        val r = GstMath.calc(900.0, 18.0, inclusive = false)
        assertEquals(162.0, r.tax, 0.001)
        assertEquals(81.0, r.cgst, 0.001)
        assertEquals(81.0, r.sgst, 0.001)
        assertEquals(900.0, r.taxable, 0.001)
        assertEquals(1062.0, r.total, 0.001)
    }

    @Test fun inclusive18() {
        val r = GstMath.calc(1180.0, 18.0, inclusive = true)
        assertEquals(1000.0, r.taxable, 0.001)
        assertEquals(180.0, r.tax, 0.001)
        assertEquals(1180.0, r.total, 0.001)
    }

    @Test fun rateZero() {
        val r = GstMath.calc(500.0, 0.0, inclusive = false)
        assertEquals(0.0, r.tax, 0.001)
        assertEquals(500.0, r.taxable, 0.001)
        assertEquals(500.0, r.total, 0.001)
    }

    @Test fun exclusive5CleanSplit() {
        val r = GstMath.calc(1000.0, 5.0, inclusive = false)
        assertEquals(50.0, r.tax, 0.001)
        assertEquals(25.0, r.cgst, 0.001)
        assertEquals(25.0, r.sgst, 0.001)
        assertEquals(1050.0, r.total, 0.001)
    }

    @Test fun inclusiveOddAmount() {
        val r = GstMath.calc(999.0, 18.0, inclusive = true)
        assertEquals(152.39, r.tax, 0.001)
        assertEquals(846.61, r.taxable, 0.001)
        assertEquals(999.0, r.total, 0.001)
        assertEquals(r.tax, MoneyFmt.r2(r.cgst + r.sgst), 0.011)
    }

    @Test fun rateClampedTo28() {
        val r = GstMath.calc(100.0, 40.0, inclusive = false)
        assertEquals(28.0, r.tax, 0.001)
    }
}

class EmiMathTest {
    @Test fun monthly() = assertEquals(196.67, EmiMath.monthly(590.0, 3), 0.001)

    @Test fun scheduleSumsToTotal() {
        val s = EmiMath.schedule(590.0, 3, 0L)
        assertEquals(listOf(196.67, 196.67, 196.66), s.map { it.amount })
        assertEquals(590.0, MoneyFmt.r2(s.sumOf { it.amount }), 0.001)
    }

    @Test fun scheduleDatesEvery30Days() {
        val s = EmiMath.schedule(1200.0, 2, 1000L)
        assertEquals(1000L + 30 * 86400_000L, s[0].dueAt)
        assertEquals(1000L + 60 * 86400_000L, s[1].dueAt)
        assertEquals(listOf(1, 2), s.map { it.n })
    }
}

class AgeingMathTest {
    @Test fun buckets() {
        assertEquals("0-30", AgeingMath.bucketFor(0))
        assertEquals("0-30", AgeingMath.bucketFor(30))
        assertEquals("31-60", AgeingMath.bucketFor(31))
        assertEquals("31-60", AgeingMath.bucketFor(60))
        assertEquals("61-90", AgeingMath.bucketFor(61))
        assertEquals("61-90", AgeingMath.bucketFor(90))
        assertEquals("90+", AgeingMath.bucketFor(91))
    }

    @Test fun labels() {
        assertEquals("0–30 days", AgeingMath.bucketLabel("0-30"))
        assertEquals("90+ days", AgeingMath.bucketLabel("90+"))
    }
}

class MoneyMathTest {
    @Test fun daybookRunningBalance() {
        val days = listOf(
            DaybookDayDto(date = "2026-12-07", cashIn = 100.0, upiIn = 50.0, onlineIn = 20.0, dueIn = 500.0, out = 30.0),
            DaybookDayDto(date = "2026-12-08", cashIn = 200.0, upiIn = 0.0, onlineIn = 0.0, dueIn = 0.0, out = 20.0)
        )
        val rows = MoneyMath.daybookWithBalance(days)
        assertEquals("2026-12-08", rows[0].day.date)
        assertEquals(300.0, rows[0].balance, 0.001)
        assertEquals(180.0, rows[0].net, 0.001)
        assertEquals(120.0, rows[1].balance, 0.001)
        assertEquals(150.0, rows[1].moneyIn, 0.001)
    }
}

class ReturnMathTest {
    private val day = 86400_000L

    @Test fun daysLeftInsideWindow() {
        assertEquals(7, ReturnMath.daysLeft(0L, 7, 0L))
        assertEquals(4, ReturnMath.daysLeft(0L, 7, 3 * day))
        assertEquals(true, ReturnMath.windowOk(0L, 7, 7 * day))
    }

    @Test fun windowOver() {
        assertEquals(-1, ReturnMath.daysLeft(0L, 7, 8 * day))
        assertEquals(false, ReturnMath.windowOk(0L, 7, 8 * day))
    }
}

class AmountWordsTest {
    @Test fun zero() = assertEquals("Zero rupees only", AmountWords.inWords(0.0))
    @Test fun thousands() = assertEquals("One Thousand Sixty Two rupees only", AmountWords.inWords(1062.0))
    @Test fun lakh() = assertEquals("One Lakh rupees only", AmountWords.inWords(100000.0))
    @Test fun bigIndian() = assertEquals("Twelve Lakh Thirty Four Thousand Five Hundred Sixty Seven rupees only", AmountWords.inWords(1234567.0))
    @Test fun hundred() = assertEquals("One Hundred rupees only", AmountWords.inWords(100.0))
    @Test fun roundsPaise() = assertEquals("One Hundred rupees only", AmountWords.inWords(99.6))
}

class BillingGstTest {
    private fun state(price: Double, gstOn: Boolean, rate: Double, inclusive: Boolean, payMode: PayMode = PayMode.CASH, paidText: String = "") =
        BillingState(
            cart = listOf(CartLine(1, null, "Item", null, price, 1, 10)),
            payMode = payMode,
            paidText = paidText,
            gstOn = gstOn,
            gstRate = rate,
            gstInclusive = inclusive
        )

    @Test fun exclusiveAddsTax() {
        val s = state(900.0, gstOn = true, rate = 18.0, inclusive = false)
        assertEquals(162.0, s.tax.tax, 0.001)
        assertEquals(1062.0, s.effectiveTotal, 0.001)
        assertEquals(1062.0, s.paidAmount, 0.001)
        assertEquals(0.0, s.dueAmount, 0.001)
    }

    @Test fun exclusiveDueRecomputes() {
        val s = state(900.0, gstOn = true, rate = 18.0, inclusive = false, payMode = PayMode.DUE, paidText = "62")
        assertEquals(1000.0, s.dueAmount, 0.001)
    }

    @Test fun inclusiveKeepsTotal() {
        val s = state(1180.0, gstOn = true, rate = 18.0, inclusive = true)
        assertEquals(180.0, s.tax.tax, 0.001)
        assertEquals(1180.0, s.effectiveTotal, 0.001)
    }

    @Test fun gstOffUnchanged() {
        val s = state(900.0, gstOn = false, rate = 18.0, inclusive = false)
        assertEquals(0.0, s.tax.tax, 0.001)
        assertEquals(900.0, s.effectiveTotal, 0.001)
    }
}

class HomeMathTest {
    @Test fun couponDateKeyIst() {
        // 2026-12-31 23:59:59 IST = 2026-12-31T18:29:59Z
        assertEquals("2026-12-31", couponDateKey(1798734599000L))
    }

    @Test fun couponCodeRules() {
        assertEquals(true, isValidCouponCode("EID10"))
        assertEquals(true, isValidCouponCode("eid10"))
        assertEquals(false, isValidCouponCode("EI"))
        assertEquals(false, isValidCouponCode("EID 10"))
        assertEquals(false, isValidCouponCode("EID-10"))
        assertEquals(false, isValidCouponCode("ABCDEFGHIJKLMNOPQRSTU"))
    }

    @Test fun bcoinWorthCalc() {
        assertEquals(250.0, bcoinWorth(500, 0.5), 0.001)
        assertEquals(0.0, bcoinWorth(0, 0.5), 0.001)
        assertEquals(50.0, bcoinWorth(100, 0.0), 0.001) // falls back to 0.5
    }

    @Test fun usersTabsAndSearch() {
        val users = listOf(
            com.bagbulshops.app.data.api.ShopUserDto(phone = "9811111111", name = "Rahim", normal = true, type = "normal"),
            com.bagbulshops.app.data.api.ShopUserDto(phone = "9822222222", name = "Sita", email = "sita@example.com", website = true, type = "website"),
            com.bagbulshops.app.data.api.ShopUserDto(phone = "9833333333", name = "Both User", normal = true, website = true, type = "both")
        )
        assertEquals(3, filterUsers(users, "all", "").size)
        assertEquals(listOf("Sita", "Both User"), filterUsers(users, "website", "").map { it.name })
        assertEquals(listOf("Rahim", "Both User"), filterUsers(users, "normal", "").map { it.name })
        assertEquals(listOf("Sita"), filterUsers(users, "all", "sita@example").map { it.name })
        assertEquals(listOf("Both User"), filterUsers(users, "all", "8333").map { it.name })
        assertEquals(0, filterUsers(users, "website", "rahim").size)
    }

    @Test fun quotationTotalsClampDiscount() {
        val t = quotationTotals(listOf(2.0 to 100.0, 1.0 to 50.5), 30.0)
        assertEquals(250.5, t.subtotal, 0.001)
        assertEquals(30.0, t.discount, 0.001)
        assertEquals(220.5, t.total, 0.001)
        val clamped = quotationTotals(listOf(1.0 to 100.0), 500.0)
        assertEquals(100.0, clamped.discount, 0.001)
        assertEquals(0.0, clamped.total, 0.001)
    }

    @Test fun gstChipStates() {
        assertEquals("ready", gstChipState(true, "19ABCDE1234F1Z5"))
        assertEquals("add-gstin", gstChipState(true, ""))
        assertEquals("off", gstChipState(false, "19ABCDE1234F1Z5"))
    }

    @Test fun sectionIndices() {
        assertEquals(1, gstSectionIndex("gstr1", false))
        assertEquals(5, gstSectionIndex("einvoice", true))
        assertEquals(5, gstSectionIndex("eway", true))
        assertEquals(-1, gstSectionIndex("", false))
        assertEquals(5, caSectionIndex("daybook", false))
        assertEquals(8, caSectionIndex("export", true))
        assertEquals(0, caSectionIndex("pl", false))
        assertEquals(4, reportsSectionIndex("stock", false))
        assertEquals(-1, reportsSectionIndex("nope", false))
    }
}

class PhotoUploadTest {
    @Test fun sampleSizeDownscales() {
        assertEquals(1, com.bagbulshops.app.data.photo.PhotoUpload.sampleSize(800, 600))
        assertEquals(2, com.bagbulshops.app.data.photo.PhotoUpload.sampleSize(2400, 1800))
        assertEquals(4, com.bagbulshops.app.data.photo.PhotoUpload.sampleSize(4800, 3600))
    }

    @Test fun scaledSizeKeepsAspect() {
        assertEquals(1200 to 900, com.bagbulshops.app.data.photo.PhotoUpload.scaledSize(2400, 1800))
        assertEquals(800 to 600, com.bagbulshops.app.data.photo.PhotoUpload.scaledSize(800, 600))
        assertEquals(900 to 1200, com.bagbulshops.app.data.photo.PhotoUpload.scaledSize(1800, 2400))
    }

    @Test fun photoUrl() {
        assertEquals("https://dokanlyapp.pages.dev/img/42", com.bagbulshops.app.ui.components.productPhotoUrl(42))
        assertNull(com.bagbulshops.app.ui.components.productPhotoUrl(null))
        assertNull(com.bagbulshops.app.ui.components.productPhotoUrl(0))
    }
}

class BillingModeTest {
    @Test fun pureCalcKeepsCalcChannel() {
        assertEquals("calc", com.bagbulshops.app.ui.billSaveChannel(calcOnly = false, cartEmpty = true))
        assertEquals("calc", com.bagbulshops.app.ui.billSaveChannel(calcOnly = true, cartEmpty = false))
        assertNull(com.bagbulshops.app.ui.billSaveChannel(calcOnly = false, cartEmpty = false))
    }

    @Test fun itemsIncludedRules() {
        assertEquals(true, com.bagbulshops.app.ui.billSaveItemsIncluded(calcOnly = false, cartEmpty = false))
        assertEquals(false, com.bagbulshops.app.ui.billSaveItemsIncluded(calcOnly = false, cartEmpty = true))
        assertEquals(false, com.bagbulshops.app.ui.billSaveItemsIncluded(calcOnly = true, cartEmpty = false))
    }

    @Test fun mixedBillSubtotal() {
        val s = BillingState(
            cart = listOf(CartLine(1, null, "Cable", null, 100.0, 2, 10)),
            calcLines = listOf(com.bagbulshops.app.ui.CalcLine("3x50", 150.0))
        )
        assertEquals(200.0, s.itemsSubtotal, 0.001)
        assertEquals(150.0, s.calcSubtotal, 0.001)
        assertEquals(350.0, s.subtotal, 0.001)
        assertEquals(true, s.hasLines)
    }
}

class CouponDtoTest {
    @Test fun offerLabels() {
        assertEquals("10% off", com.bagbulshops.app.data.api.CouponDto(kind = "percent", value = 10.0).offerLabel())
        assertEquals("₹50 off", com.bagbulshops.app.data.api.CouponDto(kind = "flat", value = 50.0).offerLabel())
        assertEquals("Free delivery", com.bagbulshops.app.data.api.CouponDto(kind = "ship", value = 0.0).offerLabel())
        assertEquals("12.5% off", com.bagbulshops.app.data.api.CouponDto(kind = "percent", value = 12.5).offerLabel())
    }
}
