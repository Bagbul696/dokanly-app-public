package com.bagbulshops.app.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.bagbulshops.app.data.api.AccountingResponse
import com.bagbulshops.app.data.api.AgeingResponse
import com.bagbulshops.app.data.api.ApiResult
import com.bagbulshops.app.data.api.CashCountRequest
import com.bagbulshops.app.data.api.ChartsResponse
import com.bagbulshops.app.data.api.DayCloseRequest
import com.bagbulshops.app.data.api.DayCloseResponse
import com.bagbulshops.app.data.api.DeadStockResponse
import com.bagbulshops.app.data.api.EmiPlanDto
import com.bagbulshops.app.data.api.EmiResponse
import com.bagbulshops.app.data.api.ExpenseDto
import com.bagbulshops.app.data.api.ExpenseRequest
import com.bagbulshops.app.data.api.ExpensesResponse
import com.bagbulshops.app.data.api.GstResponse
import com.bagbulshops.app.data.api.LedgerResponse
import com.bagbulshops.app.data.api.MoneyResponse
import com.bagbulshops.app.data.api.PeakResponse
import com.bagbulshops.app.data.api.ProductProfitResponse
import com.bagbulshops.app.data.api.PurchasesResponse
import com.bagbulshops.app.data.api.ReportsResponse
import com.bagbulshops.app.data.api.RestockDraftRequest
import com.bagbulshops.app.data.api.ReturnsResponse
import com.bagbulshops.app.data.api.SupplierOrderRequest
import com.bagbulshops.app.data.api.SupplierOrdersResponse
import com.bagbulshops.app.data.repo.PurchasePayload
import com.bagbulshops.app.data.repo.ReturnPayload
import com.bagbulshops.app.data.repo.ShopRepository
import com.bagbulshops.app.data.repo.todayKeyIst
import com.bagbulshops.app.data.repo.yesterdayKeyIst
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** One screen's data: keeps the last good payload so offline still shows it. */
data class LoadState<T>(
    val data: T? = null,
    val loading: Boolean = false,
    val error: String? = null,
    val offline: Boolean = false
)

class Phase2ViewModel(app: Application) : AndroidViewModel(app) {
    val repo = ShopRepository(app)

    private val _money = MutableStateFlow(LoadState<MoneyResponse>())
    val money: StateFlow<LoadState<MoneyResponse>> = _money.asStateFlow()
    var moneyRange: String = "today"
        private set

    private val _expenses = MutableStateFlow(LoadState<ExpensesResponse>())
    val expenses: StateFlow<LoadState<ExpensesResponse>> = _expenses.asStateFlow()
    var expensesRange: String = "today"
        private set

    private val _dayClose = MutableStateFlow(LoadState<DayCloseResponse>())
    val dayClose: StateFlow<LoadState<DayCloseResponse>> = _dayClose.asStateFlow()
    var dayCloseDay: String = todayKeyIst()
        private set

    private val _purchases = MutableStateFlow(LoadState<PurchasesResponse>())
    val purchases: StateFlow<LoadState<PurchasesResponse>> = _purchases.asStateFlow()

    private val _supplierOrders = MutableStateFlow(LoadState<SupplierOrdersResponse>())
    val supplierOrders: StateFlow<LoadState<SupplierOrdersResponse>> = _supplierOrders.asStateFlow()

    private val _reports = MutableStateFlow(LoadState<ReportsResponse>())
    val reports: StateFlow<LoadState<ReportsResponse>> = _reports.asStateFlow()
    var reportsRange: String = "today"
        private set
    var reportsFrom: String? = null
        private set
    var reportsTo: String? = null
        private set

    private val _charts = MutableStateFlow(LoadState<ChartsResponse>())
    val charts: StateFlow<LoadState<ChartsResponse>> = _charts.asStateFlow()
    var chartDays: Int = 7
        private set

    private val _productProfit = MutableStateFlow(LoadState<ProductProfitResponse>())
    val productProfit: StateFlow<LoadState<ProductProfitResponse>> = _productProfit.asStateFlow()

    private val _peak = MutableStateFlow(LoadState<PeakResponse>())
    val peak: StateFlow<LoadState<PeakResponse>> = _peak.asStateFlow()

    private val _deadstock = MutableStateFlow(LoadState<DeadStockResponse>())
    val deadstock: StateFlow<LoadState<DeadStockResponse>> = _deadstock.asStateFlow()
    var deadstockDays: Int = 30
        private set

    private val _ageing = MutableStateFlow(LoadState<AgeingResponse>())
    val ageing: StateFlow<LoadState<AgeingResponse>> = _ageing.asStateFlow()

    private val _gst = MutableStateFlow(LoadState<GstResponse>())
    val gst: StateFlow<LoadState<GstResponse>> = _gst.asStateFlow()
    var gstRange: String = "month"
        private set

    private val _accounting = MutableStateFlow(LoadState<AccountingResponse>())
    val accounting: StateFlow<LoadState<AccountingResponse>> = _accounting.asStateFlow()
    var accountingRange: String = "month"
        private set

    private val _caExport = MutableStateFlow(LoadState<AccountingResponse>())
    val caExport: StateFlow<LoadState<AccountingResponse>> = _caExport.asStateFlow()

    private val _ledger = MutableStateFlow(LoadState<LedgerResponse>())
    val ledger: StateFlow<LoadState<LedgerResponse>> = _ledger.asStateFlow()
    var ledgerAccount: String? = null
        private set

    private val _returns = MutableStateFlow(LoadState<ReturnsResponse>())
    val returns: StateFlow<LoadState<ReturnsResponse>> = _returns.asStateFlow()

    private val _emiPlans = MutableStateFlow(LoadState<EmiResponse>())
    val emiPlans: StateFlow<LoadState<EmiResponse>> = _emiPlans.asStateFlow()

    private fun <T> MutableStateFlow<LoadState<T>>.applyResult(r: ApiResult<T>) {
        when (r) {
            is ApiResult.Ok -> value = LoadState(data = r.value, loading = false, error = null, offline = false)
            is ApiResult.Err -> update { s ->
                if (s.data != null) s.copy(loading = false, offline = r.network, error = if (r.network) null else r.message)
                else LoadState(data = null, loading = false, error = r.message, offline = r.network)
            }
        }
    }

    // ---------- loads ----------
    fun loadMoney(range: String = moneyRange) {
        moneyRange = range
        viewModelScope.launch {
            _money.update { it.copy(loading = true) }
            _money.applyResult(repo.money(range))
        }
    }

    fun loadExpenses(range: String = expensesRange) {
        expensesRange = range
        viewModelScope.launch {
            _expenses.update { it.copy(loading = true) }
            _expenses.applyResult(repo.expenses(range))
        }
    }

    fun loadDayClose(day: String = dayCloseDay) {
        dayCloseDay = day
        viewModelScope.launch {
            _dayClose.update { it.copy(loading = true) }
            _dayClose.applyResult(repo.dayClose(day))
        }
    }

    fun loadPurchases() {
        viewModelScope.launch {
            _purchases.update { it.copy(loading = true) }
            _purchases.applyResult(repo.purchases())
        }
    }

    fun loadSupplierOrders() {
        viewModelScope.launch {
            _supplierOrders.update { it.copy(loading = true) }
            _supplierOrders.applyResult(repo.supplierOrders())
        }
    }

    fun loadReports(range: String = reportsRange, from: String? = reportsFrom, to: String? = reportsTo) {
        reportsRange = range
        reportsFrom = from
        reportsTo = to
        viewModelScope.launch {
            _reports.update { it.copy(loading = true) }
            _reports.applyResult(repo.reports(range, from, to))
        }
        loadProductProfitAndPeak()
    }

    fun loadCharts(days: Int = chartDays) {
        chartDays = days
        viewModelScope.launch {
            _charts.update { it.copy(loading = true) }
            _charts.applyResult(repo.charts(days))
        }
    }

    /** product-profit and peak use historyRange on the server, which has no "yesterday" — map it to a custom day. */
    private fun historyArgs(): Triple<String, String?, String?> = when (reportsRange) {
        "yesterday" -> Triple("custom", yesterdayKeyIst(), yesterdayKeyIst())
        "custom" -> Triple("custom", reportsFrom, reportsTo)
        else -> Triple(reportsRange, null, null)
    }

    fun loadProductProfitAndPeak() {
        val (range, from, to) = historyArgs()
        viewModelScope.launch {
            _productProfit.update { it.copy(loading = true) }
            _productProfit.applyResult(repo.productProfit(range, from, to))
        }
        viewModelScope.launch {
            _peak.update { it.copy(loading = true) }
            _peak.applyResult(repo.peak(range, from, to))
        }
    }

    fun loadDeadstock(days: Int = deadstockDays) {
        deadstockDays = days
        viewModelScope.launch {
            _deadstock.update { it.copy(loading = true) }
            _deadstock.applyResult(repo.deadstock(days))
        }
    }

    // ---------- Store features (v3.5.0) ----------
    private val _combos = MutableStateFlow(LoadState<com.bagbulshops.app.data.api.CombosResponse>())
    val combos: StateFlow<LoadState<com.bagbulshops.app.data.api.CombosResponse>> = _combos.asStateFlow()

    private val _salesEvents = MutableStateFlow(LoadState<com.bagbulshops.app.data.api.SalesEventsResponse>())
    val salesEvents: StateFlow<LoadState<com.bagbulshops.app.data.api.SalesEventsResponse>> = _salesEvents.asStateFlow()

    private val _abandonedCarts = MutableStateFlow(LoadState<com.bagbulshops.app.data.api.AbandonedCartsResponse>())
    val abandonedCarts: StateFlow<LoadState<com.bagbulshops.app.data.api.AbandonedCartsResponse>> = _abandonedCarts.asStateFlow()

    private val _referrals = MutableStateFlow(LoadState<com.bagbulshops.app.data.api.ReferralsResponse>())
    val referrals: StateFlow<LoadState<com.bagbulshops.app.data.api.ReferralsResponse>> = _referrals.asStateFlow()

    fun loadCombos() {
        viewModelScope.launch {
            _combos.update { it.copy(loading = true) }
            _combos.applyResult(repo.combos())
        }
    }

    fun loadSalesEvents() {
        viewModelScope.launch {
            _salesEvents.update { it.copy(loading = true) }
            _salesEvents.applyResult(repo.salesEvents())
        }
    }

    fun loadAbandonedCarts() {
        viewModelScope.launch {
            _abandonedCarts.update { it.copy(loading = true) }
            _abandonedCarts.applyResult(repo.abandonedCarts())
        }
    }

    fun loadReferrals() {
        viewModelScope.launch {
            _referrals.update { it.copy(loading = true) }
            _referrals.applyResult(repo.referrals())
        }
    }

    fun createCombo(req: com.bagbulshops.app.data.api.ComboCreateRequest, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.createCombo(req)) {
                is ApiResult.Ok -> { loadCombos(); onDone(null) }
                is ApiResult.Err -> onDone(r.message)
            }
        }
    }

    fun deleteCombo(id: Long, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.deleteCombo(id)) {
                is ApiResult.Ok -> { loadCombos(); onDone(null) }
                is ApiResult.Err -> onDone(r.message)
            }
        }
    }

    fun createSalesEvent(req: com.bagbulshops.app.data.api.SalesEventCreateRequest, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.createSalesEvent(req)) {
                is ApiResult.Ok -> { loadSalesEvents(); onDone(null) }
                is ApiResult.Err -> onDone(r.message)
            }
        }
    }

    fun deleteSalesEvent(id: Long, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.deleteSalesEvent(id)) {
                is ApiResult.Ok -> { loadSalesEvents(); onDone(null) }
                is ApiResult.Err -> onDone(r.message)
            }
        }
    }

    /** One-tap dead-stock clearance: puts the item on a 14-day storefront sale. */
    fun deadstockDiscount(productId: Long, pct: Int, onDone: (String?, Double) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.deadstockDiscount(productId, pct)) {
                is ApiResult.Ok -> { loadDeadstock(); onDone(null, r.value.pct) }
                is ApiResult.Err -> onDone(r.message, 0.0)
            }
        }
    }

    fun loadAgeing() {
        viewModelScope.launch {
            _ageing.update { it.copy(loading = true) }
            _ageing.applyResult(repo.ageing())
        }
    }

    fun loadGst(range: String = gstRange) {
        gstRange = range
        viewModelScope.launch {
            _gst.update { it.copy(loading = true) }
            _gst.applyResult(repo.gst(range))
        }
    }

    fun loadAccounting(range: String = accountingRange) {
        accountingRange = range
        viewModelScope.launch {
            _accounting.update { it.copy(loading = true) }
            _accounting.applyResult(repo.accounting(range))
        }
        viewModelScope.launch {
            _caExport.update { it.copy(loading = true) }
            _caExport.applyResult(repo.caExport(range))
        }
    }

    fun loadLedger(account: String) {
        ledgerAccount = account
        viewModelScope.launch {
            _ledger.update { it.copy(loading = true) }
            _ledger.applyResult(repo.ledger(account))
        }
    }

    fun loadReturns() {
        viewModelScope.launch {
            _returns.update { it.copy(loading = true) }
            _returns.applyResult(repo.returns())
        }
    }

    fun loadEmiPlans() {
        viewModelScope.launch {
            _emiPlans.update { it.copy(loading = true) }
            _emiPlans.applyResult(repo.emiPlans())
        }
    }

    // ---------- actions ----------
    fun saveExpense(shopId: Long, editId: Long?, req: ExpenseRequest, onDone: (ShopRepository.WriteOutcome) -> Unit) {
        viewModelScope.launch {
            val r = repo.saveExpense(shopId, editId, req)
            if (r is ShopRepository.WriteOutcome.Saved) { loadExpenses(); loadMoney() }
            onDone(r)
        }
    }

    fun deleteExpense(shopId: Long, expense: ExpenseDto, onDone: (ShopRepository.WriteOutcome) -> Unit) {
        viewModelScope.launch {
            val r = repo.deleteExpense(shopId, expense)
            if (r is ShopRepository.WriteOutcome.Saved) { loadExpenses(); loadMoney() }
            onDone(r)
        }
    }

    fun saveDayClose(shopId: Long, req: DayCloseRequest, cashNotes: Map<String, Int>?, onDone: (String, Boolean) -> Unit) {
        viewModelScope.launch {
            when (val r = repo.saveDayClose(shopId, req)) {
                is ShopRepository.DayCloseOutcome.Saved -> {
                    loadDayClose(req.day)
                    loadMoney()
                    if (cashNotes != null && cashNotes.values.any { it > 0 }) {
                        when (val c = repo.cashCount(CashCountRequest(cashNotes, req.day))) {
                            is ApiResult.Ok -> onDone("Day closed. Cash count saved.", true)
                            is ApiResult.Err -> onDone("Day closed. ${c.message}", true)
                        }
                    } else {
                        onDone("Day closed", true)
                    }
                }
                is ShopRepository.DayCloseOutcome.Queued -> onDone("Saved on phone — will sync when internet is back", true)
                is ShopRepository.DayCloseOutcome.Failed -> onDone(r.message, false)
            }
        }
    }

    fun partyPay(shopId: Long, partyId: Long, partyName: String, amount: Double, note: String?, onDone: (ShopRepository.WriteOutcome) -> Unit) {
        viewModelScope.launch {
            val r = repo.partyPayQueued(shopId, partyId, partyName, amount, note)
            if (r is ShopRepository.WriteOutcome.Saved) loadMoney()
            onDone(r)
        }
    }

    fun purchaseAll(shopId: Long, lines: List<PurchasePayload>, onDone: (ShopRepository.WriteOutcome) -> Unit) {
        viewModelScope.launch {
            val r = repo.purchaseAll(shopId, lines)
            if (r is ShopRepository.WriteOutcome.Saved) loadPurchases()
            onDone(r)
        }
    }

    fun createSupplierOrder(shopId: Long, req: SupplierOrderRequest, onDone: (ShopRepository.SupplierOrderOutcome) -> Unit) {
        viewModelScope.launch {
            val r = repo.createSupplierOrder(shopId, req)
            loadSupplierOrders()
            onDone(r)
        }
    }

    fun restockDraft(req: RestockDraftRequest, onDone: (ShopRepository.SupplierOrderOutcome) -> Unit) {
        viewModelScope.launch {
            val r = repo.restockDraft(req)
            loadSupplierOrders()
            onDone(r)
        }
    }

    fun supplierOrderSent(shopId: Long, orderId: Long, onDone: (ShopRepository.WriteOutcome) -> Unit) {
        viewModelScope.launch {
            val r = repo.supplierOrderSent(shopId, orderId)
            if (r is ShopRepository.WriteOutcome.Saved) loadSupplierOrders()
            onDone(r)
        }
    }

    fun createReturn(shopId: Long, payload: ReturnPayload, onDone: (ShopRepository.WriteOutcome) -> Unit) {
        viewModelScope.launch {
            val r = repo.createReturn(shopId, payload)
            if (r is ShopRepository.WriteOutcome.Saved) loadReturns()
            onDone(r)
        }
    }

    fun emiCreate(shopId: Long, billId: Long, months: Int, onDone: (ShopRepository.WriteOutcome) -> Unit) {
        viewModelScope.launch {
            val r = repo.emiCreate(shopId, billId, months)
            if (r is ShopRepository.WriteOutcome.Saved) loadEmiPlans()
            onDone(r)
        }
    }

    fun emiPay(shopId: Long, plan: EmiPlanDto, amount: Double?, onDone: (ShopRepository.WriteOutcome) -> Unit) {
        viewModelScope.launch {
            val r = repo.emiPay(shopId, plan, amount)
            if (r is ShopRepository.WriteOutcome.Saved) loadEmiPlans()
            onDone(r)
        }
    }
}
