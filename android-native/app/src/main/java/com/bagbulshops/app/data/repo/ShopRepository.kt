package com.bagbulshops.app.data.repo

import android.content.Context
import com.bagbulshops.app.data.api.AccountingResponse
import com.bagbulshops.app.data.api.AgeingResponse
import com.bagbulshops.app.data.api.ApiClient
import com.bagbulshops.app.data.api.ApiResult
import com.bagbulshops.app.data.api.BillCreateResponse
import com.bagbulshops.app.data.api.BillDetailResponse
import com.bagbulshops.app.data.api.CashCountRequest
import com.bagbulshops.app.data.api.CashCountResponse
import com.bagbulshops.app.data.api.ChartsResponse
import com.bagbulshops.app.data.api.CreateBillRequest
import com.bagbulshops.app.data.api.CreatePartyRequest
import com.bagbulshops.app.data.api.DashboardResponse
import com.bagbulshops.app.data.api.DayCloseRequest
import com.bagbulshops.app.data.api.DayCloseResponse
import com.bagbulshops.app.data.api.DeadStockResponse
import com.bagbulshops.app.data.api.EmiCreateRequest
import com.bagbulshops.app.data.api.EmiPayRequest
import com.bagbulshops.app.data.api.EmiPlanDto
import com.bagbulshops.app.data.api.EmiResponse
import com.bagbulshops.app.data.api.ExpenseDto
import com.bagbulshops.app.data.api.ExpenseRequest
import com.bagbulshops.app.data.api.ExpensesResponse
import com.bagbulshops.app.data.api.GstResponse
import com.bagbulshops.app.data.api.ItemDetailResponse
import com.bagbulshops.app.data.api.ItemDto
import com.bagbulshops.app.data.api.LedgerResponse
import com.bagbulshops.app.data.api.AccountEmailRequest
import com.bagbulshops.app.data.api.AccountLinkResponse
import com.bagbulshops.app.data.api.AuthConfigResponse
import com.bagbulshops.app.data.api.EmailLoginRequest
import com.bagbulshops.app.data.api.GoogleLoginRequest
import com.bagbulshops.app.data.api.LoginRequest
import com.bagbulshops.app.data.api.MeResponse
import com.bagbulshops.app.data.api.MoneyResponse
import com.bagbulshops.app.data.api.OrderActionRequest
import com.bagbulshops.app.data.api.OrderDto
import com.bagbulshops.app.data.api.PartyGstinRequest
import com.bagbulshops.app.data.api.PartyPayRequest
import com.bagbulshops.app.data.api.PeakResponse
import com.bagbulshops.app.data.api.ProductProfitResponse
import com.bagbulshops.app.data.api.PurchasesResponse
import com.bagbulshops.app.data.api.ReportsResponse
import com.bagbulshops.app.data.api.RestockDraftRequest
import com.bagbulshops.app.data.api.ReturnItemRequest
import com.bagbulshops.app.data.api.ReturnRequest
import com.bagbulshops.app.data.api.ReturnsResponse
import com.bagbulshops.app.data.api.SessionStore
import com.bagbulshops.app.data.api.SignupRequest
import com.bagbulshops.app.data.api.StockInRequest
import com.bagbulshops.app.data.api.SupplierOrderDto
import com.bagbulshops.app.data.api.SupplierOrderItemDto
import com.bagbulshops.app.data.api.SupplierOrderRequest
import com.bagbulshops.app.data.api.SupplierOrdersResponse
import com.bagbulshops.app.data.api.SupplierSentRequest
import com.bagbulshops.app.data.api.SwitchBusinessRequest
import com.bagbulshops.app.data.api.apiCall
import com.bagbulshops.app.data.api.checkOk
import com.bagbulshops.app.data.api.dokanlyJson
import com.bagbulshops.app.data.local.AppDatabase
import com.bagbulshops.app.data.local.BillEntity
import com.bagbulshops.app.data.local.DashboardEntity
import com.bagbulshops.app.data.local.ItemEntity
import com.bagbulshops.app.data.local.MeEntity
import com.bagbulshops.app.data.local.OrderEntity
import com.bagbulshops.app.data.local.PartyEntity
import com.bagbulshops.app.data.local.PendingActionEntity
import com.bagbulshops.app.data.local.PendingBillEntity
import com.bagbulshops.app.domain.EmiMath
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.domain.QueueRules
import com.bagbulshops.app.domain.QueueState
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.Serializable
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray
import java.security.SecureRandom

class ShopRepository(context: Context) {
    val sessionStore = SessionStore(context)
    val apiClient = ApiClient(sessionStore)
    private val db = AppDatabase.get(context)
    private val api get() = apiClient.api

    fun newClientRef(): String {
        val bytes = ByteArray(16)
        SecureRandom().nextBytes(bytes)
        return bytes.joinToString("") { "%02x".format(it) }
    }

    // ---------- session ----------
    suspend fun authConfig(): ApiResult<AuthConfigResponse> =
        apiCall { api.authConfig() }

    /** identifier may be a mobile number or an email — routed to the matching login endpoint. */
    suspend fun login(identifier: String, password: String): ApiResult<MeResponse> {
        val id = identifier.trim()
        val login = if (id.contains('@')) {
            checkOk(apiCall { api.loginEmail(EmailLoginRequest(id.lowercase(), password)) }, { it.ok }, { it.error })
        } else {
            checkOk(apiCall { api.login(LoginRequest(id, password)) }, { it.ok }, { it.error })
        }
        if (login is ApiResult.Err) return login
        if (!id.contains('@')) sessionStore.saveMobile(id)
        return refreshMe()
    }

    suspend fun signup(request: SignupRequest): ApiResult<MeResponse> {
        val r = checkOk(apiCall { api.signup(request) }, { it.ok }, { it.error })
        if (r is ApiResult.Err) return r
        sessionStore.saveMobile(request.mobile)
        return refreshMe()
    }

    suspend fun loginGoogle(idToken: String): ApiResult<MeResponse> {
        val login = checkOk(apiCall { api.loginGoogle(GoogleLoginRequest(idToken)) }, { it.ok }, { it.error })
        if (login is ApiResult.Err) return login
        return refreshMe()
    }

    suspend fun setAccountEmail(email: String, currentPassword: String): ApiResult<AccountLinkResponse> =
        checkOk(apiCall { api.accountEmail(AccountEmailRequest(email.trim().lowercase(), currentPassword)) }, { it.ok }, { it.error })

    suspend fun linkGoogle(idToken: String): ApiResult<AccountLinkResponse> =
        checkOk(apiCall { api.accountGoogleLink(GoogleLoginRequest(idToken)) }, { it.ok }, { it.error })

    suspend fun logout() {
        apiCall { api.logout() }
        apiClient.setCookie(null)
        db.cacheDao().clearMe()
        db.cacheDao().clearDashboards()
    }

    suspend fun hasSession(): Boolean = !apiClient.currentCookie().isNullOrBlank() || !sessionStore.currentCookie().isNullOrBlank()

    suspend fun refreshMe(): ApiResult<MeResponse> {
        val r = checkOk(apiCall { api.me() }, { it.ok }, { it.error })
        if (r is ApiResult.Ok) {
            db.cacheDao().putMe(MeEntity(json = dokanlyJson.encodeToString(r.value), updatedAt = System.currentTimeMillis()))
            sessionStore.saveShopId(r.value.shop.id)
        }
        return r
    }

    fun cachedMe(): Flow<MeResponse?> = db.cacheDao().observeMe().map { e ->
        e?.let { try { dokanlyJson.decodeFromString<MeResponse>(it.json) } catch (_: Exception) { null } }
    }

    suspend fun switchBusiness(shopId: Long): ApiResult<MeResponse> {
        val r = checkOk(apiCall { api.switchBusiness(SwitchBusinessRequest(shopId)) }, { it.ok }, { it.error })
        if (r is ApiResult.Err) return r
        // shop-scoped caches are rebuilt for the new business
        db.itemDao().clearShop(shopId)
        db.partyDao().clearShop(shopId)
        db.billDao().clearShop(shopId)
        db.cacheDao().clearOrders(shopId)
        return refreshMe()
    }

    // ---------- dashboard ----------
    fun cachedDashboard(shopId: Long): Flow<DashboardResponse?> = db.cacheDao().observeDashboard(shopId).map { e ->
        e?.let { try { dokanlyJson.decodeFromString<DashboardResponse>(it.json) } catch (_: Exception) { null } }
    }

    suspend fun refreshDashboard(shopId: Long): ApiResult<DashboardResponse> {
        val r = checkOk(apiCall { api.dashboard() }, { it.ok }, { it.error })
        if (r is ApiResult.Ok) {
            db.cacheDao().putDashboard(DashboardEntity(shopId, dokanlyJson.encodeToString(r.value), System.currentTimeMillis()))
        }
        return r
    }

    // ---------- items ----------
    fun items(shopId: Long): Flow<List<ItemEntity>> = db.itemDao().observe(shopId)

    suspend fun refreshItems(shopId: Long): ApiResult<Int> {
        val r = checkOk(apiCall { api.items() }, { it.ok }, { it.error })
        val ok = when (r) {
            is ApiResult.Err -> return r
            is ApiResult.Ok -> r
        }
        val entities = ok.value.items.map { it.toEntity(shopId) }
        db.itemDao().clearShop(shopId)
        db.itemDao().upsertAll(entities)
        return ApiResult.Ok(entities.size)
    }

    suspend fun itemDetail(id: Long): ApiResult<ItemDetailResponse> =
        checkOk(apiCall { api.itemDetail(id) }, { it.ok }, { it.error })

    suspend fun itemByCode(code: String): ApiResult<ItemDto> {
        val r = checkOk(apiCall { api.itemByCode(code) }, { it.ok }, { it.error })
        return when (r) {
            is ApiResult.Err -> r
            is ApiResult.Ok -> r.value.item?.let { ApiResult.Ok(it) } ?: ApiResult.Err("No item with this barcode")
        }
    }

    /** Save (create when id==0). variants==null preserves server variants on edit. photos must be re-sent on edit. */
    suspend fun saveItem(
        shopId: Long,
        id: Long,
        name: String,
        category: String,
        sellPrice: Double,
        buyPrice: Double,
        mrp: Double?,
        stock: Int?,
        lowStock: Int,
        barcode: String,
        unit: String,
        description: String,
        photos: List<Long>,
        variants: List<VariantInput>?,
        active: Boolean,
        hsn: String = ""
    ): ApiResult<Long> {
        val body = buildJsonObject {
            put("name", name)
            put("category", category)
            put("hsn", hsn)
            put("sell_price", sellPrice)
            put("buy_price", buyPrice)
            mrp?.let { put("mrp", it) }
            stock?.let { put("stock", it) }
            put("low_stock", lowStock)
            if (barcode.isNotBlank()) put("barcode", barcode)
            put("unit", unit.ifBlank { "piece" })
            put("description", description)
            put("active", if (active) 1 else 0)
            putJsonArray("photos") { photos.forEach { add(JsonPrimitive(it)) } }
            if (variants != null) {
                putJsonArray("variants") {
                    variants.forEach { v ->
                        add(buildJsonObject {
                            v.id?.let { put("id", it) }
                            put("name", v.name)
                            put("price", v.price)
                            v.mrp?.let { put("mrp", it) }
                            v.buyPrice?.let { put("buy_price", it) }
                            put("stock", v.stock)
                            if (v.barcode.isNotBlank()) put("barcode", v.barcode)
                        })
                    }
                }
            }
        }
        return if (id == 0L) {
            val r = checkOk(apiCall { api.createItem(body) }, { it.ok }, { it.error })
            when (r) {
                is ApiResult.Err -> r
                is ApiResult.Ok -> { refreshItems(shopId); ApiResult.Ok(r.value.id) }
            }
        } else {
            val r = checkOk(apiCall { api.updateItem(id, body) }, { it.ok }, { it.error })
            when (r) {
                is ApiResult.Err -> r
                is ApiResult.Ok -> { refreshItems(shopId); ApiResult.Ok(id) }
            }
        }
    }

    suspend fun deleteItem(shopId: Long, id: Long): ApiResult<Unit> {
        val r = checkOk(apiCall { api.deleteItem(id) }, { it.ok }, { it.error })
        if (r is ApiResult.Ok) db.itemDao().delete(id)
        return if (r is ApiResult.Ok) ApiResult.Ok(Unit) else r as ApiResult.Err
    }

    suspend fun stockIn(shopId: Long, req: StockInRequest): ApiResult<Int> {
        val r = checkOk(apiCall { api.stockIn(req) }, { it.ok }, { it.error })
        if (r is ApiResult.Ok) refreshItems(shopId)
        return when (r) {
            is ApiResult.Err -> r
            is ApiResult.Ok -> ApiResult.Ok(r.value.stock)
        }
    }

    suspend fun lowStock() = checkOk(apiCall { api.lowStock() }, { it.ok }, { it.error })

    // ---------- parties ----------
    fun parties(shopId: Long): Flow<List<PartyEntity>> = db.partyDao().observe(shopId)

    suspend fun refreshParties(shopId: Long): ApiResult<Int> {
        val r = checkOk(apiCall { api.parties() }, { it.ok }, { it.error })
        val ok = when (r) {
            is ApiResult.Err -> return r
            is ApiResult.Ok -> r
        }
        val now = System.currentTimeMillis()
        val entities = ok.value.parties.map {
            PartyEntity(it.id, shopId, it.type, it.name ?: "", it.phone ?: "", it.balance, it.coins, it.blocked == 1, now, it.lastAt ?: 0L)
        }
        db.partyDao().clearShop(shopId)
        db.partyDao().upsertAll(entities)
        return ApiResult.Ok(entities.size)
    }

    suspend fun createParty(shopId: Long, req: CreatePartyRequest): ApiResult<Long> {
        val r = checkOk(apiCall { api.createParty(req) }, { it.ok }, { it.error })
        if (r is ApiResult.Ok) refreshParties(shopId)
        return when (r) {
            is ApiResult.Err -> r
            is ApiResult.Ok -> ApiResult.Ok(r.value.id)
        }
    }

    suspend fun partyDetail(id: Long) = checkOk(apiCall { api.partyDetail(id) }, { it.ok }, { it.error })

    suspend fun updatePartyGstin(id: Long, gstin: String): ApiResult<Unit> {
        val r = apiCall { api.updateParty(id, PartyGstinRequest(gstin.trim().uppercase())) }
        return when (r) {
            is ApiResult.Ok -> if (r.value.ok) ApiResult.Ok(Unit) else ApiResult.Err(r.value.error ?: "Could not save GSTIN")
            is ApiResult.Err -> if (r.network) ApiResult.Err("GSTIN needs internet. Try again when you are online.") else r
        }
    }

    suspend fun dues() = checkOk(apiCall { api.dues() }, { it.ok }, { it.error })

    // Khata manual entries (v3.6.0). Server error text is passed through so the
    // sheet can show it (e.g. bill/payment entries cannot be edited or deleted).
    suspend fun createPartyEntry(shopId: Long, partyId: Long, req: com.bagbulshops.app.data.api.PartyEntryRequest): ApiResult<Unit> {
        val r = checkOk(apiCall { api.createPartyEntry(partyId, req) }, { it.ok }, { it.error })
        if (r is ApiResult.Ok) { refreshParties(shopId); refreshDashboard(shopId) }
        return if (r is ApiResult.Ok) ApiResult.Ok(Unit) else r as ApiResult.Err
    }

    suspend fun updatePartyEntry(shopId: Long, partyId: Long, entryId: Long, req: com.bagbulshops.app.data.api.PartyEntryRequest): ApiResult<Unit> {
        val r = checkOk(apiCall { api.updatePartyEntry(partyId, entryId, req) }, { it.ok }, { it.error })
        if (r is ApiResult.Ok) { refreshParties(shopId); refreshDashboard(shopId) }
        return if (r is ApiResult.Ok) ApiResult.Ok(Unit) else r as ApiResult.Err
    }

    suspend fun deletePartyEntry(shopId: Long, partyId: Long, entryId: Long): ApiResult<Unit> {
        val r = checkOk(apiCall { api.deletePartyEntry(partyId, entryId) }, { it.ok }, { it.error })
        if (r is ApiResult.Ok) { refreshParties(shopId); refreshDashboard(shopId) }
        return if (r is ApiResult.Ok) ApiResult.Ok(Unit) else r as ApiResult.Err
    }

    // ---------- bills ----------
    fun bills(shopId: Long): Flow<List<BillEntity>> = db.billDao().observe(shopId)
    fun pendingBills(shopId: Long): Flow<List<PendingBillEntity>> = db.pendingBillDao().observe(shopId)

    suspend fun refreshBills(shopId: Long): ApiResult<Int> {
        val r = checkOk(apiCall { api.bills() }, { it.ok }, { it.error })
        val ok = when (r) {
            is ApiResult.Err -> return r
            is ApiResult.Ok -> r
        }
        val entities = ok.value.bills.map {
            BillEntity(it.id, shopId, it.no, it.customerName ?: "", it.phone ?: "", it.total, it.paid, it.due, it.payMode, it.status, it.channel ?: "", it.createdAt)
        }
        db.billDao().clearShop(shopId)
        db.billDao().upsertAll(entities)
        return ApiResult.Ok(entities.size)
    }

    sealed class BillOutcome {
        data class Saved(val response: BillCreateResponse) : BillOutcome()
        data class Queued(val clientRef: String) : BillOutcome()
        data class Failed(val message: String) : BillOutcome()
    }

    /** Online first; on a network failure the bill is queued on the phone with its client_ref. Server rejects are shown, never queued. */
    suspend fun createBill(shopId: Long, request: CreateBillRequest, summary: String, total: Double): BillOutcome {
        val r = apiCall { api.createBill(request) }
        return when (r) {
            is ApiResult.Ok -> {
                if (r.value.ok) {
                    afterBillSaved(shopId, r.value)
                    BillOutcome.Saved(r.value)
                } else BillOutcome.Failed(r.value.error ?: "Bill could not be saved")
            }
            is ApiResult.Err -> {
                if (r.network) {
                    db.pendingBillDao().upsert(
                        PendingBillEntity(
                            clientRef = request.clientRef,
                            shopId = shopId,
                            payloadJson = dokanlyJson.encodeToString(request),
                            summary = summary,
                            total = total,
                            state = QueueState.PENDING.name,
                            error = null,
                            attempts = 0,
                            createdAt = System.currentTimeMillis()
                        )
                    )
                    BillOutcome.Queued(request.clientRef)
                } else BillOutcome.Failed(r.message)
            }
        }
    }

    private suspend fun afterBillSaved(shopId: Long, resp: BillCreateResponse) {
        refreshBills(shopId)
        refreshItems(shopId)
        refreshParties(shopId)
        refreshDashboard(shopId)
    }

    /** Sends every queued bill. Returns how many synced. Safe to call repeatedly: the server dedupes by client_ref. */
    suspend fun syncPendingBills(): Int {
        var synced = 0
        for (p in db.pendingBillDao().pending()) {
            db.pendingBillDao().mark(p.clientRef, QueueState.SENDING.name, null)
            val req = try { dokanlyJson.decodeFromString<CreateBillRequest>(p.payloadJson) } catch (_: Exception) { null }
            if (req == null) {
                db.pendingBillDao().mark(p.clientRef, QueueState.FAILED.name, "Saved bill data is damaged")
                continue
            }
            when (val r = apiCall { api.createBill(req) }) {
                is ApiResult.Ok -> {
                    if (r.value.ok) {
                        db.pendingBillDao().delete(p.clientRef)
                        synced++
                        afterBillSaved(p.shopId, r.value)
                    } else {
                        db.pendingBillDao().mark(p.clientRef, QueueRules.nextOnServerReject(QueueState.SENDING).name, r.value.error)
                    }
                }
                is ApiResult.Err -> {
                    if (r.network) db.pendingBillDao().mark(p.clientRef, QueueRules.nextOnNetworkError(QueueState.SENDING).name, null)
                    else db.pendingBillDao().mark(p.clientRef, QueueState.FAILED.name, r.message)
                }
            }
        }
        return synced
    }

    suspend fun retryPending(clientRef: String) {
        db.pendingBillDao().mark(clientRef, QueueState.PENDING.name, null)
        syncPendingBills()
    }

    suspend fun discardPending(clientRef: String) = db.pendingBillDao().delete(clientRef)

    suspend fun billDetail(id: Long): ApiResult<BillDetailResponse> =
        checkOk(apiCall { api.billDetail(id) }, { it.ok }, { it.error })

    suspend fun voidBill(shopId: Long, id: Long): ApiResult<Unit> {
        val r = checkOk(apiCall { api.voidBill(id) }, { it.ok }, { it.error })
        if (r is ApiResult.Ok) { refreshBills(shopId); refreshItems(shopId); refreshParties(shopId); refreshDashboard(shopId) }
        return if (r is ApiResult.Ok) ApiResult.Ok(Unit) else r as ApiResult.Err
    }

    // ---------- orders ----------
    fun orders(shopId: Long): Flow<List<OrderDto>> = db.cacheDao().observeOrders(shopId).map { list ->
        list.mapNotNull { try { dokanlyJson.decodeFromString<OrderDto>(it.json) } catch (_: Exception) { null } }
    }

    suspend fun refreshOrders(shopId: Long): ApiResult<List<OrderDto>> {
        val r = checkOk(apiCall { api.orders() }, { it.ok }, { it.error })
        if (r is ApiResult.Ok) {
            db.cacheDao().clearOrders(shopId)
            db.cacheDao().upsertOrders(r.value.orders.map {
                OrderEntity(it.id, shopId, it.no, it.name ?: "", it.phone ?: "", it.total, it.status, it.payMethod, it.payStatus, dokanlyJson.encodeToString(it), it.createdAt)
            })
        }
        return when (r) {
            is ApiResult.Err -> r
            is ApiResult.Ok -> ApiResult.Ok(r.value.orders)
        }
    }

    suspend fun orderAction(shopId: Long, id: Long, req: OrderActionRequest): ApiResult<Unit> {
        val r = checkOk(apiCall { api.orderAction(id, req) }, { it.ok }, { it.error })
        if (r is ApiResult.Ok) { refreshOrders(shopId); refreshDashboard(shopId); refreshItems(shopId) }
        return if (r is ApiResult.Ok) ApiResult.Ok(Unit) else r as ApiResult.Err
    }

    /** Returns the newest placed order id greater than [afterId], or null. Used by the notification worker. */
    suspend fun newestPlacedOrderId(afterId: Long): Long? {
        val r = checkOk(apiCall { api.orders("new") }, { it.ok }, { it.error })
        if (r !is ApiResult.Ok) return null
        return r.value.orders.maxOfOrNull { it.id }?.takeIf { it > afterId }
    }

    // ---------- settings ----------
    suspend fun updateSettings(values: Map<String, String>): ApiResult<Unit> {
        val body = buildJsonObject { values.forEach { (k, v) -> put(k, v) } }
        val r = checkOk(apiCall { api.updateSettings(body) }, { it.ok }, { it.error })
        if (r is ApiResult.Ok) refreshMe()
        return if (r is ApiResult.Ok) ApiResult.Ok(Unit) else r as ApiResult.Err
    }

    // ---------- Payment gateway (v3.3.0) ----------
    suspend fun payCollect(billId: Long?, orderId: Long?): ApiResult<com.bagbulshops.app.data.api.PayCollectResponse> =
        checkOk(
            apiCall { api.payCollect(com.bagbulshops.app.data.api.PayCollectRequest(billId, orderId)) },
            { it.ok }, { it.error }
        )

    suspend fun payAttempt(id: Long): ApiResult<com.bagbulshops.app.data.api.PayAttemptResponse> =
        checkOk(apiCall { api.payAttempt(id) }, { it.ok }, { it.error })

    suspend fun payAttemptCancel(id: Long): ApiResult<Unit> {
        val r = checkOk(apiCall { api.payAttemptCancel(com.bagbulshops.app.data.api.PayIdRequest(id)) }, { it.ok }, { it.error })
        return if (r is ApiResult.Ok) ApiResult.Ok(Unit) else r as ApiResult.Err
    }

    suspend fun payAttemptConfirm(id: Long): ApiResult<Unit> {
        val r = checkOk(apiCall { api.payAttemptConfirm(com.bagbulshops.app.data.api.PayIdRequest(id)) }, { it.ok }, { it.error })
        return if (r is ApiResult.Ok) ApiResult.Ok(Unit) else r as ApiResult.Err
    }

    suspend fun payAttempts(): ApiResult<com.bagbulshops.app.data.api.PayAttemptsResponse> =
        checkOk(apiCall { api.payAttempts() }, { it.ok }, { it.error })

    suspend fun payAlert(source: String, sender: String, text: String): ApiResult<com.bagbulshops.app.data.api.PayAlertResponse> =
        checkOk(apiCall { api.payAlert(com.bagbulshops.app.data.api.PayAlertRequest(source, sender, text)) }, { it.ok }, { it.error })

    suspend fun payPasteAlert(text: String): ApiResult<com.bagbulshops.app.data.api.PayAlertResponse> =
        checkOk(apiCall { api.payPasteAlert(com.bagbulshops.app.data.api.PayPasteAlertRequest(text)) }, { it.ok }, { it.error })

    suspend fun payTest(provider: String): ApiResult<com.bagbulshops.app.data.api.PayTestResponse> =
        checkOk(apiCall { api.payTest(com.bagbulshops.app.data.api.PayTestRequest(provider)) }, { it.ok }, { it.error })

    suspend fun payAlertToken(): ApiResult<com.bagbulshops.app.data.api.PayAlertTokenResponse> {
        val r = checkOk(apiCall { api.payAlertToken() }, { it.ok }, { it.error })
        if (r is ApiResult.Ok) refreshMe()
        return r
    }

    // ---------- Home completion (v3.4.0) ----------
    suspend fun uploadImage(dataUrl: String): ApiResult<Long> {
        val r = checkOk(apiCall { api.uploadImage(com.bagbulshops.app.data.api.ImageUploadRequest(dataUrl)) }, { it.ok && it.id > 0 }, { it.error })
        return if (r is ApiResult.Ok) ApiResult.Ok(r.value.id) else r as ApiResult.Err
    }

    suspend fun coinBalance(phone: String): ApiResult<com.bagbulshops.app.data.api.CoinBalanceResponse> =
        checkOk(apiCall { api.coinBalance(phone = phone.ifBlank { null }) }, { it.ok }, { it.error })

    suspend fun coinHistory(phone: String): ApiResult<com.bagbulshops.app.data.api.CoinHistoryResponse> =
        checkOk(apiCall { api.coinHistory(phone) }, { it.ok }, { it.error })

    suspend fun coinLeaderboard(): ApiResult<com.bagbulshops.app.data.api.CoinLeaderboardResponse> =
        checkOk(apiCall { api.coinLeaderboard() }, { it.ok }, { it.error })

    suspend fun coinGift(req: com.bagbulshops.app.data.api.CoinGiftRequest): ApiResult<com.bagbulshops.app.data.api.CoinGiftResponse> =
        checkOk(apiCall { api.coinGift(req) }, { it.ok }, { it.error })

    suspend fun coupons(): ApiResult<com.bagbulshops.app.data.api.CouponsResponse> =
        checkOk(apiCall { api.coupons() }, { it.ok }, { it.error })

    suspend fun createCoupon(req: com.bagbulshops.app.data.api.CouponSaveRequest): ApiResult<Unit> {
        val r = checkOk(apiCall { api.createCoupon(req) }, { it.ok }, { it.error })
        return if (r is ApiResult.Ok) ApiResult.Ok(Unit) else r as ApiResult.Err
    }

    suspend fun updateCoupon(id: Long, req: com.bagbulshops.app.data.api.CouponSaveRequest): ApiResult<Unit> {
        val r = checkOk(apiCall { api.updateCoupon(id, req) }, { it.ok }, { it.error })
        return if (r is ApiResult.Ok) ApiResult.Ok(Unit) else r as ApiResult.Err
    }

    suspend fun deleteCoupon(id: Long): ApiResult<Unit> {
        val r = checkOk(apiCall { api.deleteCoupon(id) }, { it.ok }, { it.error })
        return if (r is ApiResult.Ok) ApiResult.Ok(Unit) else r as ApiResult.Err
    }

    suspend fun aiPrediction(): ApiResult<com.bagbulshops.app.data.api.AiPredictionResponse> =
        checkOk(apiCall { api.aiPrediction() }, { it.ok }, { it.error })

    suspend fun smartShelf(): ApiResult<com.bagbulshops.app.data.api.SmartShelfResponse> =
        checkOk(apiCall { api.smartShelf() }, { it.ok }, { it.error })

    suspend fun festivalPlan(): ApiResult<com.bagbulshops.app.data.api.FestivalPlanResponse> =
        checkOk(apiCall { api.festivalPlan() }, { it.ok }, { it.error })

    suspend fun moodOffer(): ApiResult<com.bagbulshops.app.data.api.MoodOfferResponse> =
        checkOk(apiCall { api.moodOffer() }, { it.ok }, { it.error })

    suspend fun crowd(): ApiResult<com.bagbulshops.app.data.api.CrowdResponse> =
        checkOk(apiCall { api.crowd() }, { it.ok }, { it.error })

    suspend fun priceWar(): ApiResult<com.bagbulshops.app.data.api.PriceWarResponse> =
        checkOk(apiCall { api.priceWar() }, { it.ok }, { it.error })

    suspend fun aiDescription(req: com.bagbulshops.app.data.api.AiDescriptionRequest): ApiResult<com.bagbulshops.app.data.api.AiDescriptionResponse> =
        checkOk(apiCall { api.aiDescription(req) }, { it.ok }, { it.error })

    suspend fun aiTags(req: com.bagbulshops.app.data.api.AiTagsRequest): ApiResult<com.bagbulshops.app.data.api.AiTagsResponse> =
        checkOk(apiCall { api.aiTags(req) }, { it.ok }, { it.error })

    suspend fun aiReply(req: com.bagbulshops.app.data.api.AiReplyRequest): ApiResult<com.bagbulshops.app.data.api.AiReplyResponse> =
        checkOk(apiCall { api.aiReply(req) }, { it.ok }, { it.error })

    suspend fun aiBanner(req: com.bagbulshops.app.data.api.AiBannerRequest): ApiResult<com.bagbulshops.app.data.api.AiBannerResponse> =
        checkOk(apiCall { api.aiBanner(req) }, { it.ok }, { it.error })

    suspend fun aiSocialPost(req: com.bagbulshops.app.data.api.AiSocialPostRequest): ApiResult<com.bagbulshops.app.data.api.AiSocialPostResponse> =
        checkOk(apiCall { api.aiSocialPost(req) }, { it.ok }, { it.error })

    suspend fun users(): ApiResult<com.bagbulshops.app.data.api.UsersResponse> =
        checkOk(apiCall { api.users() }, { it.ok }, { it.error })

    suspend fun addWebsiteUser(req: com.bagbulshops.app.data.api.WebsiteUserRequest): ApiResult<com.bagbulshops.app.data.api.WebsiteUserResponse> =
        checkOk(apiCall { api.addWebsiteUser(req) }, { it.ok }, { it.error })

    suspend fun quotations(): ApiResult<com.bagbulshops.app.data.api.QuotationsResponse> =
        checkOk(apiCall { api.quotations() }, { it.ok }, { it.error })

    suspend fun createQuotation(req: com.bagbulshops.app.data.api.QuotationCreateRequest): ApiResult<com.bagbulshops.app.data.api.QuotationCreateResponse> =
        checkOk(apiCall { api.createQuotation(req) }, { it.ok }, { it.error })

    suspend fun quotationDetail(id: Long): ApiResult<com.bagbulshops.app.data.api.QuotationDetailResponse> =
        checkOk(apiCall { api.quotationDetail(id) }, { it.ok }, { it.error })

    suspend fun convertQuotation(id: Long, req: com.bagbulshops.app.data.api.QuotationConvertRequest): ApiResult<com.bagbulshops.app.data.api.QuotationConvertResponse> =
        checkOk(apiCall { api.convertQuotation(id, req) }, { it.ok }, { it.error })

    // ---------- Phase 2 reads ----------
    suspend fun money(range: String): ApiResult<MoneyResponse> =
        checkOk(apiCall { api.money(range) }, { it.ok }, { it.error })

    suspend fun expenses(range: String): ApiResult<ExpensesResponse> =
        checkOk(apiCall { api.expenses(range) }, { it.ok }, { it.error })

    suspend fun dayClose(day: String): ApiResult<DayCloseResponse> =
        checkOk(apiCall { api.dayClose(day) }, { it.ok }, { it.error })

    suspend fun purchases(): ApiResult<PurchasesResponse> =
        checkOk(apiCall { api.purchases() }, { it.ok }, { it.error })

    suspend fun supplierOrders(): ApiResult<SupplierOrdersResponse> =
        checkOk(apiCall { api.supplierOrders() }, { it.ok }, { it.error })

    suspend fun reports(range: String, from: String? = null, to: String? = null): ApiResult<ReportsResponse> =
        checkOk(apiCall { api.reports(range, from, to) }, { it.ok }, { it.error })

    suspend fun charts(days: Int): ApiResult<ChartsResponse> =
        checkOk(apiCall { api.reportsCharts(days) }, { it.ok }, { it.error })

    suspend fun productProfit(range: String, from: String? = null, to: String? = null): ApiResult<ProductProfitResponse> =
        checkOk(apiCall { api.productProfit(range, from, to) }, { it.ok }, { it.error })

    suspend fun peak(range: String, from: String? = null, to: String? = null): ApiResult<PeakResponse> =
        checkOk(apiCall { api.peak(range, from, to) }, { it.ok }, { it.error })

    suspend fun deadstock(days: Int): ApiResult<DeadStockResponse> =
        checkOk(apiCall { api.deadstock(days) }, { it.ok }, { it.error })

    // ---------- Store features (v3.5.0) ----------
    suspend fun abandonedCarts(): ApiResult<com.bagbulshops.app.data.api.AbandonedCartsResponse> =
        checkOk(apiCall { api.abandonedCarts() }, { it.ok }, { it.error })

    suspend fun deadstockDiscount(productId: Long, pct: Int?): ApiResult<com.bagbulshops.app.data.api.DeadstockDiscountResponse> =
        checkOk(apiCall { api.deadstockDiscount(com.bagbulshops.app.data.api.DeadstockDiscountRequest(productId, pct)) }, { it.ok }, { it.error })

    suspend fun combos(): ApiResult<com.bagbulshops.app.data.api.CombosResponse> =
        checkOk(apiCall { api.combos() }, { it.ok }, { it.error })

    suspend fun createCombo(req: com.bagbulshops.app.data.api.ComboCreateRequest): ApiResult<com.bagbulshops.app.data.api.ComboCreateResponse> =
        checkOk(apiCall { api.createCombo(req) }, { it.ok }, { it.error })

    suspend fun deleteCombo(id: Long): ApiResult<Unit> {
        val r = checkOk(apiCall { api.deleteCombo(id) }, { it.ok }, { it.error })
        return if (r is ApiResult.Ok) ApiResult.Ok(Unit) else r as ApiResult.Err
    }

    suspend fun salesEvents(): ApiResult<com.bagbulshops.app.data.api.SalesEventsResponse> =
        checkOk(apiCall { api.salesEvents() }, { it.ok }, { it.error })

    suspend fun createSalesEvent(req: com.bagbulshops.app.data.api.SalesEventCreateRequest): ApiResult<com.bagbulshops.app.data.api.SalesEventCreateResponse> =
        checkOk(apiCall { api.createSalesEvent(req) }, { it.ok }, { it.error })

    suspend fun deleteSalesEvent(id: Long): ApiResult<Unit> {
        val r = checkOk(apiCall { api.deleteSalesEvent(id) }, { it.ok }, { it.error })
        return if (r is ApiResult.Ok) ApiResult.Ok(Unit) else r as ApiResult.Err
    }

    suspend fun referrals(): ApiResult<com.bagbulshops.app.data.api.ReferralsResponse> =
        checkOk(apiCall { api.referrals() }, { it.ok }, { it.error })

    /**
     * Give an item a printable barcode ("DK" + zero-padded id) through the
     * normal item update. The full current item is re-sent (the server's
     * update replaces the form), so nothing else about the item changes.
     */
    suspend fun generateBarcode(shopId: Long, itemId: Long): ApiResult<String> {
        val code = com.bagbulshops.app.domain.StoreFeatureMath.dkBarcode(itemId)
        val detail = when (val r = itemDetail(itemId)) {
            is ApiResult.Ok -> r.value.item ?: return ApiResult.Err("Item not found")
            is ApiResult.Err -> return r
        }
        if (!detail.barcode.isNullOrBlank()) return ApiResult.Ok(detail.barcode)
        val variants = detail.variants.takeIf { it.isNotEmpty() }?.map {
            VariantInput(it.id, it.name, it.price, it.mrp, it.buyPrice, it.stock, it.barcode ?: "")
        }
        val saved = saveItem(
            shopId = shopId,
            id = itemId,
            name = detail.name,
            category = detail.category,
            sellPrice = detail.sellPrice,
            buyPrice = detail.buyPrice,
            mrp = detail.mrp,
            stock = detail.stock,
            lowStock = detail.lowStock,
            barcode = code,
            unit = detail.unit ?: "piece",
            description = detail.description ?: "",
            photos = detail.photos,
            variants = variants,
            active = detail.active == 1,
            hsn = detail.hsn ?: ""
        )
        return when (saved) {
            is ApiResult.Ok -> ApiResult.Ok(code)
            is ApiResult.Err -> saved
        }
    }

    suspend fun ageing(): ApiResult<AgeingResponse> =
        checkOk(apiCall { api.ageing() }, { it.ok }, { it.error })

    suspend fun gst(range: String): ApiResult<GstResponse> =
        checkOk(apiCall { api.gst(range) }, { it.ok }, { it.error })

    suspend fun accounting(range: String): ApiResult<AccountingResponse> =
        checkOk(apiCall { api.accounting(range) }, { it.ok }, { it.error })

    suspend fun caExport(range: String): ApiResult<AccountingResponse> =
        checkOk(apiCall { api.caExport(range) }, { it.ok }, { it.error })

    suspend fun ledger(account: String): ApiResult<LedgerResponse> =
        checkOk(apiCall { api.accountingLedger(account) }, { it.ok }, { it.error })

    suspend fun returns(): ApiResult<ReturnsResponse> =
        checkOk(apiCall { api.returns() }, { it.ok }, { it.error })

    suspend fun emiPlans(): ApiResult<EmiResponse> =
        checkOk(apiCall { api.emiPlans() }, { it.ok }, { it.error })

    // ---------- Phase 2 writes (offline queue with local guards) ----------
    sealed class WriteOutcome {
        data class Saved(val message: String) : WriteOutcome()
        data class Queued(val clientRef: String) : WriteOutcome()
        data class Failed(val message: String) : WriteOutcome()
    }

    sealed class DayCloseOutcome {
        data class Saved(val response: DayCloseResponse) : DayCloseOutcome()
        data class Queued(val clientRef: String) : DayCloseOutcome()
        data class Failed(val message: String) : DayCloseOutcome()
    }

    sealed class SupplierOrderOutcome {
        data class Created(val order: SupplierOrderDto?) : SupplierOrderOutcome()
        data class Queued(val clientRef: String) : SupplierOrderOutcome()
        data class Failed(val message: String) : SupplierOrderOutcome()
    }

    fun pendingActions(shopId: Long): Flow<List<PendingActionEntity>> = db.pendingActionDao().observe(shopId)

    suspend fun retryAction(ref: String) {
        db.pendingActionDao().mark(ref, QueueState.PENDING.name, null)
        syncPendingActions()
    }

    suspend fun discardAction(ref: String) = db.pendingActionDao().delete(ref)

    private suspend fun enqueue(shopId: Long, kind: String, payloadJson: String, summary: String): String {
        val ref = newClientRef()
        db.pendingActionDao().upsert(
            PendingActionEntity(ref, shopId, kind, payloadJson, summary, QueueState.PENDING.name, null, 0, null, System.currentTimeMillis())
        )
        return ref
    }

    private suspend fun outcomeFor(ref: String, savedMessage: String): WriteOutcome {
        val row = db.pendingActionDao().byRef(ref)
        return when {
            row == null -> WriteOutcome.Saved(savedMessage)
            row.state == QueueState.FAILED.name -> WriteOutcome.Failed(row.error ?: "Could not save. Check Pending Sync.")
            else -> WriteOutcome.Queued(ref)
        }
    }

    suspend fun saveExpense(shopId: Long, editId: Long?, req: ExpenseRequest): WriteOutcome {
        val payload = ExpensePayload(editId, req.amount, req.category, req.note, req.day)
        val kind = if (editId == null) KIND_EXPENSE_CREATE else KIND_EXPENSE_UPDATE
        val ref = enqueue(shopId, kind, dokanlyJson.encodeToString(payload), "Expense ${MoneyFmt.rs(req.amount)} · ${req.category}")
        syncPendingActions()
        return outcomeFor(ref, "Expense saved")
    }

    suspend fun deleteExpense(shopId: Long, expense: ExpenseDto): WriteOutcome {
        val payload = ExpensePayload(expense.id, expense.amount, expense.category, expense.note, dayKeyIst(expense.at))
        val ref = enqueue(shopId, KIND_EXPENSE_DELETE, dokanlyJson.encodeToString(payload), "Delete expense ${MoneyFmt.rs(expense.amount)} · ${expense.category}")
        syncPendingActions()
        return outcomeFor(ref, "Expense deleted")
    }

    /** Day close is an upsert on the server, so a direct save is safe; offline it queues. */
    suspend fun saveDayClose(shopId: Long, req: DayCloseRequest): DayCloseOutcome {
        val r = apiCall { api.saveDayClose(req) }
        return when (r) {
            is ApiResult.Ok -> {
                if (r.value.ok) {
                    refreshDashboard(shopId)
                    DayCloseOutcome.Saved(r.value)
                } else DayCloseOutcome.Failed(r.value.error ?: "Day close could not be saved")
            }
            is ApiResult.Err -> {
                if (r.network) {
                    val ref = enqueue(shopId, KIND_DAY_CLOSE, dokanlyJson.encodeToString(DayClosePayload(req.day, req.countedCash, req.note)), "Day close · ${req.day}")
                    DayCloseOutcome.Queued(ref)
                } else DayCloseOutcome.Failed(r.message)
            }
        }
    }

    /** Cash count inserts a new row per call on the server, so it is online-only. */
    suspend fun cashCount(req: CashCountRequest): ApiResult<CashCountResponse> {
        val r = apiCall { api.cashCount(req) }
        return when (r) {
            is ApiResult.Ok -> if (r.value.ok) r else ApiResult.Err(r.value.error ?: "Cash count could not be saved")
            is ApiResult.Err -> if (r.network) ApiResult.Err("Cash count needs internet — your counted total is saved with Day Close") else r
        }
    }

    suspend fun purchaseLine(shopId: Long, payload: PurchasePayload): WriteOutcome {
        val ref = enqueue(shopId, KIND_PURCHASE, dokanlyJson.encodeToString(payload), "Purchase · ${payload.itemName} ×${payload.qty}")
        syncPendingActions()
        return outcomeFor(ref, "Purchase saved")
    }

    suspend fun purchaseAll(shopId: Long, lines: List<PurchasePayload>): WriteOutcome {
        val refs = lines.map { enqueue(shopId, KIND_PURCHASE, dokanlyJson.encodeToString(it), "Purchase · ${it.itemName} ×${it.qty}") }
        syncPendingActions()
        var firstError: String? = null
        var anyQueued = false
        for (ref in refs) {
            val row = db.pendingActionDao().byRef(ref) ?: continue
            if (row.state == QueueState.FAILED.name) {
                if (firstError == null) firstError = row.error
            } else anyQueued = true
        }
        return when {
            firstError != null -> WriteOutcome.Failed("$firstError — check Pending Sync")
            anyQueued -> WriteOutcome.Queued(refs.first())
            else -> WriteOutcome.Saved("Purchase saved")
        }
    }

    /** Stock-in queues offline; stock-out (negative qty) stays online-only because the server has no guard for it. */
    suspend fun stockInQueued(shopId: Long, itemName: String, req: StockInRequest): WriteOutcome {
        if (req.qty < 0) {
            val r = stockIn(shopId, req)
            return when (r) {
                is ApiResult.Ok -> WriteOutcome.Saved("Stock saved — now ${r.value}")
                is ApiResult.Err -> WriteOutcome.Failed(if (r.network) "Stock out needs internet. Try again when you are online." else r.message)
            }
        }
        return purchaseLine(
            shopId,
            PurchasePayload(itemName, req.productId, req.variantId, req.qty, req.buyPrice, req.supplierName, req.supplierPhone, req.unpaid, req.note)
        )
    }

    suspend fun partyPayQueued(shopId: Long, partyId: Long, partyName: String, amount: Double, note: String?): WriteOutcome {
        val payload = PartyPayPayload(partyId, partyName, amount, note)
        val ref = enqueue(shopId, KIND_PARTY_PAY, dokanlyJson.encodeToString(payload), "Payment ${MoneyFmt.rs(amount)} · $partyName")
        syncPendingActions()
        return outcomeFor(ref, "Payment saved")
    }

    suspend fun createReturn(shopId: Long, payload: ReturnPayload): WriteOutcome {
        val ref = enqueue(shopId, KIND_RETURN, dokanlyJson.encodeToString(payload), "Return · Bill #${payload.billId} · ${MoneyFmt.rs(payload.expectedAmount)}")
        syncPendingActions()
        return outcomeFor(ref, "Return saved")
    }

    suspend fun emiCreate(shopId: Long, billId: Long, months: Int): WriteOutcome {
        val ref = enqueue(shopId, KIND_EMI_CREATE, dokanlyJson.encodeToString(EmiCreatePayload(billId, months)), "EMI · Bill #$billId · $months months")
        syncPendingActions()
        return outcomeFor(ref, "EMI created")
    }

    suspend fun emiPay(shopId: Long, plan: EmiPlanDto, amount: Double?): WriteOutcome {
        val effective = amount ?: EmiMath.monthly(plan.total, plan.months)
        val payload = EmiPayPayload(plan.id, amount, plan.paid, effective)
        val ref = enqueue(shopId, KIND_EMI_PAY, dokanlyJson.encodeToString(payload), "EMI payment ${MoneyFmt.rs(effective)} · ${plan.partyName ?: "Customer"}")
        syncPendingActions()
        return outcomeFor(ref, "EMI payment saved")
    }

    suspend fun createSupplierOrder(shopId: Long, req: SupplierOrderRequest): SupplierOrderOutcome {
        val payload = SupplierOrderPayload(req.supplierName, req.supplierPhone, req.items, req.note)
        val ref = enqueue(shopId, KIND_SUPPLIER_ORDER_CREATE, dokanlyJson.encodeToString(payload), "Supplier order · ${req.supplierName}")
        val createdAt = db.pendingActionDao().byRef(ref)?.createdAt ?: System.currentTimeMillis()
        syncPendingActions()
        val row = db.pendingActionDao().byRef(ref)
        return when {
            row == null -> {
                val orders = supplierOrders()
                val found = (orders as? ApiResult.Ok)?.value?.orders?.firstOrNull { o ->
                    o.supplierName == req.supplierName && sameOrderItems(o.itemsJson, req.items) && o.createdAt >= createdAt - 300_000
                }
                SupplierOrderOutcome.Created(found)
            }
            row.state == QueueState.FAILED.name -> SupplierOrderOutcome.Failed(row.error ?: "Order could not be saved")
            else -> SupplierOrderOutcome.Queued(ref)
        }
    }

    /** Restock reads live low stock on the server, so it is online-only. */
    suspend fun restockDraft(req: RestockDraftRequest): SupplierOrderOutcome {
        val r = apiCall { api.restockDraft(req) }
        return when (r) {
            is ApiResult.Ok -> {
                if (r.value.ok) {
                    SupplierOrderOutcome.Created(
                        SupplierOrderDto(
                            id = r.value.id, itemsJson = "[]", text = r.value.text, status = "draft",
                            createdAt = System.currentTimeMillis(), supplierName = req.supplierName, supplierPhone = req.supplierPhone
                        )
                    )
                } else SupplierOrderOutcome.Failed(r.value.error ?: "Restock draft could not be made")
            }
            is ApiResult.Err -> SupplierOrderOutcome.Failed(if (r.network) "Restock needs internet — it reads live low stock." else r.message)
        }
    }

    suspend fun supplierOrderSent(shopId: Long, orderId: Long): WriteOutcome {
        val ref = enqueue(shopId, KIND_SUPPLIER_ORDER_SENT, dokanlyJson.encodeToString(SupplierSentPayload(orderId)), "Mark supplier order sent")
        syncPendingActions()
        return outcomeFor(ref, "Marked as sent")
    }

    /** Sends every queued Phase 2 action. Returns how many synced. Guards run before every send so a retry never double-applies. */
    suspend fun syncPendingActions(): Int {
        var synced = 0
        for (action in db.pendingActionDao().pending()) {
            if (syncAction(action)) synced++
        }
        return synced
    }

    private enum class Guard { APPLIED, NOT_APPLIED, UNKNOWN }

    private suspend fun syncAction(action: PendingActionEntity): Boolean {
        db.pendingActionDao().mark(action.clientRef, QueueState.SENDING.name, null)
        val guarded = action.kind in GUARDED_KINDS
        if (guarded) {
            when (checkGuard(action)) {
                Guard.APPLIED -> {
                    db.pendingActionDao().delete(action.clientRef)
                    refreshCachesFor(action.kind, action.shopId)
                    return true
                }
                Guard.UNKNOWN -> {
                    db.pendingActionDao().mark(action.clientRef, QueueState.PENDING.name, null)
                    return false
                }
                Guard.NOT_APPLIED -> { }
            }
        }
        return sendAction(action)
    }

    private suspend fun sendAction(action: PendingActionEntity): Boolean {
        val ok: Boolean? = try {
            when (action.kind) {
                KIND_EXPENSE_CREATE -> {
                    val p = decode<ExpensePayload>(action) ?: return failDamaged(action)
                    val r = apiCall { api.createExpense(ExpenseRequest(p.amount, p.category, p.note, p.day)) }
                    handleSend(action, r, { it.ok }, { it.error })
                }
                KIND_EXPENSE_UPDATE -> {
                    val p = decode<ExpensePayload>(action) ?: return failDamaged(action)
                    val r = apiCall { api.updateExpense(p.id ?: 0L, ExpenseRequest(p.amount, p.category, p.note, p.day)) }
                    handleSend(action, r, { it.ok }, { it.error })
                }
                KIND_EXPENSE_DELETE -> {
                    val p = decode<ExpensePayload>(action) ?: return failDamaged(action)
                    val r = apiCall { api.deleteExpense(p.id ?: 0L) }
                    handleSend(action, r, { it.ok }, { it.error })
                }
                KIND_PURCHASE -> {
                    val p = decode<PurchasePayload>(action) ?: return failDamaged(action)
                    val r = apiCall { api.stockIn(StockInRequest(p.productId, p.qty, p.variantId, p.buyPrice, p.supplierName, p.supplierPhone, p.unpaid, p.note)) }
                    handleSend(action, r, { it.ok }, { it.error })
                }
                KIND_PARTY_PAY -> {
                    val p = decode<PartyPayPayload>(action) ?: return failDamaged(action)
                    val r = apiCall { api.partyPay(p.partyId, PartyPayRequest(p.amount, p.note)) }
                    handleSend(action, r, { it.ok }, { it.error })
                }
                KIND_RETURN -> {
                    val p = decode<ReturnPayload>(action) ?: return failDamaged(action)
                    val r = apiCall { api.createReturn(ReturnRequest(p.billId, p.items, p.refundMode, p.reason, p.force)) }
                    handleSend(action, r, { it.ok }, { it.error })
                }
                KIND_EMI_CREATE -> {
                    val p = decode<EmiCreatePayload>(action) ?: return failDamaged(action)
                    val r = apiCall { api.createEmi(EmiCreateRequest(p.billId, p.months)) }
                    handleSend(action, r, { it.ok }, { it.error })
                }
                KIND_EMI_PAY -> {
                    val p = decode<EmiPayPayload>(action) ?: return failDamaged(action)
                    val r = apiCall { api.emiPay(p.planId, EmiPayRequest(p.amount)) }
                    handleSend(action, r, { it.ok }, { it.error })
                }
                KIND_SUPPLIER_ORDER_CREATE -> {
                    val p = decode<SupplierOrderPayload>(action) ?: return failDamaged(action)
                    val r = apiCall { api.createSupplierOrder(SupplierOrderRequest(p.supplierName, p.supplierPhone, p.items, p.note)) }
                    handleSend(action, r, { it.ok }, { it.error })
                }
                KIND_SUPPLIER_ORDER_SENT -> {
                    val p = decode<SupplierSentPayload>(action) ?: return failDamaged(action)
                    val r = apiCall { api.supplierOrderSent(p.orderId, SupplierSentRequest(true)) }
                    handleSend(action, r, { it.ok }, { it.error })
                }
                KIND_DAY_CLOSE -> {
                    val p = decode<DayClosePayload>(action) ?: return failDamaged(action)
                    val r = apiCall { api.saveDayClose(DayCloseRequest(p.day, p.countedCash, p.note)) }
                    handleSend(action, r, { it.ok }, { it.error })
                }
                else -> {
                    db.pendingActionDao().mark(action.clientRef, QueueState.FAILED.name, "Unknown saved entry")
                    false
                }
            }
        } catch (_: Exception) {
            db.pendingActionDao().mark(action.clientRef, QueueState.PENDING.name, null)
            false
        }
        if (ok == true) refreshCachesFor(action.kind, action.shopId)
        return ok == true
    }

    private suspend fun failDamaged(action: PendingActionEntity): Boolean {
        db.pendingActionDao().mark(action.clientRef, QueueState.FAILED.name, "Saved entry data is damaged")
        return false
    }

    private suspend fun <T> handleSend(action: PendingActionEntity, r: ApiResult<T>, okOf: (T) -> Boolean, errOf: (T) -> String?): Boolean {
        return when (r) {
            is ApiResult.Ok -> {
                if (okOf(r.value)) {
                    db.pendingActionDao().delete(action.clientRef)
                    true
                } else {
                    db.pendingActionDao().mark(action.clientRef, QueueState.FAILED.name, errOf(r.value) ?: "Request failed")
                    false
                }
            }
            is ApiResult.Err -> {
                if (r.network) db.pendingActionDao().mark(action.clientRef, QueueState.PENDING.name, null)
                else db.pendingActionDao().mark(action.clientRef, QueueState.FAILED.name, r.message)
                false
            }
        }
    }

    private suspend fun checkGuard(action: PendingActionEntity): Guard {
        val since = action.createdAt - 300_000
        return try {
            when (action.kind) {
                KIND_EXPENSE_CREATE -> {
                    val p = decode<ExpensePayload>(action) ?: return Guard.NOT_APPLIED
                    val r = expenses("all")
                    if (r !is ApiResult.Ok) return Guard.UNKNOWN
                    val found = r.value.expenses.any { e ->
                        close(e.amount, p.amount) && e.category == p.category &&
                            (e.note ?: "") == (p.note ?: "") && dayKeyIst(e.at) == p.day && e.createdAt >= since
                    }
                    if (found) Guard.APPLIED else Guard.NOT_APPLIED
                }
                KIND_EXPENSE_UPDATE -> {
                    val p = decode<ExpensePayload>(action) ?: return Guard.NOT_APPLIED
                    val r = expenses("all")
                    if (r !is ApiResult.Ok) return Guard.UNKNOWN
                    val e = r.value.expenses.firstOrNull { it.id == p.id } ?: return Guard.NOT_APPLIED
                    val same = close(e.amount, p.amount) && e.category == p.category &&
                        (e.note ?: "") == (p.note ?: "") && dayKeyIst(e.at) == p.day
                    if (same) Guard.APPLIED else Guard.NOT_APPLIED
                }
                KIND_EXPENSE_DELETE -> {
                    val p = decode<ExpensePayload>(action) ?: return Guard.NOT_APPLIED
                    val r = expenses("all")
                    if (r !is ApiResult.Ok) return Guard.UNKNOWN
                    if (r.value.expenses.none { it.id == p.id }) Guard.APPLIED else Guard.NOT_APPLIED
                }
                KIND_PURCHASE -> {
                    val p = decode<PurchasePayload>(action) ?: return Guard.NOT_APPLIED
                    val r = purchases()
                    if (r !is ApiResult.Ok) return Guard.UNKNOWN
                    val found = r.value.rows.any { row ->
                        row.name == p.itemName && row.delta == p.qty &&
                            close(row.buyPrice ?: 0.0, p.buyPrice ?: 0.0) &&
                            (row.supplier ?: "") == (p.supplierName ?: "") && row.at >= since
                    }
                    if (found) Guard.APPLIED else Guard.NOT_APPLIED
                }
                KIND_PARTY_PAY -> {
                    val p = decode<PartyPayPayload>(action) ?: return Guard.NOT_APPLIED
                    val r = partyDetail(p.partyId)
                    if (r !is ApiResult.Ok) return Guard.UNKNOWN
                    val found = r.value.ledger.any { e ->
                        e.amount < 0 && close(-e.amount, p.amount) && (e.note ?: "") == (p.note ?: "") && e.at >= since
                    }
                    if (found) Guard.APPLIED else Guard.NOT_APPLIED
                }
                KIND_RETURN -> {
                    val p = decode<ReturnPayload>(action) ?: return Guard.NOT_APPLIED
                    val r = returns()
                    if (r !is ApiResult.Ok) return Guard.UNKNOWN
                    val found = r.value.returns.any { ret ->
                        ret.billId == p.billId && close(ret.amount, p.expectedAmount) && ret.createdAt >= since
                    }
                    if (found) Guard.APPLIED else Guard.NOT_APPLIED
                }
                KIND_EMI_PAY -> {
                    val p = decode<EmiPayPayload>(action) ?: return Guard.NOT_APPLIED
                    val r = emiPlans()
                    if (r !is ApiResult.Ok) return Guard.UNKNOWN
                    val plan = r.value.plans.firstOrNull { it.id == p.planId } ?: return Guard.NOT_APPLIED
                    if (plan.paid >= p.paidBefore + p.effectiveAmount - 0.001) Guard.APPLIED else Guard.NOT_APPLIED
                }
                KIND_SUPPLIER_ORDER_CREATE -> {
                    val p = decode<SupplierOrderPayload>(action) ?: return Guard.NOT_APPLIED
                    val r = supplierOrders()
                    if (r !is ApiResult.Ok) return Guard.UNKNOWN
                    val found = r.value.orders.any { o ->
                        o.supplierName == p.supplierName && sameOrderItems(o.itemsJson, p.items) && o.createdAt >= since
                    }
                    if (found) Guard.APPLIED else Guard.NOT_APPLIED
                }
                else -> Guard.NOT_APPLIED
            }
        } catch (_: Exception) {
            Guard.UNKNOWN
        }
    }

    private suspend fun refreshCachesFor(kind: String, shopId: Long) {
        when (kind) {
            KIND_PURCHASE -> { refreshItems(shopId); refreshParties(shopId); refreshDashboard(shopId) }
            KIND_PARTY_PAY -> { refreshParties(shopId); refreshDashboard(shopId) }
            KIND_RETURN -> { refreshItems(shopId); refreshParties(shopId); refreshBills(shopId); refreshDashboard(shopId) }
            KIND_EMI_CREATE, KIND_EMI_PAY -> { refreshBills(shopId); refreshParties(shopId); refreshDashboard(shopId) }
            KIND_EXPENSE_CREATE, KIND_EXPENSE_UPDATE, KIND_EXPENSE_DELETE, KIND_DAY_CLOSE -> refreshDashboard(shopId)
            else -> { }
        }
    }

    private fun close(a: Double, b: Double): Boolean = kotlin.math.abs(a - b) < 0.005

    private fun sameOrderItems(itemsJson: String, items: List<SupplierOrderItemDto>): Boolean {
        val parsed = try {
            dokanlyJson.decodeFromString<List<SupplierOrderItemDto>>(itemsJson)
        } catch (_: Exception) {
            return false
        }
        val norm = { list: List<SupplierOrderItemDto> -> list.map { it.name.trim().lowercase() to it.qty }.sortedBy { it.first } }
        return norm(parsed) == norm(items)
    }

    private inline fun <reified T> decode(action: PendingActionEntity): T? = try {
        dokanlyJson.decodeFromString<T>(action.payloadJson)
    } catch (_: Exception) {
        null
    }

    suspend fun refreshAll(shopId: Long) {
        refreshDashboard(shopId)
        refreshItems(shopId)
        refreshParties(shopId)
        refreshBills(shopId)
        refreshOrders(shopId)
    }

    private fun ItemDto.toEntity(shopId: Long): ItemEntity = ItemEntity(
        id = id,
        shopId = shopId,
        name = name,
        category = category,
        sellPrice = sellPrice,
        buyPrice = buyPrice,
        mrp = mrp,
        stock = stock,
        effectiveStock = effStock,
        lowStock = lowStock,
        barcode = barcode,
        active = active,
        photoId = photos.firstOrNull(),
        vcount = vcount,
        preorderOn = isPreorder,
        variantsJson = dokanlyJson.encodeToString(variants),
        updatedAt = System.currentTimeMillis(),
        hsn = hsn
    )
}

data class VariantInput(
    val id: Long? = null,
    val name: String,
    val price: Double,
    val mrp: Double? = null,
    val buyPrice: Double? = null,
    val stock: Int = 0,
    val barcode: String = ""
)

// ---------------- Phase 2 offline-queue payloads ----------------

const val KIND_EXPENSE_CREATE = "expense_create"
const val KIND_EXPENSE_UPDATE = "expense_update"
const val KIND_EXPENSE_DELETE = "expense_delete"
const val KIND_PURCHASE = "purchase"
const val KIND_PARTY_PAY = "party_pay"
const val KIND_RETURN = "return"
const val KIND_EMI_CREATE = "emi_create"
const val KIND_EMI_PAY = "emi_pay"
const val KIND_SUPPLIER_ORDER_CREATE = "supplier_order_create"
const val KIND_SUPPLIER_ORDER_SENT = "supplier_order_sent"
const val KIND_DAY_CLOSE = "day_close"

private val GUARDED_KINDS = setOf(
    KIND_EXPENSE_CREATE, KIND_EXPENSE_UPDATE, KIND_EXPENSE_DELETE, KIND_PURCHASE,
    KIND_PARTY_PAY, KIND_RETURN, KIND_EMI_PAY, KIND_SUPPLIER_ORDER_CREATE
)

@Serializable
data class ExpensePayload(val id: Long? = null, val amount: Double, val category: String, val note: String? = null, val day: String)

@Serializable
data class PurchasePayload(
    val itemName: String,
    val productId: Long,
    val variantId: Long? = null,
    val qty: Int,
    val buyPrice: Double? = null,
    val supplierName: String? = null,
    val supplierPhone: String? = null,
    val unpaid: Double? = null,
    val note: String? = null
)

@Serializable
data class PartyPayPayload(val partyId: Long, val partyName: String, val amount: Double, val note: String? = null)

@Serializable
data class ReturnPayload(
    val billId: Long,
    val items: List<ReturnItemRequest>,
    val refundMode: String,
    val reason: String? = null,
    val force: Boolean? = null,
    val expectedAmount: Double
)

@Serializable
data class EmiCreatePayload(val billId: Long, val months: Int)

@Serializable
data class EmiPayPayload(val planId: Long, val amount: Double? = null, val paidBefore: Double, val effectiveAmount: Double)

@Serializable
data class SupplierOrderPayload(
    val supplierName: String,
    val supplierPhone: String? = null,
    val items: List<SupplierOrderItemDto>,
    val note: String? = null
)

@Serializable
data class SupplierSentPayload(val orderId: Long)

@Serializable
data class DayClosePayload(val day: String, val countedCash: Double, val note: String? = null)

/** yyyy-MM-dd in IST — the server's business day. */
fun dayKeyIst(epochMs: Long): String {
    val fmt = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.ENGLISH)
    fmt.timeZone = java.util.TimeZone.getTimeZone("Asia/Kolkata")
    return fmt.format(java.util.Date(epochMs))
}

fun todayKeyIst(): String = dayKeyIst(System.currentTimeMillis())

fun yesterdayKeyIst(): String = dayKeyIst(System.currentTimeMillis() - 86400_000L)
