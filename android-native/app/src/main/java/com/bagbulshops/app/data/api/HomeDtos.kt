package com.bagbulshops.app.data.api

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

// ---------------------------------------------------------------------------
// v3.4.0 Home completion: Bcoin, Coupons, AI Tools, Users, Quotations,
// Online Store crowd meter, item-photo upload. All endpoints already exist
// on the server (web v2.0.4+); these DTOs only describe their JSON.
// ---------------------------------------------------------------------------

// ---- item photo upload ----
@Serializable
data class ImageUploadRequest(val data: String)

@Serializable
data class ImageUploadResponse(
    val ok: Boolean = false,
    val error: String? = null,
    @Serializable(with = FlexibleLongSerializer::class) val id: Long = 0
)

// ---- Bcoin ----
@Serializable
data class CoinCfgDto(
    val on: Boolean = true,
    @SerialName("earnPer100") val earnPer100: Int = 5,
    val value: Double = 0.5,
    @SerialName("minRedeem") val minRedeem: Int = 20,
    @SerialName("maxPct") val maxPct: Int = 50,
    @SerialName("coin_name") val coinName: String = "Bcoin"
)

@Serializable
data class CoinBalanceResponse(
    val ok: Boolean = false,
    val error: String? = null,
    @Serializable(with = FlexibleLongSerializer::class)
    @SerialName("party_id") val partyId: Long? = null,
    val balance: Double = 0.0,
    val cfg: CoinCfgDto = CoinCfgDto(),
    @SerialName("coin_name") val coinName: String = "Bcoin"
)

@Serializable
data class CoinHistoryRow(
    @Serializable(with = FlexibleLongSerializer::class) val id: Long = 0,
    val delta: Double = 0.0,
    val balance: Double = 0.0,
    val kind: String = "",
    val note: String? = null,
    @Serializable(with = FlexibleLongSerializer::class) val at: Long = 0,
    @SerialName("shop_name") val shopName: String? = null
)

@Serializable
data class CoinHistoryResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val balance: Double = 0.0,
    val history: List<CoinHistoryRow> = emptyList()
)

@Serializable
data class CoinLeaderDto(
    val phone: String = "",
    val balance: Double = 0.0
)

@Serializable
data class CoinLeaderboardResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val leaders: List<CoinLeaderDto> = emptyList()
)

@Serializable
data class CoinGiftRequest(
    val phone: String,
    val coins: Int,
    val name: String? = null,
    val note: String? = null
)

@Serializable
data class CoinGiftResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val balance: Double = 0.0
)

// ---- Coupons ----
@Serializable
data class CouponDto(
    @Serializable(with = FlexibleLongSerializer::class) val id: Long = 0,
    val code: String = "",
    val kind: String = "percent",
    val value: Double = 0.0,
    @SerialName("min_order") val minOrder: Double = 0.0,
    @SerialName("expires_at") val expiresAt: Long? = null,
    val active: Boolean = true,
    @SerialName("used_count") val usedCount: Int = 0,
    @Serializable(with = FlexibleLongSerializer::class)
    @SerialName("created_at") val createdAt: Long = 0,
    val scope: String = "all",
    @SerialName("scope_id") val scopeId: Long? = null,
    @SerialName("first_order_only") val firstOrderOnly: Boolean = false,
    @SerialName("auto_apply") val autoApply: Boolean = false,
    @SerialName("max_discount") val maxDiscount: Double = 0.0,
    @SerialName("starts_at") val startsAt: Long? = null,
    val category: String? = null
) {
    fun offerLabel(): String = when (kind) {
        "flat" -> "₹${trimNum(value)} off"
        "ship" -> "Free delivery"
        else -> "${trimNum(value)}% off"
    }

    private fun trimNum(v: Double): String =
        if (v % 1.0 == 0.0) v.toLong().toString() else v.toString()
}

@Serializable
data class CouponsResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val coupons: List<CouponDto> = emptyList()
)

@Serializable
data class CouponSaveRequest(
    val code: String,
    val kind: String,
    val value: Double,
    @SerialName("min_order") val minOrder: Double = 0.0,
    val expires: String? = null,
    val starts: String? = null,
    val active: Boolean = true,
    val scope: String = "all",
    @SerialName("scope_id") val scopeId: Long? = null,
    @SerialName("first_order_only") val firstOrderOnly: Boolean = false,
    @SerialName("auto_apply") val autoApply: Boolean = false,
    @SerialName("max_discount") val maxDiscount: Double = 0.0,
    val category: String? = null
)

// ---- AI Tools / smart-sale reports ----
@Serializable
data class PredictionDto(
    val ok: Boolean = false,
    val trend: String = "",
    val next7: Double = 0.0,
    val note: String = ""
)

@Serializable
data class AiPredictionResponse(
    val ok: Boolean = false,
    val error: String? = null,
    @SerialName("avg_day") val avgDay: Double = 0.0,
    val prediction: PredictionDto = PredictionDto(),
    val advice: String = "",
    @SerialName("ai_used") val aiUsed: Boolean = false
)

@Serializable
data class SmartShelfRow(val name: String = "", val reason: String = "")

@Serializable
data class SmartShelfResponse(
    val ok: Boolean = false,
    val error: String? = null,
    @SerialName("eye_level") val eyeLevel: List<SmartShelfRow> = emptyList(),
    val note: String = ""
)

@Serializable
data class FestivalRow(
    val name: String = "",
    val sold60: Double = 0.0,
    @SerialName("suggested_stock") val suggestedStock: Double = 0.0
)

@Serializable
data class FestivalPlanResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val plan: List<FestivalRow> = emptyList(),
    val note: String = ""
)

@Serializable
data class MoodOfferResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val title: String = "",
    val text: String = ""
)

@Serializable
data class CrowdResponse(
    val ok: Boolean = false,
    val error: String? = null,
    @SerialName("live_customers") val liveCustomers: Int = 0,
    @SerialName("orders_last_hour") val ordersLastHour: Int = 0,
    val meter: String = "Quiet"
)

@Serializable
data class PriceWarRow(
    @SerialName("product_name") val productName: String = "",
    @SerialName("market_price") val marketPrice: Double = 0.0,
    val name: String = "",
    @SerialName("sell_price") val sellPrice: Double = 0.0
)

@Serializable
data class PriceWarResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val alerts: List<PriceWarRow> = emptyList()
)

@Serializable
data class AiDescriptionRequest(
    @SerialName("product_id") val productId: Long? = null,
    val name: String? = null,
    val category: String? = null,
    val price: Double? = null
)

@Serializable
data class AiDescriptionResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val description: String = "",
    @SerialName("ai_used") val aiUsed: Boolean = false
)

@Serializable
data class AiTagsRequest(val name: String, val category: String? = null)

@Serializable
data class AiTagsResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val tags: String = "",
    @SerialName("ai_used") val aiUsed: Boolean = false
)

@Serializable
data class AiReplyRequest(
    val question: String,
    @SerialName("product_id") val productId: Long? = null
)

@Serializable
data class AiReplyResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val reply: String = "",
    @SerialName("ai_used") val aiUsed: Boolean = false
)

@Serializable
data class AiBannerRequest(val offer: String)

@Serializable
data class AiBannerResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val title: String = "",
    val text: String = "",
    @SerialName("ai_used") val aiUsed: Boolean = false
)

@Serializable
data class AiSocialPostRequest(
    @SerialName("product_id") val productId: Long,
    val platform: String = "whatsapp"
)

@Serializable
data class AiShareDto(
    val whatsapp: String = "",
    val telegram: String = "",
    val facebook: String = ""
)

@Serializable
data class AiSocialPostResponse(
    val ok: Boolean = false,
    val error: String? = null,
    @Serializable(with = FlexibleLongSerializer::class) val id: Long = 0,
    val text: String = "",
    val share: AiShareDto = AiShareDto(),
    @SerialName("ai_used") val aiUsed: Boolean = false
)

// ---- Users (Normal + Website, merged by phone on the server) ----
@Serializable
data class ShopUserDto(
    val phone: String = "",
    val name: String = "",
    val email: String = "",
    @Serializable(with = FlexibleLongSerializer::class)
    @SerialName("party_id") val partyId: Long? = null,
    @Serializable(with = FlexibleLongSerializer::class)
    @SerialName("customer_id") val customerId: Long? = null,
    val orders: Int = 0,
    val baki: Double = 0.0,
    val coins: Double = 0.0,
    val normal: Boolean = false,
    val website: Boolean = false,
    val khata: Boolean = false,
    val type: String = "normal",
    val badge: String = "Normal"
)

@Serializable
data class UsersStatsDto(val total: Int = 0, val website: Int = 0, val normal: Int = 0)

@Serializable
data class UsersResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val users: List<ShopUserDto> = emptyList(),
    val stats: UsersStatsDto = UsersStatsDto()
)

@Serializable
data class WebsiteUserRequest(val name: String, val phone: String, val email: String)

@Serializable
data class WebsiteUserResponse(
    val ok: Boolean = false,
    val error: String? = null,
    @Serializable(with = FlexibleLongSerializer::class)
    @SerialName("customer_id") val customerId: Long? = null,
    @Serializable(with = FlexibleLongSerializer::class)
    @SerialName("party_id") val partyId: Long? = null
)

// ---- Quotations ----
@Serializable
data class QuotationDto(
    @Serializable(with = FlexibleLongSerializer::class) val id: Long = 0,
    val no: Int = 0,
    @Serializable(with = FlexibleLongSerializer::class)
    @SerialName("party_id") val partyId: Long? = null,
    @SerialName("customer_name") val customerName: String? = null,
    val phone: String? = null,
    val subtotal: Double = 0.0,
    val discount: Double = 0.0,
    val total: Double = 0.0,
    val status: String = "open",
    @Serializable(with = FlexibleLongSerializer::class)
    @SerialName("valid_till") val validTill: Long? = null,
    val note: String? = null,
    @Serializable(with = FlexibleLongSerializer::class)
    @SerialName("converted_bill_id") val convertedBillId: Long? = null,
    @Serializable(with = FlexibleLongSerializer::class)
    @SerialName("created_at") val createdAt: Long = 0,
    @SerialName("items_n") val itemsN: Int = 0
)

@Serializable
data class QuotationItemDto(
    @Serializable(with = FlexibleLongSerializer::class) val id: Long = 0,
    @Serializable(with = FlexibleLongSerializer::class)
    @SerialName("product_id") val productId: Long? = null,
    @Serializable(with = FlexibleLongSerializer::class)
    @SerialName("variant_id") val variantId: Long? = null,
    val name: String = "",
    val qty: Double = 1.0,
    val price: Double = 0.0
)

@Serializable
data class QuotationsResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val quotations: List<QuotationDto> = emptyList()
)

@Serializable
data class QuotationDetailResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val quotation: QuotationDto? = null,
    val items: List<QuotationItemDto> = emptyList()
)

@Serializable
data class QuotationLineRequest(
    @SerialName("product_id") val productId: Long,
    @SerialName("variant_id") val variantId: Long? = null,
    val name: String,
    val qty: Double,
    val price: Double
)

@Serializable
data class QuotationCreateRequest(
    val items: List<QuotationLineRequest>,
    val discount: Double = 0.0,
    @SerialName("party_id") val partyId: Long? = null,
    @SerialName("customer_name") val customerName: String? = null,
    val phone: String? = null,
    val note: String? = null,
    @SerialName("valid_till") val validTill: Long? = null
)

@Serializable
data class QuotationCreateResponse(
    val ok: Boolean = false,
    val error: String? = null,
    @Serializable(with = FlexibleLongSerializer::class) val id: Long = 0,
    val no: Int = 0,
    val total: Double = 0.0
)

@Serializable
data class QuotationConvertRequest(
    @SerialName("pay_mode") val payMode: String = "cash",
    @SerialName("cash_amount") val cashAmount: Double? = null,
    @SerialName("upi_amount") val upiAmount: Double? = null,
    @SerialName("due_amount") val dueAmount: Double? = null
)

@Serializable
data class QuotationConvertResponse(
    val ok: Boolean = false,
    val error: String? = null,
    @Serializable(with = FlexibleLongSerializer::class)
    @SerialName("bill_id") val billId: Long = 0,
    @SerialName("bill_no") val billNo: Int = 0,
    val already: Boolean = false
)
