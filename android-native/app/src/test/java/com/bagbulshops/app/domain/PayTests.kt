package com.bagbulshops.app.domain

import com.bagbulshops.app.data.api.PayAttemptsResponse
import com.bagbulshops.app.data.api.PayCollectResponse
import com.bagbulshops.app.data.api.dokanlyJson
import kotlinx.serialization.decodeFromString
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PayAlertFilterTest {

    @Test fun allowsMerchantAndBankApps() {
        assertTrue(PayAlertFilter.isAllowedPackage("com.bharatpe.app"))
        assertTrue(PayAlertFilter.isAllowedPackage("net.one97.paytm"))
        assertTrue(PayAlertFilter.isAllowedPackage("com.phonepe.app"))
        assertTrue(PayAlertFilter.isAllowedPackage("com.google.android.apps.nbu.paisa.user"))
        assertTrue(PayAlertFilter.isAllowedPackage("com.sbi.lotusintouch"))
        assertTrue(PayAlertFilter.isAllowedPackage("com.google.android.apps.messaging"))
    }

    @Test fun rejectsUnknownApps() {
        assertFalse(PayAlertFilter.isAllowedPackage("com.whatsapp"))
        assertFalse(PayAlertFilter.isAllowedPackage("com.instagram.android"))
        assertFalse(PayAlertFilter.isAllowedPackage(null))
        assertFalse(PayAlertFilter.isAllowedPackage(""))
    }

    @Test fun bharatpeCredit() {
        assertTrue(PayAlertFilter.looksLikeCredit("BharatPe — You received ₹500.00 from RAHIM UDDIN"))
    }

    @Test fun sbiSmsCredit() {
        assertTrue(
            PayAlertFilter.looksLikeCredit(
                "Your A/c XX1234 credited by Rs.500.37 on 08Dec26. UPI Ref 123456789012. -SBI"
            )
        )
    }

    @Test fun gpayCredit() {
        assertTrue(PayAlertFilter.looksLikeCredit("₹1,250.50 received from Karim Sheikh"))
    }

    @Test fun phonepeBusinessCredit() {
        assertTrue(PayAlertFilter.looksLikeCredit("Payment received: Rs 463.00 via UPI"))
    }

    @Test fun hdfcCreditWithBalance() {
        assertTrue(
            PayAlertFilter.looksLikeCredit(
                "Rs.2000.00 credited to your HDFC Bank A/c XX5678. Avl Bal Rs.15230.45"
            )
        )
    }

    @Test fun debitRejected() {
        assertFalse(PayAlertFilter.looksLikeCredit("Rs.500.00 debited from your account XX1234"))
    }

    @Test fun paidToRejected() {
        assertFalse(PayAlertFilter.looksLikeCredit("You paid Rs.300 to Amazon via UPI"))
    }

    @Test fun otpRejected() {
        assertFalse(PayAlertFilter.looksLikeCredit("Your OTP is 123456 for payment of Rs.500. Do not share."))
    }

    @Test fun promoRejected() {
        assertFalse(PayAlertFilter.looksLikeCredit("Get 50% discount! Pay Rs.99 only today"))
    }

    @Test fun noAmountRejected() {
        assertFalse(PayAlertFilter.looksLikeCredit("Payment received successfully"))
    }

    @Test fun blankRejected() {
        assertFalse(PayAlertFilter.looksLikeCredit(""))
        assertFalse(PayAlertFilter.looksLikeCredit("   "))
    }

    @Test fun extractAmountWithPaise() {
        assertEquals(500.37, PayAlertFilter.extractAmount("credited by Rs.500.37")!!, 0.001)
    }

    @Test fun extractAmountWithCommas() {
        assertEquals(1250.50, PayAlertFilter.extractAmount("₹1,250.50 received")!!, 0.001)
    }

    @Test fun extractAmountRupeeWord() {
        assertEquals(2000.0, PayAlertFilter.extractAmount("INR 2000 credited")!!, 0.001)
    }

    @Test fun extractAmountNone() {
        assertNull(PayAlertFilter.extractAmount("no money here"))
    }

    @Test fun combineJoinsParts() {
        assertEquals(
            "BharatPe — You received ₹500.00",
            PayAlertFilter.combine("BharatPe", "You received ₹500.00", null)
        )
    }

    @Test fun combinePrefersBigText() {
        assertEquals(
            "SBI — Your A/c credited by Rs.500.37 on 08Dec26",
            PayAlertFilter.combine("SBI", "credited", "Your A/c credited by Rs.500.37 on 08Dec26")
        )
    }
}

class PayMoneyFmtTest {
    @Test fun exactPaise() = assertEquals("₹500.37", MoneyFmt.rsExact(500.37))
    @Test fun exactWhole() = assertEquals("₹500.00", MoneyFmt.rsExact(500.0))
    @Test fun exactIndianGrouping() = assertEquals("₹1,250.50", MoneyFmt.rsExact(1250.5))
    @Test fun exactLakh() = assertEquals("₹1,25,000.00", MoneyFmt.rsExact(125000.0))
    @Test fun exactRoundsPaise() = assertEquals("₹0.30", MoneyFmt.rsExact(0.1 + 0.2))
    @Test fun exactZero() = assertEquals("₹0.00", MoneyFmt.rsExact(0.0))
}

class PayFmtTest {
    @Test fun providerLabels() {
        assertEquals("Free QR", PayFmt.providerLabel("freeqr"))
        assertEquals("PhonePe", PayFmt.providerLabel("phonepe"))
        assertEquals("Paytm", PayFmt.providerLabel("paytm"))
        assertEquals("Manual UPI", PayFmt.providerLabel("manual"))
        assertEquals("UPI", PayFmt.providerLabel(""))
    }

    @Test fun statusLabels() {
        assertEquals("Waiting", PayFmt.statusLabel("waiting"))
        assertEquals("Paid", PayFmt.statusLabel("paid"))
        assertEquals("Expired", PayFmt.statusLabel("expired"))
        assertEquals("Failed", PayFmt.statusLabel("failed"))
        assertEquals("Cancelled", PayFmt.statusLabel("cancelled"))
    }

    @Test fun kindLabels() {
        assertEquals("Bill #12", PayFmt.kindLabel("bill", "Bill #12"))
        assertEquals("Bill payment", PayFmt.kindLabel("bill", ""))
        assertEquals("Order payment", PayFmt.kindLabel("order", ""))
        assertEquals("Baki payment", PayFmt.kindLabel("baki", ""))
    }

    @Test fun countdown() {
        assertEquals("4:32", PayFmt.countdownText(272))
        assertEquals("0:09", PayFmt.countdownText(9))
        assertEquals("0:00", PayFmt.countdownText(0))
        assertEquals("0:00", PayFmt.countdownText(-30))
        assertEquals("10:00", PayFmt.countdownText(600))
    }

    @Test fun billCollectable() {
        assertTrue(PayFmt.billCollectable("ok", "due", 170.0))
        assertTrue(PayFmt.billCollectable("ok", "upi", 0.0))
        assertFalse(PayFmt.billCollectable("ok", "cash", 0.0))
        assertFalse(PayFmt.billCollectable("void", "upi", 100.0))
    }

    @Test fun orderCollectable() {
        assertTrue(PayFmt.orderCollectable("placed", "upi", "awaiting"))
        assertTrue(PayFmt.orderCollectable("confirmed", "upi", "pending"))
        assertFalse(PayFmt.orderCollectable("placed", "upi", "paid"))
        assertFalse(PayFmt.orderCollectable("placed", "cod", "cod"))
        assertFalse(PayFmt.orderCollectable("cancelled", "upi", "awaiting"))
        assertFalse(PayFmt.orderCollectable("delivered", "upi", "awaiting"))
    }
}

class UpiQrTest {
    @Test fun parseBharatPeQr() {
        val qr = PayFmt.parseUpiQr("upi://pay?pa=bharatpe.123456@yesbank&pn=BAGBUL%20SHOPS&cu=INR")
        assertEquals("bharatpe.123456@yesbank", qr!!.upiId)
        assertEquals("BAGBUL SHOPS", qr.name)
    }

    @Test fun parseBankQrWithAmount() {
        val qr = PayFmt.parseUpiQr("upi://pay?pa=9000000001@upi&pn=Bagbul+Mondal&am=500.00")
        assertEquals("9000000001@upi", qr!!.upiId)
        assertEquals("Demo Shopkeeper", qr.name)
    }

    @Test fun parseNoName() {
        val qr = PayFmt.parseUpiQr("upi://pay?pa=shop@okhdfcbank")
        assertEquals("shop@okhdfcbank", qr!!.upiId)
        assertEquals("", qr.name)
    }

    @Test fun parseRejectsNonUpi() {
        assertNull(PayFmt.parseUpiQr("https://example.com/pay"))
        assertNull(PayFmt.parseUpiQr("upi://pay?pn=OnlyName"))
        assertNull(PayFmt.parseUpiQr(""))
    }

    @Test fun validUpiIds() {
        assertTrue(PayFmt.isValidUpiId("9000000001@upi"))
        assertTrue(PayFmt.isValidUpiId("bagbulshops@okhdfcbank"))
        assertTrue(PayFmt.isValidUpiId("bharatpe.123456@yesbank"))
        assertTrue(PayFmt.isValidUpiId("shop-1@paytm"))
    }

    @Test fun invalidUpiIds() {
        assertFalse(PayFmt.isValidUpiId("bagbulshops"))
        assertFalse(PayFmt.isValidUpiId("@upi"))
        assertFalse(PayFmt.isValidUpiId("shop@"))
        assertFalse(PayFmt.isValidUpiId("shop @upi"))
        assertFalse(PayFmt.isValidUpiId(""))
    }

    @Test fun receiverLabels() {
        assertEquals("BharatPe", PayFmt.receiverLabel("bharatpe"))
        assertEquals("Bank Merchant UPI", PayFmt.receiverLabel("bank"))
        assertEquals("FamPay", PayFmt.receiverLabel("fampay"))
        assertEquals("Other UPI", PayFmt.receiverLabel("other"))
        assertEquals("BharatPe", PayFmt.receiverLabel(""))
    }

    @Test fun famWarningLevels() {
        assertEquals(0, PayFmt.famWarningLevel(0.0))
        assertEquals(0, PayFmt.famWarningLevel(4499.99))
        assertEquals(1, PayFmt.famWarningLevel(4500.0))
        assertEquals(1, PayFmt.famWarningLevel(4999.0))
        assertEquals(2, PayFmt.famWarningLevel(5000.0))
        assertEquals(2, PayFmt.famWarningLevel(9499.0))
        assertEquals(3, PayFmt.famWarningLevel(9500.0))
        assertEquals(3, PayFmt.famWarningLevel(10000.0))
    }

    @Test fun famWarningTexts() {
        assertNull(PayFmt.famWarningText(1000.0, 0.0))
        assertTrue(PayFmt.famWarningText(4600.0, 0.0)!!.contains("₹5,000"))
        assertTrue(PayFmt.famWarningText(6000.0, 39.0)!!.contains("₹39"))
        assertTrue(PayFmt.famWarningText(9600.0, 49.0)!!.contains("BharatPe"))
    }
}

class PayDtoTest {
    @Test fun collectResponseParses() {
        val json = """
            {"ok":true,"attempt_id":42,"provider":"freeqr","amount_pay":500.37,"amount_base":500,
             "upi_link":"upi://pay?pa=shop@upi&am=500.37","redirect_url":"","expires_at":1733600000000,"merchant_ref":"DKN42"}
        """.trimIndent()
        val r = dokanlyJson.decodeFromString<PayCollectResponse>(json)
        assertTrue(r.ok)
        assertEquals(42L, r.attemptId)
        assertEquals("freeqr", r.provider)
        assertEquals(500.37, r.amountPay, 0.001)
        assertEquals(500.0, r.amountBase, 0.001)
        assertEquals("upi://pay?pa=shop@upi&am=500.37", r.upiLink)
        assertEquals(1733600000000L, r.expiresAt)
    }

    @Test fun collectResponseStringIdParses() {
        val json = """{"ok":true,"attempt_id":"77","provider":"phonepe","amount_pay":463,"amount_base":463,"redirect_url":"https://example.com/pay"}"""
        val r = dokanlyJson.decodeFromString<PayCollectResponse>(json)
        assertEquals(77L, r.attemptId)
        assertEquals("", r.upiLink)
        assertEquals("https://example.com/pay", r.redirectUrl)
    }

    @Test fun freeqrTestResponseParses() {
        val json = """{"ok":true,"attempt_id":99,"upi_link":"upi://pay?pa=shop@upi&am=1.00","amount_pay":1.00,"expires_at":1733600000000}"""
        val r = dokanlyJson.decodeFromString<com.bagbulshops.app.data.api.PayTestResponse>(json)
        assertEquals(99L, r.attemptId)
        assertEquals(1.0, r.amountPay, 0.001)
        assertEquals("upi://pay?pa=shop@upi&am=1.00", r.upiLink)
    }

    @Test fun attemptsListParses() {
        val json = """
            {"ok":true,"attempts":[
              {"id":3,"kind":"bill","ref_label":"Bill #12","provider":"freeqr","amount_base":500,"amount_pay":500.37,"status":"paid","utr":"123456789012","created_at":1733600000000,"paid_at":1733600060000},
              {"id":2,"kind":"order","ref_label":"Order BP1005","provider":"paytm","amount_base":463,"amount_pay":463,"status":"waiting","utr":null,"created_at":1733599000000,"paid_at":0}
            ]}
        """.trimIndent()
        val r = dokanlyJson.decodeFromString<PayAttemptsResponse>(json)
        assertEquals(2, r.attempts.size)
        assertEquals("Bill #12", r.attempts[0].refLabel)
        assertEquals("paid", r.attempts[0].status)
        assertEquals("123456789012", r.attempts[0].utr)
        assertNull(r.attempts[1].utr)
        assertEquals("waiting", r.attempts[1].status)
    }
}
