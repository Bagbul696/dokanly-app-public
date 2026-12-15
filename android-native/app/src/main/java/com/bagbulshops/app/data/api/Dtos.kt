package com.bagbulshops.app.data.api

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

@Serializable
data class OkResponse(val ok: Boolean = false, val error: String? = null)

@Serializable
data class LoginRequest(val mobile: String, val password: String)

@Serializable
data class SignupRequest(
    @SerialName("shop_name") val shopName: String,
    @SerialName("owner_name") val ownerName: String,
    val mobile: String,
    val slug: String,
    val email: String? = null,
    val password: String,
    val confirm: String
)

@Serializable
data class EmailLoginRequest(val email: String, val password: String)

@Serializable
data class GoogleLoginRequest(@SerialName("id_token") val idToken: String)

@Serializable
data class AuthConfigResponse(
    val ok: Boolean = false,
    @SerialName("google_client_id") val googleClientId: String = ""
)

@Serializable
data class AccountEmailRequest(val email: String, @SerialName("current_password") val currentPassword: String)

@Serializable
data class AccountLinkResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val email: String? = null,
    @SerialName("google_linked") val googleLinked: Boolean = false
)

@Serializable
data class UserDto(
    val id: Long = 0,
    val name: String? = null,
    val mobile: String? = null,
    val email: String? = null,
    @SerialName("google_linked") val googleLinked: Boolean = false,
    @SerialName("is_platform") val isPlatform: Boolean = false
)

@Serializable
data class ShopDto(
    val id: Long = 0,
    val slug: String = "",
    val name: String = "",
    val blocked: Boolean = false
)

@Serializable
data class BusinessDto(
    val id: Long = 0,
    val slug: String = "",
    val name: String = "",
    val active: Boolean = false
)

@Serializable
data class CatDto(
    val slug: String = "",
    val name: String = "",
    val icon: String? = null,
    val photo: Long? = null,
    @SerialName("offer_pct") val offerPct: Double = 0.0,
    val active: Int = 1,
    val sort: Int = 0
)

@Serializable
data class MeResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val version: String = "",
    val user: UserDto = UserDto(),
    val shop: ShopDto = ShopDto(),
    val settings: JsonObject = JsonObject(emptyMap()),
    val cats: List<CatDto> = emptyList(),
    @SerialName("store_url") val storeUrl: String = "",
    val businesses: List<BusinessDto> = emptyList(),
    @SerialName("unread_notifications") val unreadNotifications: Int = 0,
    @SerialName("pending_utr") val pendingUtr: Int = 0
) {
    fun setting(key: String): String {
        val el: JsonElement? = settings[key]
        return when {
            el == null -> ""
            el is kotlinx.serialization.json.JsonPrimitive -> el.content
            else -> ""
        }
    }
}

@Serializable
data class ReportPart(
    val orders: Int = 0,
    val bills: Int = 0,
    val sales: Double = 0.0,
    val cash: Double = 0.0,
    val upi: Double = 0.0,
    val due: Double = 0.0,
    val profit: Double = 0.0
)

@Serializable
data class TopItemDto(val name: String = "", val qty: Double = 0.0, val amount: Double = 0.0)

@Serializable
data class ReportDto(
    val online: ReportPart = ReportPart(),
    val counter: ReportPart = ReportPart(),
    val sales: Double = 0.0,
    val profit: Double = 0.0,
    val expenses: Double = 0.0,
    @SerialName("net_profit") val netProfit: Double = 0.0,
    val top: List<TopItemDto> = emptyList()
)

@Serializable
data class DuesDto(val collect: Double = 0.0, val pay: Double = 0.0)

@Serializable
data class StockSummaryDto(
    val items: Int = 0,
    @SerialName("low_total") val lowTotal: Int = 0,
    @SerialName("out_of_stock_total") val outOfStockTotal: Int = 0
)

@Serializable
data class StockValueDto(
    val items: Int = 0,
    val pieces: Double = 0.0,
    @SerialName("buy_value") val buyValue: Double = 0.0,
    @SerialName("sell_value") val sellValue: Double = 0.0
)

@Serializable
data class CashBankDto(
    val cash: Double = 0.0,
    val upi: Double = 0.0,
    val total: Double = 0.0,
    val derived: Boolean = false,
    val note: String? = null
)

@Serializable
data class RecentBillDto(
    val id: Long = 0,
    val no: Long = 0,
    @SerialName("customer_name") val customerName: String? = null,
    val total: Double = 0.0,
    @SerialName("pay_mode") val payMode: String = "cash",
    val status: String = "ok",
    @SerialName("created_at") val createdAt: Long = 0
)

@Serializable
data class DashboardResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val today: ReportDto = ReportDto(),
    val month: ReportDto = ReportDto(),
    val dues: DuesDto = DuesDto(),
    @SerialName("low_total") val lowTotal: Int = 0,
    @SerialName("out_of_stock_total") val outOfStockTotal: Int = 0,
    @SerialName("stock_summary") val stockSummary: StockSummaryDto = StockSummaryDto(),
    @SerialName("stock_value") val stockValue: StockValueDto = StockValueDto(),
    @SerialName("collect_count") val collectCount: Int = 0,
    @SerialName("pay_count") val payCount: Int = 0,
    @SerialName("cash_bank") val cashBank: CashBankDto = CashBankDto(),
    @SerialName("coins_outstanding") val coinsOutstanding: Long = 0,
    @SerialName("coupons_active") val couponsActive: Int = 0,
    val items: Int = 0,
    val pending: Int = 0,
    @SerialName("pending_new") val pendingNew: Int = 0,
    @SerialName("today_orders") val todayOrders: Int = 0,
    @SerialName("today_orders_amount") val todayOrdersAmount: Double = 0.0,
    val recent: List<RecentBillDto> = emptyList(),
    @SerialName("pending_utr") val pendingUtr: Int = 0,
    @SerialName("unread_notifications") val unreadNotifications: Int = 0
)

@Serializable
data class VariantDto(
    val id: Long = 0,
    val name: String = "",
    val price: Double = 0.0,
    val mrp: Double? = null,
    @SerialName("buy_price") val buyPrice: Double? = null,
    val stock: Int = 0,
    val barcode: String? = null,
    val active: Int = 1
)

@Serializable
data class ItemDto(
    val id: Long = 0,
    val name: String = "",
    val category: String = "",
    val photos: List<Long> = emptyList(),
    @SerialName("buy_price") val buyPrice: Double = 0.0,
    @SerialName("sell_price") val sellPrice: Double = 0.0,
    val mrp: Double? = null,
    val stock: Int = 0,
    @SerialName("effective_stock") val effectiveStock: Int = 0,
    @SerialName("low_stock") val lowStock: Int = 3,
    val barcode: String? = null,
    val sku: String? = null,
    val active: Int = 1,
    val description: String? = null,
    val company: String? = null,
    val unit: String? = null,
    @SerialName("preorder_on") val preorderOn: Int = 0,
    val vcount: Int = 0,
    val hsn: String? = null,
    val variants: List<VariantDto> = emptyList()
) {
    val effStock: Int get() = if (vcount > 0 || variants.isNotEmpty()) effectiveStock else stock
    val isPreorder: Boolean get() = preorderOn == 1
}

@Serializable
data class ItemsResponse(val ok: Boolean = false, val error: String? = null, val items: List<ItemDto> = emptyList())

@Serializable
data class StockMoveDto(
    val delta: Int = 0,
    val kind: String = "",
    val ref: String? = null,
    @SerialName("buy_price") val buyPrice: Double? = null,
    val note: String? = null,
    @SerialName("stock_after") val stockAfter: Int? = null,
    val at: Long = 0,
    @SerialName("variant_id") val variantId: Long? = null
)

@Serializable
data class PricePointDto(@SerialName("sell_price") val sellPrice: Double = 0.0, val mrp: Double? = null, val at: Long = 0)

@Serializable
data class ItemDetailResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val item: ItemDto? = null,
    val moves: List<StockMoveDto> = emptyList(),
    @SerialName("price_history") val priceHistory: List<PricePointDto> = emptyList()
)

@Serializable
data class ItemByCodeResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val item: ItemDto? = null
)

@Serializable
data class CreateItemResponse(val ok: Boolean = false, val error: String? = null, val id: Long = 0, val barcode: String? = null)

@Serializable
data class StockInRequest(
    @SerialName("product_id") val productId: Long,
    val qty: Int,
    @SerialName("variant_id") val variantId: Long? = null,
    @SerialName("buy_price") val buyPrice: Double? = null,
    @SerialName("supplier_name") val supplierName: String? = null,
    @SerialName("supplier_phone") val supplierPhone: String? = null,
    val unpaid: Double? = null,
    val note: String? = null
)

@Serializable
data class StockInResponse(val ok: Boolean = false, val error: String? = null, val stock: Int = 0)

@Serializable
data class PartyDto(
    val id: Long = 0,
    val type: String = "customer",
    val name: String? = null,
    val phone: String? = null,
    val coins: Double = 0.0,
    val blocked: Int = 0,
    @SerialName("group_name") val groupName: String? = null,
    @SerialName("baki_limit") val bakiLimit: Double = 0.0,
    @SerialName("total_spent") val totalSpent: Double = 0.0,
    val gstin: String? = null,
    val balance: Double = 0.0,
    @SerialName("last_at") val lastAt: Long? = null
)

@Serializable
data class PartiesResponse(val ok: Boolean = false, val error: String? = null, val parties: List<PartyDto> = emptyList())

@Serializable
data class LedgerDto(
    // Nullable with defaults: older servers omit id/running and must not crash the app.
    val id: Long? = null,
    val amount: Double = 0.0,
    val kind: String = "",
    val ref: String? = null,
    val note: String? = null,
    val at: Long = 0,
    val running: Double? = null
)

/** Khata manual entry. kind: "gave" (WILL GIVE) or "got" (WILL GET). at = epoch ms. */
@Serializable
data class PartyEntryRequest(
    val kind: String,
    val amount: Double,
    val note: String? = null,
    val at: Long? = null
)

@Serializable
data class PartyEntryResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val id: Long = 0,
    val balance: Double = 0.0
)

@Serializable
data class PartyDetailResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val party: PartyDto? = null,
    val ledger: List<LedgerDto> = emptyList(),
    val balance: Double = 0.0,
    val coins: Long = 0
)

@Serializable
data class CreatePartyRequest(
    val type: String,
    val name: String,
    val phone: String? = null,
    val opening: Double? = null
)

@Serializable
data class CreatePartyResponse(val ok: Boolean = false, val error: String? = null, val id: Long = 0)

@Serializable
data class PartyPayRequest(val amount: Double, val note: String? = null)

@Serializable
data class PartyPayResponse(val ok: Boolean = false, val error: String? = null, val balance: Double = 0.0, @SerialName("coins_earned") val coinsEarned: Long = 0)

@Serializable
data class DueCustomerDto(
    val id: Long = 0,
    val name: String = "",
    val phone: String = "",
    val balance: Double = 0.0,
    @SerialName("last_at") val lastAt: Long? = null,
    @SerialName("remind_text") val remindText: String = ""
)

@Serializable
data class DuesResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val count: Int = 0,
    val total: Double = 0.0,
    val customers: List<DueCustomerDto> = emptyList()
)

@Serializable
data class BillLineRequest(
    @SerialName("product_id") val productId: Long,
    @SerialName("variant_id") val variantId: Long? = null,
    val qty: Int,
    val price: Double? = null
)

@Serializable
data class CalcLineRequest(
    val expr: String? = null,
    val amount: Double? = null,
    val label: String? = null
)

@Serializable
data class SplitRequest(val cash: Double = 0.0, val upi: Double = 0.0, val due: Double = 0.0)

@Serializable
data class CreateBillRequest(
    val items: List<BillLineRequest>? = null,
    @SerialName("calc_lines") val calcLines: List<CalcLineRequest>? = null,
    val discount: Double = 0.0,
    @SerialName("pay_mode") val payMode: String = "cash",
    val paid: Double? = null,
    val split: SplitRequest? = null,
    @SerialName("customer_name") val customerName: String? = null,
    val phone: String? = null,
    val note: String? = null,
    @SerialName("client_ref") val clientRef: String,
    val channel: String? = null,
    @SerialName("emi_months") val emiMonths: Int? = null
)

@Serializable
data class BillCreateResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val id: Long = 0,
    val no: Long = 0,
    val token: String = "",
    val subtotal: Double = 0.0,
    val discount: Double = 0.0,
    val total: Double = 0.0,
    val paid: Double = 0.0,
    val due: Double = 0.0,
    val calc: Boolean? = null,
    val existing: Boolean = false,
    @SerialName("coins_used") val coinsUsed: Long = 0,
    @SerialName("coins_earned") val coinsEarned: Long = 0,
    val tax: TaxDto? = null,
    @SerialName("invoice_no") val invoiceNo: String? = null,
    val emi: EmiInfoDto? = null,
    val url: String = "",
    @SerialName("upi_link") val upiLink: String = "",
    @SerialName("upi_amount") val upiAmount: Double = 0.0
)

@Serializable
data class BillListDto(
    val id: Long = 0,
    val no: Long = 0,
    val token: String = "",
    @SerialName("customer_name") val customerName: String? = null,
    val phone: String? = null,
    val total: Double = 0.0,
    @SerialName("pay_mode") val payMode: String = "cash",
    val paid: Double = 0.0,
    val due: Double = 0.0,
    val status: String = "ok",
    @SerialName("created_at") val createdAt: Long = 0,
    @SerialName("invoice_no") val invoiceNo: String? = null,
    val channel: String? = null
)

@Serializable
data class BillsResponse(val ok: Boolean = false, val error: String? = null, val bills: List<BillListDto> = emptyList())

@Serializable
data class BillRowDto(
    val id: Long = 0,
    val no: Long = 0,
    val token: String = "",
    @SerialName("party_id") val partyId: Long? = null,
    @SerialName("customer_name") val customerName: String? = null,
    val phone: String? = null,
    val subtotal: Double = 0.0,
    val discount: Double = 0.0,
    val total: Double = 0.0,
    @SerialName("pay_mode") val payMode: String = "cash",
    val paid: Double = 0.0,
    val due: Double = 0.0,
    val status: String = "ok",
    @SerialName("created_at") val createdAt: Long = 0,
    val note: String? = null,
    @SerialName("invoice_no") val invoiceNo: String? = null,
    val channel: String? = null,
    @SerialName("split_json") val splitJson: String? = null,
    @SerialName("tax_json") val taxJson: String? = null,
    @SerialName("emi_json") val emiJson: String? = null,
    val gstin: String? = null,
    @SerialName("return_status") val returnStatus: String? = null
)

@Serializable
data class BillItemDto(
    val id: Long = 0,
    @SerialName("product_id") val productId: Long? = null,
    @SerialName("variant_id") val variantId: Long? = null,
    @SerialName("variant_name") val variantName: String? = null,
    val name: String = "",
    val qty: Int = 1,
    val price: Double = 0.0
)

@Serializable
data class BillDetailResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val bill: BillRowDto? = null,
    val items: List<BillItemDto> = emptyList(),
    val url: String = "",
    @SerialName("upi_link") val upiLink: String = "",
    @SerialName("upi_amount") val upiAmount: Double = 0.0
)

@Serializable
data class OrderItemDto(
    val id: Long = 0,
    @SerialName("product_id") val productId: Long? = null,
    val name: String = "",
    val qty: Int = 1,
    val price: Double = 0.0,
    @SerialName("variant_id") val variantId: Long? = null,
    @SerialName("variant_name") val variantName: String? = null,
    val mrp: Double? = null
)

@Serializable
data class OrderDto(
    val id: Long = 0,
    val no: String = "",
    val token: String = "",
    val name: String? = null,
    val phone: String? = null,
    val address: String? = null,
    val city: String? = null,
    val pin: String? = null,
    val state: String? = null,
    @SerialName("items_total") val itemsTotal: Double = 0.0,
    @SerialName("ship_fee") val shipFee: Double = 0.0,
    @SerialName("cod_fee") val codFee: Double = 0.0,
    val discount: Double = 0.0,
    val total: Double = 0.0,
    @SerialName("pay_method") val payMethod: String = "cod",
    @SerialName("pay_status") val payStatus: String = "",
    val status: String = "placed",
    val courier: String? = null,
    @SerialName("tracking_no") val trackingNo: String? = null,
    val note: String? = null,
    @SerialName("created_at") val createdAt: Long = 0,
    val vip: Boolean = false,
    val items: List<OrderItemDto> = emptyList(),
    // Delivery slot chosen by the customer (v2.3.0 slots). slot is the legacy label.
    val slot: String? = null,
    @SerialName("slot_date") val slotDate: String? = null,
    @SerialName("slot_label") val slotLabel: String? = null,
    @SerialName("delivery_date") val deliveryDate: String? = null
) {
    /** "2026-12-12 · Morning" style text, or null when no slot was chosen. */
    val slotText: String?
        get() {
            val label = slotLabel?.ifBlank { null } ?: slot?.ifBlank { null } ?: return null
            val date = slotDate?.ifBlank { null }
            return if (date != null) "$date · $label" else label
        }
}

@Serializable
data class OrdersResponse(val ok: Boolean = false, val error: String? = null, val orders: List<OrderDto> = emptyList())

@Serializable
data class OrderActionRequest(
    val action: String,
    val courier: String? = null,
    @SerialName("tracking_no") val trackingNo: String? = null,
    val reason: String? = null,
    val note: String? = null,
    val otp: String? = null
)

@Serializable
data class SwitchBusinessRequest(@SerialName("shop_id") val shopId: Long)

@Serializable
data class SwitchBusinessResponse(val ok: Boolean = false, val error: String? = null, val shop: ShopDto? = null)

@Serializable
data class LowStockItemDto(
    val id: Long = 0,
    val name: String = "",
    val stock: Int = 0,
    @SerialName("effective_stock") val effectiveStock: Int = 0,
    @SerialName("low_stock") val lowStock: Int = 3,
    val barcode: String? = null,
    @SerialName("reorder_qty") val reorderQty: Int = 0
)

@Serializable
data class LowStockResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val count: Int = 0,
    @SerialName("low_total") val lowTotal: Int = 0,
    @SerialName("out_of_stock_total") val outOfStockTotal: Int = 0,
    val items: List<LowStockItemDto> = emptyList(),
    val text: String = ""
)

// ---------------- Phase 2: Money, Reports, GST, Returns, EMI ----------------

@Serializable
data class TaxDto(
    val taxable: Double = 0.0,
    val tax: Double = 0.0,
    val cgst: Double = 0.0,
    val sgst: Double = 0.0,
    val total: Double = 0.0,
    val rate: Double = 0.0
)

@Serializable
data class EmiInfoDto(val id: Long = 0, val monthly: Double = 0.0, val months: Int = 0)

@Serializable
data class MoneyRecentDto(
    val amount: Double = 0.0,
    val kind: String = "",
    val note: String? = null,
    val at: Long = 0,
    val pname: String? = null,
    val ptype: String? = null
)

@Serializable
data class MoneyExpenseDto(
    val amount: Double = 0.0,
    val category: String = "",
    val note: String? = null,
    val at: Long = 0
)

@Serializable
data class MoneyResponse(
    val ok: Boolean = false,
    val error: String? = null,
    @SerialName("payment_in") val paymentIn: Double = 0.0,
    @SerialName("payment_out") val paymentOut: Double = 0.0,
    val expense: Double = 0.0,
    val net: Double = 0.0,
    val collected: Double = 0.0,
    @SerialName("bill_count") val billCount: Int = 0,
    @SerialName("online_paid") val onlinePaid: Double = 0.0,
    @SerialName("online_count") val onlineCount: Int = 0,
    val dues: DuesDto = DuesDto(),
    val recent: List<MoneyRecentDto> = emptyList(),
    val expenses: List<MoneyExpenseDto> = emptyList(),
    @SerialName("cash_bank") val cashBank: CashBankDto = CashBankDto()
)

@Serializable
data class ExpenseDto(
    val id: Long = 0,
    @SerialName("shop_id") val shopId: Long = 0,
    val category: String = "",
    val amount: Double = 0.0,
    val note: String? = null,
    @SerialName("photo_id") val photoId: Long? = null,
    val at: Long = 0,
    @SerialName("created_at") val createdAt: Long = 0
)

@Serializable
data class ExpensesResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val expenses: List<ExpenseDto> = emptyList(),
    val total: Double = 0.0,
    @SerialName("by_category") val byCategory: Map<String, Double> = emptyMap(),
    val categories: List<String> = emptyList()
)

@Serializable
data class ExpenseRequest(
    val amount: Double,
    val category: String,
    val note: String? = null,
    val day: String
)

@Serializable
data class ExpenseCreateResponse(val ok: Boolean = false, val error: String? = null, val id: Long = 0)

@Serializable
data class DayCloseResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val day: String = "",
    @SerialName("opening_cash") val openingCash: Double = 0.0,
    val sales: Double = 0.0,
    val cash: Double = 0.0,
    val upi: Double = 0.0,
    @SerialName("due_given") val dueGiven: Double = 0.0,
    @SerialName("dues_received") val duesReceived: Double = 0.0,
    @SerialName("supplier_paid") val supplierPaid: Double = 0.0,
    val expenses: Double = 0.0,
    @SerialName("net_profit") val netProfit: Double = 0.0,
    val bills: Int = 0,
    val orders: Int = 0,
    @SerialName("expected_cash") val expectedCash: Double = 0.0,
    @SerialName("counted_cash") val countedCash: Double? = null,
    val diff: Double? = null
)

@Serializable
data class DayCloseRequest(
    val day: String,
    @SerialName("counted_cash") val countedCash: Double,
    val note: String? = null
)

@Serializable
data class CashCountRequest(val notes: Map<String, Int>, val day: String)

@Serializable
data class CashCountResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val id: Long = 0,
    val total: Double = 0.0,
    val expected: Double = 0.0,
    val diff: Double = 0.0
)

@Serializable
data class PurchaseRowDto(
    val delta: Int = 0,
    @SerialName("buy_price") val buyPrice: Double? = null,
    val note: String? = null,
    val at: Long = 0,
    val name: String = "",
    val supplier: String? = null
)

@Serializable
data class PurchasesResponse(val ok: Boolean = false, val error: String? = null, val rows: List<PurchaseRowDto> = emptyList())

@Serializable
data class SupplierOrderItemDto(val name: String = "", val qty: Int = 1)

@Serializable
data class SupplierOrderDto(
    val id: Long = 0,
    @SerialName("shop_id") val shopId: Long = 0,
    @SerialName("supplier_id") val supplierId: Long? = null,
    @SerialName("items_json") val itemsJson: String = "[]",
    val text: String = "",
    val status: String = "draft",
    @SerialName("sent_at") val sentAt: Long? = null,
    @SerialName("created_at") val createdAt: Long = 0,
    @SerialName("supplier_name") val supplierName: String? = null,
    @SerialName("supplier_phone") val supplierPhone: String? = null
)

@Serializable
data class SupplierOrdersResponse(val ok: Boolean = false, val error: String? = null, val orders: List<SupplierOrderDto> = emptyList())

@Serializable
data class SupplierOrderRequest(
    @SerialName("supplier_name") val supplierName: String,
    @SerialName("supplier_phone") val supplierPhone: String? = null,
    val items: List<SupplierOrderItemDto>,
    val note: String? = null
)

@Serializable
data class SupplierOrderCreateResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val id: Long = 0,
    val text: String = "",
    @SerialName("wa_link") val waLink: String = "",
    @SerialName("needs_ok") val needsOk: Boolean = true
)

@Serializable
data class SupplierSentRequest(val confirmed: Boolean)

@Serializable
data class RestockDraftRequest(
    @SerialName("supplier_name") val supplierName: String,
    @SerialName("supplier_phone") val supplierPhone: String? = null
)

@Serializable
data class ReportsResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val report: ReportDto = ReportDto(),
    val stock: StockValueDto = StockValueDto(),
    val dues: DuesDto = DuesDto(),
    val low: List<LowStockItemDto> = emptyList(),
    @SerialName("low_total") val lowTotal: Int = 0,
    @SerialName("out_of_stock_total") val outOfStockTotal: Int = 0,
    val text: String = ""
)

@Serializable
data class ChartDayDto(val day: String = "", val sales: Double = 0.0, val profit: Double = 0.0, val bills: Int = 0, val orders: Int = 0)

@Serializable
data class ChartsResponse(val ok: Boolean = false, val error: String? = null, val daily: List<ChartDayDto> = emptyList())

@Serializable
data class ProductProfitDto(
    val name: String = "",
    val qty: Double = 0.0,
    val sales: Double = 0.0,
    val cost: Double = 0.0,
    // Server (v2.3.0) sends profit/margin_pct as null when the buy price
    // (cost) is not set for every sold unit — never show a fake profit then.
    val profit: Double? = null,
    @SerialName("margin_pct") val marginPct: Double? = null,
    @SerialName("cost_set") val costSet: Boolean = true,
    @SerialName("costed_qty") val costedQty: Double = 0.0
)

@Serializable
data class ProductProfitResponse(val ok: Boolean = false, val error: String? = null, val items: List<ProductProfitDto> = emptyList())

@Serializable
data class PeakHourDto(val hour: Int = 0, val bills: Int = 0)

@Serializable
data class PeakResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val hours: List<PeakHourDto> = emptyList(),
    @SerialName("peak_hour") val peakHour: Int = 0,
    @SerialName("peak_bills") val peakBills: Int = 0
)

@Serializable
data class DeadStockItemDto(
    val id: Long = 0,
    val name: String = "",
    val category: String = "",
    val stock: Int = 0,
    @SerialName("buy_price") val buyPrice: Double = 0.0,
    @SerialName("sell_price") val sellPrice: Double = 0.0,
    val stuck: Double = 0.0,
    @SerialName("last_sold_at") val lastSoldAt: Long? = null,
    @SerialName("days_idle") val daysIdle: Int = 0
)

@Serializable
data class DeadStockResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val days: Int = 0,
    val count: Int = 0,
    @SerialName("total_stuck") val totalStuck: Double = 0.0,
    val items: List<DeadStockItemDto> = emptyList()
)

@Serializable
data class BucketsDto(
    val total: Double = 0.0,
    @SerialName("0-30") val b0_30: Double = 0.0,
    @SerialName("31-60") val b31_60: Double = 0.0,
    @SerialName("61-90") val b61_90: Double = 0.0,
    @SerialName("90+") val b90plus: Double = 0.0
)

@Serializable
data class AgeingPartyDto(
    @SerialName("party_id") val partyId: Long = 0,
    val name: String? = null,
    val type: String = "customer",
    val phone: String? = null,
    val balance: Double = 0.0,
    val buckets: BucketsDto = BucketsDto(),
    @SerialName("oldest_days") val oldestDays: Int = 0
)

@Serializable
data class AgeingDataDto(
    val receivables: BucketsDto = BucketsDto(),
    val payables: BucketsDto = BucketsDto(),
    val parties: List<AgeingPartyDto> = emptyList()
)

@Serializable
data class AgeingResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val receivables: BucketsDto = BucketsDto(),
    val payables: BucketsDto = BucketsDto(),
    val parties: List<AgeingPartyDto> = emptyList()
) {
    fun toData() = AgeingDataDto(receivables, payables, parties)
}

@Serializable
data class GstrBucketDto(val n: Int = 0, val taxable: Double = 0.0, val tax: Double = 0.0)

@Serializable
data class Gstr1Dto(
    val invoices: Int = 0,
    val taxable: Double = 0.0,
    val tax: Double = 0.0,
    val cgst: Double = 0.0,
    val sgst: Double = 0.0,
    val b2b: GstrBucketDto = GstrBucketDto(),
    val b2c: GstrBucketDto = GstrBucketDto()
)

@Serializable
data class Gstr3bDto(
    @SerialName("output_tax") val outputTax: Double = 0.0,
    val taxable: Double = 0.0,
    @SerialName("itc_estimate") val itcEstimate: Double = 0.0,
    @SerialName("net_payable") val netPayable: Double = 0.0,
    val purchases: Double = 0.0
)

@Serializable
data class HsnRowDto(
    val hsn: String = "",
    val qty: Double = 0.0,
    val taxable: Double = 0.0,
    val tax: Double = 0.0,
    val cgst: Double = 0.0,
    val sgst: Double = 0.0,
    val rate: Double = 0.0
)

@Serializable
data class PortalDocDto(val status: String = "", val payload: JsonElement? = null)

@Serializable
data class GstDataDto(
    @SerialName("gst_on") val gstOn: Boolean = false,
    val gstin: String = "",
    val rate: Double = 0.0,
    val inclusive: Boolean = false,
    val gstr1: Gstr1Dto = Gstr1Dto(),
    val gstr3b: Gstr3bDto = Gstr3bDto(),
    val hsn: List<HsnRowDto> = emptyList(),
    val einvoice: PortalDocDto = PortalDocDto(),
    val eway: PortalDocDto = PortalDocDto()
)

@Serializable
data class GstResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val range: String = "",
    @SerialName("gst_on") val gstOn: Boolean = false,
    val gstin: String = "",
    val rate: Double = 0.0,
    val inclusive: Boolean = false,
    val gstr1: Gstr1Dto = Gstr1Dto(),
    val gstr3b: Gstr3bDto = Gstr3bDto(),
    val hsn: List<HsnRowDto> = emptyList(),
    val einvoice: PortalDocDto = PortalDocDto(),
    val eway: PortalDocDto = PortalDocDto()
) {
    fun toData() = GstDataDto(gstOn, gstin, rate, inclusive, gstr1, gstr3b, hsn, einvoice, eway)
}

@Serializable
data class PlDto(
    val sales: Double = 0.0,
    @SerialName("online_sales") val onlineSales: Double = 0.0,
    val cogs: Double = 0.0,
    @SerialName("gross_profit") val grossProfit: Double = 0.0,
    val expenses: Double = 0.0,
    @SerialName("net_profit") val netProfit: Double = 0.0
)

@Serializable
data class TbRowDto(val account: String = "", val debit: Double = 0.0, val credit: Double = 0.0, val balance: Double = 0.0)

@Serializable
data class TbDto(
    val rows: List<TbRowDto> = emptyList(),
    @SerialName("total_debit") val totalDebit: Double = 0.0,
    @SerialName("total_credit") val totalCredit: Double = 0.0
)

@Serializable
data class BsAssetsDto(
    @SerialName("cash_bank") val cashBank: Double = 0.0,
    val receivables: Double = 0.0,
    val stock: Double = 0.0
)

@Serializable
data class BsLiabilitiesDto(
    val payables: Double = 0.0,
    @SerialName("gst_payable") val gstPayable: Double = 0.0,
    val bcoin: Double = 0.0,
    val wallet: Double = 0.0,
    @SerialName("gift_cards") val giftCards: Double = 0.0
)

@Serializable
data class BsDto(
    val assets: BsAssetsDto = BsAssetsDto(),
    val liabilities: BsLiabilitiesDto = BsLiabilitiesDto(),
    @SerialName("total_assets") val totalAssets: Double = 0.0,
    @SerialName("total_liabilities") val totalLiabilities: Double = 0.0,
    val equity: Double = 0.0
)

@Serializable
data class CashflowDto(
    @SerialName("money_in") val moneyIn: Double = 0.0,
    @SerialName("money_out") val moneyOut: Double = 0.0,
    @SerialName("cash_in") val cashIn: Double = 0.0,
    @SerialName("upi_in") val upiIn: Double = 0.0,
    @SerialName("online_in") val onlineIn: Double = 0.0,
    val net: Double = 0.0
)

@Serializable
data class DaybookEntryDto(
    val at: Long = 0,
    val debit: String = "",
    val credit: String = "",
    val amount: Double = 0.0,
    val note: String? = null,
    val kind: String = ""
)

@Serializable
data class DaybookDayDto(
    val date: String = "",
    @SerialName("cash_in") val cashIn: Double = 0.0,
    @SerialName("upi_in") val upiIn: Double = 0.0,
    @SerialName("online_in") val onlineIn: Double = 0.0,
    @SerialName("due_in") val dueIn: Double = 0.0,
    val out: Double = 0.0,
    val entries: List<DaybookEntryDto> = emptyList()
)

@Serializable
data class AccountingResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val range: String = "",
    val pl: PlDto = PlDto(),
    val tb: TbDto = TbDto(),
    val bs: BsDto = BsDto(),
    val cashflow: CashflowDto = CashflowDto(),
    val daybook: List<DaybookDayDto> = emptyList(),
    val accounts: List<String> = emptyList(),
    val ageing: AgeingDataDto? = null,
    val gst: GstDataDto? = null,
    @SerialName("cash_bank") val cashBank: CashBankDto = CashBankDto(),
    val note: String = ""
)

@Serializable
data class LedgerRowDto(
    val at: Long = 0,
    val note: String? = null,
    val kind: String = "",
    val debit: Double = 0.0,
    val credit: Double = 0.0,
    val balance: Double = 0.0
)

@Serializable
data class LedgerResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val account: String = "",
    val rows: List<LedgerRowDto> = emptyList(),
    val balance: Double = 0.0
)

@Serializable
data class ReturnDto(
    val id: Long = 0,
    @SerialName("shop_id") val shopId: Long = 0,
    @SerialName("bill_id") val billId: Long? = null,
    @SerialName("order_id") val orderId: Long? = null,
    @SerialName("party_id") val partyId: Long? = null,
    @SerialName("customer_name") val customerName: String? = null,
    val phone: String? = null,
    @SerialName("items_json") val itemsJson: String = "[]",
    val amount: Double = 0.0,
    @SerialName("refund_mode") val refundMode: String = "cash",
    val reason: String? = null,
    val status: String = "",
    @SerialName("created_at") val createdAt: Long = 0
)

@Serializable
data class ReturnsResponse(val ok: Boolean = false, val error: String? = null, val returns: List<ReturnDto> = emptyList())

@Serializable
data class ReturnItemRequest(@SerialName("item_id") val itemId: Long, val qty: Int)

@Serializable
data class ReturnRequest(
    @SerialName("bill_id") val billId: Long,
    val items: List<ReturnItemRequest>,
    @SerialName("refund_mode") val refundMode: String,
    val reason: String? = null,
    val force: Boolean? = null
)

@Serializable
data class ReturnCreateResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val id: Long = 0,
    val amount: Double = 0.0,
    @SerialName("refund_mode") val refundMode: String = ""
)

@Serializable
data class ReturnLineDto(
    @SerialName("product_id") val productId: Long? = null,
    @SerialName("variant_id") val variantId: Long? = null,
    @SerialName("variant_name") val variantName: String? = null,
    val name: String = "",
    val qty: Int = 0,
    val price: Double = 0.0
)

@Serializable
data class EmiPlanDto(
    val id: Long = 0,
    @SerialName("shop_id") val shopId: Long = 0,
    @SerialName("party_id") val partyId: Long? = null,
    @SerialName("bill_id") val billId: Long? = null,
    val total: Double = 0.0,
    val months: Int = 0,
    val paid: Double = 0.0,
    @SerialName("next_due_at") val nextDueAt: Long = 0,
    val status: String = "active",
    @SerialName("created_at") val createdAt: Long = 0,
    @SerialName("party_name") val partyName: String? = null,
    @SerialName("party_phone") val partyPhone: String? = null
) {
    val remaining: Double get() = com.bagbulshops.app.domain.MoneyFmt.r2(total - paid)
}

@Serializable
data class EmiResponse(val ok: Boolean = false, val error: String? = null, val plans: List<EmiPlanDto> = emptyList())

@Serializable
data class EmiCreateRequest(@SerialName("bill_id") val billId: Long, val months: Int)

@Serializable
data class EmiCreateResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val id: Long = 0,
    val monthly: Double = 0.0,
    val months: Int = 0,
    val total: Double = 0.0,
    @SerialName("next_due_at") val nextDueAt: Long = 0,
    val existing: Boolean = false
)

@Serializable
data class EmiPayRequest(val amount: Double? = null)

@Serializable
data class EmiPayResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val paid: Double = 0.0,
    val remaining: Double = 0.0,
    val done: Boolean = false
)

@Serializable
data class PartyGstinRequest(val gstin: String)

// ---------------- v3.5.0 store features (server v2.3.0) ----------------

@Serializable
data class AbandonedCartDto(
    val id: Long = 0,
    val phone: String = "",
    val items: List<String> = emptyList(),
    val total: Double = 0.0,
    @SerialName("updated_at") val updatedAt: Long = 0,
    val reminded: Boolean = false
)

@Serializable
data class AbandonedCartsResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val carts: List<AbandonedCartDto> = emptyList()
)

@Serializable
data class DeadstockDiscountRequest(
    @SerialName("product_id") val productId: Long,
    val pct: Int? = null
)

@Serializable
data class DeadstockDiscountResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val id: Long = 0,
    val pct: Double = 0.0
)

@Serializable
data class ComboItemDto(
    @SerialName("product_id") val productId: Long = 0,
    val qty: Int = 1
)

@Serializable
data class ComboDto(
    val id: Long = 0,
    @SerialName("shop_id") val shopId: Long = 0,
    val name: String = "",
    @SerialName("items_json") val itemsJson: String = "[]",
    val price: Double = 0.0,
    val active: Int = 1,
    @SerialName("starts_at") val startsAt: Long? = null,
    @SerialName("ends_at") val endsAt: Long? = null,
    @SerialName("created_at") val createdAt: Long = 0
) {
    val isActive: Boolean get() = active == 1

    fun items(): List<ComboItemDto> = try {
        dokanlyJson.decodeFromString(kotlinx.serialization.builtins.ListSerializer(ComboItemDto.serializer()), itemsJson)
    } catch (_: Exception) {
        emptyList()
    }
}

@Serializable
data class CombosResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val combos: List<ComboDto> = emptyList()
)

@Serializable
data class ComboCreateRequest(
    val name: String,
    val items: List<ComboItemDto>,
    val price: Double
)

@Serializable
data class ComboCreateResponse(val ok: Boolean = false, val error: String? = null, val id: Long = 0)

@Serializable
data class SalesEventDto(
    val id: Long = 0,
    @SerialName("shop_id") val shopId: Long = 0,
    val name: String = "",
    val kind: String = "percent",
    val value: Double = 0.0,
    val scope: String = "all",
    @SerialName("scope_ref") val scopeRef: String? = null,
    @SerialName("starts_at") val startsAt: Long? = null,
    @SerialName("ends_at") val endsAt: Long? = null,
    val active: Int = 1,
    @SerialName("created_at") val createdAt: Long = 0,
    val announced: Int = 0
) {
    val isActive: Boolean get() = active == 1

    fun discountText(): String = if (kind == "flat") "₹${trimNumText(value)} off" else "${trimNumText(value)}% off"

    fun scopeText(): String = when (scope) {
        "category" -> "Category: ${scopeRef ?: ""}"
        "product" -> "One item (id ${scopeRef ?: ""})"
        else -> "All items"
    }

    private fun trimNumText(v: Double): String = if (v % 1.0 == 0.0) v.toLong().toString() else v.toString()
}

@Serializable
data class SalesEventsResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val events: List<SalesEventDto> = emptyList()
)

/** Server parses starts/ends as yyyy-mm-dd day strings (IST). Blank = no bound. */
@Serializable
data class SalesEventCreateRequest(
    val name: String,
    val kind: String,
    val value: Double,
    val scope: String,
    @SerialName("scope_ref") val scopeRef: String? = null,
    val starts: String? = null,
    val ends: String? = null
)

@Serializable
data class SalesEventCreateResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val id: Long = 0,
    val businesses: Int = 0
)

@Serializable
data class ReferralDto(
    val id: Long = 0,
    @SerialName("shop_id") val shopId: Long = 0,
    @SerialName("referrer_phone") val referrerPhone: String? = null,
    @SerialName("referee_phone") val refereePhone: String? = null,
    @SerialName("reward_coins") val rewardCoins: Long = 0,
    val status: String = "pending",
    @SerialName("created_at") val createdAt: Long = 0
)

@Serializable
data class ReferralCodeDto(
    val id: Long = 0,
    val name: String? = null,
    val phone: String? = null,
    @SerialName("referral_code") val referralCode: String? = null
)

@Serializable
data class ReferralsResponse(
    val ok: Boolean = false,
    val error: String? = null,
    val referrals: List<ReferralDto> = emptyList(),
    val codes: List<ReferralCodeDto> = emptyList()
)
