package com.bagbulshops.app.ui

import android.app.Application
import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.bagbulshops.app.data.api.ApiResult
import com.bagbulshops.app.data.api.DashboardResponse
import com.bagbulshops.app.data.api.MeResponse
import com.bagbulshops.app.data.api.OrderDto
import com.bagbulshops.app.data.local.BillEntity
import com.bagbulshops.app.data.local.ItemEntity
import com.bagbulshops.app.data.local.PartyEntity
import com.bagbulshops.app.data.local.PendingActionEntity
import com.bagbulshops.app.data.local.PendingBillEntity
import com.bagbulshops.app.data.repo.ShopRepository
import com.bagbulshops.app.work.WorkScheduler
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

sealed class Screen {
    data object Login : Screen()
    data object Signup : Screen()
    data object Home : Screen()
    data object Bills : Screen()
    data object Tools : Screen()
    data object Khata : Screen()
    data object More : Screen()
    /** New Bill with Item · Calc · Scan inside (v3.4.0). calcMode=true opens on the Calc tab. */
    data class NewBill(val calcMode: Boolean = false) : Screen()
    data object CalcBill : Screen()
    data object Items : Screen()
    data class ItemEdit(val itemId: Long) : Screen()
    data class BillDetail(val billId: Long) : Screen()
    data class PartyDetail(val partyId: Long) : Screen()
    data object Orders : Screen()
    data class OrderDetail(val orderId: Long) : Screen()
    data object LowStock : Screen()
    data object StockInOut : Screen()
    data object Labels : Screen()
    data object Settings : Screen()
    data object PrinterSettings : Screen()
    data object Help : Screen()
    data object About : Screen()
    // Phase 2
    data object Money : Screen()
    data object CashBook : Screen()
    data class PaymentEntry(val outgoing: Boolean) : Screen()
    data object Expenses : Screen()
    data object DayClose : Screen()
    data object PurchaseNew : Screen()
    data object Purchases : Screen()
    data object SupplierOrders : Screen()
    /** section: "", "stock", "profit", "sales" — Home GST tiles land on the right part. */
    data class Reports(val section: String = "") : Screen()
    /** section: "", "einvoice", "eway", "gstr1", "gstr3b", "hsn". */
    data class GstReport(val section: String = "") : Screen()
    /** section: "", "daybook", "pl", "export", "ledger". */
    data class CaReports(val section: String = "") : Screen()
    data object DeadStock : Screen()
    data object Ageing : Screen()
    data object Returns : Screen()
    data object ReturnPickBill : Screen()
    data class ReturnNew(val billId: Long) : Screen()
    data object EmiList : Screen()
    data class EmiCreate(val billId: Long) : Screen()
    data object PendingSync : Screen()
    data object KhataSuppliers : Screen()
    // Payment gateway (v3.3.0)
    data class CollectPayment(val billId: Long?, val orderId: Long?) : Screen()
    data object PaymentsHistory : Screen()
    // Home completion (v3.4.0)
    data object Bcoin : Screen()
    data class Coupons(val openCreate: Boolean = false) : Screen()
    data object AiTools : Screen()
    data object Users : Screen()
    data object Quotations : Screen()
    data object QuotationNew : Screen()
    data class QuotationDetail(val quotationId: Long) : Screen()
    data object OnlineStore : Screen()
    // Store features (v3.5.0)
    data object Poster : Screen()
    data object Combos : Screen()
    data object Sales : Screen()
    data object AbandonedCarts : Screen()
    data object Referrals : Screen()
}

@OptIn(ExperimentalCoroutinesApi::class)
class AppViewModel(app: Application) : AndroidViewModel(app) {
    val repo = ShopRepository(app)

    private val _screenStack = MutableStateFlow<List<Screen>>(listOf(Screen.Login))
    val screenStack: StateFlow<List<Screen>> = _screenStack.asStateFlow()
    val screen: StateFlow<Screen> = _screenStack.map { it.last() }.stateIn(viewModelScope, SharingStarted.Eagerly, Screen.Login)

    private val _message = MutableStateFlow<String?>(null)
    val message: StateFlow<String?> = _message.asStateFlow()

    private val _busy = MutableStateFlow(false)
    val busy: StateFlow<Boolean> = _busy.asStateFlow()

    private val _online = MutableStateFlow(isOnline(app))
    val online: StateFlow<Boolean> = _online.asStateFlow()

    val me: StateFlow<MeResponse?> = repo.cachedMe().stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), null)

    private val shopIdFlow = me.map { it?.shop?.id ?: 0L }

    val dashboard: StateFlow<DashboardResponse?> = shopIdFlow.flatMapLatest { id ->
        if (id == 0L) flowOf(null) else repo.cachedDashboard(id)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), null)

    val items: StateFlow<List<ItemEntity>> = shopIdFlow.flatMapLatest { id ->
        if (id == 0L) flowOf(emptyList()) else repo.items(id)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val parties: StateFlow<List<PartyEntity>> = shopIdFlow.flatMapLatest { id ->
        if (id == 0L) flowOf(emptyList()) else repo.parties(id)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val bills: StateFlow<List<BillEntity>> = shopIdFlow.flatMapLatest { id ->
        if (id == 0L) flowOf(emptyList()) else repo.bills(id)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val pendingBills: StateFlow<List<PendingBillEntity>> = shopIdFlow.flatMapLatest { id ->
        if (id == 0L) flowOf(emptyList()) else repo.pendingBills(id)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val pendingActions: StateFlow<List<PendingActionEntity>> = shopIdFlow.flatMapLatest { id ->
        if (id == 0L) flowOf(emptyList()) else repo.pendingActions(id)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val orders: StateFlow<List<OrderDto>> = shopIdFlow.flatMapLatest { id ->
        if (id == 0L) flowOf(emptyList()) else repo.orders(id)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val shopId: Long get() = me.value?.shop?.id ?: 0L
    val newOrderCount: Int get() = orders.value.count { it.status == "placed" }

    init {
        loadAuthConfig()
        viewModelScope.launch {
            if (repo.hasSession()) {
                _screenStack.value = listOf(Screen.Home)
                refreshAll(showErrors = false)
            }
        }
    }

    fun navigate(to: Screen) {
        _screenStack.value = _screenStack.value + to
    }

    fun switchTab(to: Screen) {
        _screenStack.value = listOf(to)
    }

    fun back(): Boolean {
        val stack = _screenStack.value
        if (stack.size <= 1) return false
        _screenStack.value = stack.dropLast(1)
        return true
    }

    fun replaceTop(to: Screen) {
        _screenStack.value = _screenStack.value.dropLast(1) + to
    }

    fun showMessage(msg: String) { _message.value = msg }
    fun clearMessage() { _message.value = null }

    fun checkOnline() { _online.value = isOnline(getApplication()) }

    fun login(identifier: String, password: String, onDone: (Boolean) -> Unit) {
        viewModelScope.launch {
            _busy.value = true
            when (val r = repo.login(identifier, password)) {
                is ApiResult.Ok -> {
                    _screenStack.value = listOf(Screen.Home)
                    WorkScheduler.schedule(getApplication())
                    refreshAll(showErrors = false)
                    onDone(true)
                }
                is ApiResult.Err -> { showMessage(r.message); onDone(false) }
            }
            _busy.value = false
        }
    }

    private val _googleClientId = MutableStateFlow("")
    val googleClientId: StateFlow<String> = _googleClientId.asStateFlow()

    fun loadAuthConfig() {
        viewModelScope.launch {
            when (val r = repo.authConfig()) {
                is ApiResult.Ok -> _googleClientId.value = r.value.googleClientId
                is ApiResult.Err -> { /* Google button stays hidden until config loads */ }
            }
        }
    }

    fun signup(request: com.bagbulshops.app.data.api.SignupRequest, onDone: (Boolean) -> Unit) {
        viewModelScope.launch {
            _busy.value = true
            when (val r = repo.signup(request)) {
                is ApiResult.Ok -> {
                    _screenStack.value = listOf(Screen.Home)
                    WorkScheduler.schedule(getApplication())
                    refreshAll(showErrors = false)
                    showMessage("Welcome to Dokanly — your shop is ready")
                    onDone(true)
                }
                is ApiResult.Err -> { showMessage(r.message); onDone(false) }
            }
            _busy.value = false
        }
    }

    fun loginWithGoogle(idToken: String, onDone: (Boolean) -> Unit) {
        viewModelScope.launch {
            _busy.value = true
            when (val r = repo.loginGoogle(idToken)) {
                is ApiResult.Ok -> {
                    _screenStack.value = listOf(Screen.Home)
                    WorkScheduler.schedule(getApplication())
                    refreshAll(showErrors = false)
                    onDone(true)
                }
                is ApiResult.Err -> { showMessage(r.message); onDone(false) }
            }
            _busy.value = false
        }
    }

    fun setAccountEmail(email: String, currentPassword: String, onDone: (Boolean) -> Unit) {
        viewModelScope.launch {
            _busy.value = true
            when (val r = repo.setAccountEmail(email, currentPassword)) {
                is ApiResult.Ok -> { showMessage("Login email saved"); refreshAll(showErrors = false); onDone(true) }
                is ApiResult.Err -> { showMessage(r.message); onDone(false) }
            }
            _busy.value = false
        }
    }

    fun linkGoogle(idToken: String, onDone: (Boolean) -> Unit) {
        viewModelScope.launch {
            _busy.value = true
            when (val r = repo.linkGoogle(idToken)) {
                is ApiResult.Ok -> { showMessage("Google account linked"); refreshAll(showErrors = false); onDone(true) }
                is ApiResult.Err -> { showMessage(r.message); onDone(false) }
            }
            _busy.value = false
        }
    }

    fun logout() {
        viewModelScope.launch {
            repo.logout()
            _screenStack.value = listOf(Screen.Login)
        }
    }

    fun refreshAll(showErrors: Boolean = true) {
        viewModelScope.launch {
            checkOnline()
            val meResult = repo.refreshMe()
            if (meResult is ApiResult.Err) {
                if (meResult.code == 401) {
                    _screenStack.value = listOf(Screen.Login)
                    return@launch
                }
                if (showErrors && !meResult.network) showMessage(meResult.message)
                if (meResult.network) _online.value = false
            }
            val id = shopId
            if (id != 0L) {
                repo.syncPendingBills()
                repo.syncPendingActions()
                repo.refreshAll(id)
            }
        }
    }

    fun switchBusiness(id: Long) {
        viewModelScope.launch {
            _busy.value = true
            when (val r = repo.switchBusiness(id)) {
                is ApiResult.Ok -> {
                    _screenStack.value = listOf(Screen.Home)
                    refreshAll(showErrors = false)
                    showMessage("Switched to ${r.value.shop.name}")
                }
                is ApiResult.Err -> showMessage(r.message)
            }
            _busy.value = false
        }
    }

    private fun isOnline(context: Context): Boolean {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return true
        val network = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(network) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }
}
