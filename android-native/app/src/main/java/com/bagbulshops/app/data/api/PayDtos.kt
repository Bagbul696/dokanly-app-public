package com.bagbulshops.app.data.api

import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.descriptors.PrimitiveKind
import kotlinx.serialization.descriptors.PrimitiveSerialDescriptor
import kotlinx.serialization.descriptors.SerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.JsonDecoder
import kotlinx.serialization.json.JsonPrimitive

/**
 * Payment gateway DTOs (v3.3.0) for the pay endpoints under the existing
 * session-cookie auth. Ids are numbers in this API, but accept numeric strings
 * too so a server-side change cannot break parsing.
 */
object FlexibleLongSerializer : KSerializer<Long> {
    override val descriptor: SerialDescriptor = PrimitiveSerialDescriptor("FlexibleLong", PrimitiveKind.LONG)

    override fun serialize(encoder: Encoder, value: Long) {
        encoder.encodeLong(value)
    }

    override fun deserialize(decoder: Decoder): Long {
        val jsonDecoder = decoder as? JsonDecoder ?: return decoder.decodeLong()
        val el = jsonDecoder.decodeJsonElement()
        val prim = el as? JsonPrimitive ?: return 0L
        return prim.content.toLongOrNull() ?: prim.content.toDoubleOrNull()?.toLong() ?: 0L
    }
}

@Serializable
data class PayCollectRequest(
    @SerialName("bill_id") val billId: Long? = null,
    @SerialName("order_id") val orderId: Long? = null
)

@Serializable
data class PayCollectResponse(
    val ok: Boolean = false,
    val error: String? = null,
    @Serializable(with = FlexibleLongSerializer::class)
    @SerialName("attempt_id") val attemptId: Long = 0,
    val provider: String = "",
    @SerialName("amount_pay") val amountPay: Double = 0.0,
    @SerialName("amount_base") val amountBase: Double = 0.0,
    @SerialName("upi_link") val upiLink: String = "",
    @SerialName("redirect_url") val redirectUrl: String = "",
    @SerialName("expires_at") val expiresAt: Long = 0,
    @SerialName("merchant_ref") val merchantRef: String = ""
)

@Serializable
data class PayIdRequest(
    @Serializable(with = FlexibleLongSerializer::class) val id: Long
)

@Serializable
data class PayAttemptResponse(
    val ok: Boolean = false,
    val error: String? = null,
    @Serializable(with = FlexibleLongSerializer::class) val id: Long = 0,
    val status: String = "waiting",
    @SerialName("amount_pay") val amountPay: Double = 0.0,
    @SerialName("amount_base") val amountBase: Double = 0.0,
    val utr: String? = null,
    @SerialName("paid_at") val paidAt: Long = 0
)

@Serializable
data class PayAttemptDto(
    @Serializable(with = FlexibleLongSerializer::class) val id: Long = 0,
    val kind: String = "",
    @SerialName("ref_label") val refLabel: String = "",
    val provider: String = "",
    @SerialName("amount_base") val amountBase: Double = 0.0,
    @SerialName("amount_pay") val amountPay: Double = 0.0,
    val status: String = "waiting",
    val utr: String? = null,
    @SerialName("created_at") val createdAt: Long = 0,
    @SerialName("paid_at") val paidAt: Long = 0
)

@Serializable
data class PayAttemptsResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val attempts: List<PayAttemptDto> = emptyList(),
    /** ₹ received this month (FamPay guardrail counter). */
    @SerialName("month_inflow") val monthInflow: Double = 0.0,
    /** Estimated FamPay fee for this month, per FamPay's current slabs. */
    @SerialName("fam_fee") val famFee: Double = 0.0,
    /** Gmail email-alert route: last forwarded bank email + its match status. */
    @Serializable(with = FlexibleLongSerializer::class)
    @SerialName("gmail_last_at") val gmailLastAt: Long = 0,
    @SerialName("gmail_last_status") val gmailLastStatus: String = "",
    @SerialName("gmail_endpoint") val gmailEndpoint: String = ""
)

@Serializable
data class PayAlertRequest(
    val source: String,
    val sender: String,
    val text: String
)

@Serializable
data class PayPasteAlertRequest(val text: String)

@Serializable
data class PayAlertResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val matched: Boolean = false,
    val status: String = ""
)

@Serializable
data class PayTestRequest(val provider: String)

@Serializable
data class PayTestResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val message: String = "",
    /** Free QR ₹1 test: a real test attempt to pay and watch. */
    @Serializable(with = FlexibleLongSerializer::class)
    @SerialName("attempt_id") val attemptId: Long = 0,
    @SerialName("upi_link") val upiLink: String = "",
    @SerialName("amount_pay") val amountPay: Double = 0.0,
    @SerialName("expires_at") val expiresAt: Long = 0
)

@Serializable
data class PayAlertTokenResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val token: String = ""
)

/** Settings flags arrive as JSON booleans or "1"/"0" strings depending on the key. */
fun MeResponse.settingFlag(key: String): Boolean =
    setting(key).trim().lowercase() in setOf("1", "true", "yes")
