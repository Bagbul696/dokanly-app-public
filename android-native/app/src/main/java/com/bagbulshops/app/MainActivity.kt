package com.bagbulshops.app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Calculate
import androidx.compose.material.icons.filled.Construction
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.MenuBook
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.PointOfSale
import androidx.compose.material.icons.filled.ReceiptLong
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.viewmodel.compose.viewModel
import com.bagbulshops.app.data.api.ApiResult
import com.bagbulshops.app.data.api.BillDetailResponse
import com.bagbulshops.app.data.api.DuesResponse
import com.bagbulshops.app.data.api.ItemDetailResponse
import com.bagbulshops.app.data.api.LowStockResponse
import com.bagbulshops.app.data.api.PartyDetailResponse
import com.bagbulshops.app.data.api.SupplierOrderDto
import com.bagbulshops.app.data.repo.ShopRepository
import com.bagbulshops.app.data.photo.PhotoUpload
import com.bagbulshops.app.ui.AppViewModel
import com.bagbulshops.app.ui.BillingViewModel
import com.bagbulshops.app.ui.HomeExtrasViewModel
import com.bagbulshops.app.ui.PayViewModel
import com.bagbulshops.app.ui.Phase2ViewModel
import com.bagbulshops.app.ui.Screen
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.CountBadge
import com.bagbulshops.app.ui.components.SheetHeader
import com.bagbulshops.app.ui.screens.AboutScreen
import com.bagbulshops.app.ui.screens.AbandonedCartsScreen
import com.bagbulshops.app.ui.screens.CombosScreen
import com.bagbulshops.app.ui.screens.PosterScreen
import com.bagbulshops.app.ui.screens.ReferralsScreen
import com.bagbulshops.app.ui.screens.SalesScreen
import com.bagbulshops.app.ui.screens.AgeingScreen
import com.bagbulshops.app.ui.screens.AiToolsScreen
import com.bagbulshops.app.ui.screens.BcoinScreen
import com.bagbulshops.app.ui.screens.BillDetailScreen
import com.bagbulshops.app.ui.screens.BillsScreen
import com.bagbulshops.app.ui.screens.CaReportsScreen
import com.bagbulshops.app.ui.screens.CalcBillScreen
import com.bagbulshops.app.ui.screens.CollectPaymentScreen
import com.bagbulshops.app.ui.screens.CashBookScreen
import com.bagbulshops.app.ui.screens.CouponsScreen
import com.bagbulshops.app.ui.screens.DayCloseScreen
import com.bagbulshops.app.ui.screens.DeadStockScreen
import com.bagbulshops.app.ui.screens.EmiCreateScreen
import com.bagbulshops.app.ui.screens.EmiListScreen
import com.bagbulshops.app.ui.screens.ExpensesScreen
import com.bagbulshops.app.ui.screens.GstReportScreen
import com.bagbulshops.app.ui.screens.HelpScreen
import com.bagbulshops.app.ui.screens.HomeScreen
import com.bagbulshops.app.ui.screens.ItemEditScreen
import com.bagbulshops.app.ui.screens.ItemsScreen
import com.bagbulshops.app.ui.screens.KhataScreen
import com.bagbulshops.app.ui.screens.LabelsScreen
import com.bagbulshops.app.ui.screens.LoginScreen
import com.bagbulshops.app.ui.screens.LowStockScreen
import com.bagbulshops.app.ui.screens.MoneyScreen
import com.bagbulshops.app.ui.screens.MoreScreen
import com.bagbulshops.app.ui.screens.NewBillScreen
import com.bagbulshops.app.ui.screens.OnlineStoreScreen
import com.bagbulshops.app.ui.screens.OrderDetailScreen
import com.bagbulshops.app.ui.screens.OrdersScreen
import com.bagbulshops.app.ui.screens.PartyDetailScreen
import com.bagbulshops.app.ui.screens.PaymentEntryScreen
import com.bagbulshops.app.ui.screens.PaymentsHistoryScreen
import com.bagbulshops.app.ui.screens.PendingSyncScreen
import com.bagbulshops.app.ui.screens.PrinterScreen
import com.bagbulshops.app.ui.screens.PurchaseNewScreen
import com.bagbulshops.app.ui.screens.PurchasesScreen
import com.bagbulshops.app.ui.screens.QuotationDetailScreen
import com.bagbulshops.app.ui.screens.QuotationNewScreen
import com.bagbulshops.app.ui.screens.QuotationsScreen
import com.bagbulshops.app.ui.screens.ReportsScreen
import com.bagbulshops.app.ui.screens.ReturnNewScreen
import com.bagbulshops.app.ui.screens.ReturnPickBillScreen
import com.bagbulshops.app.ui.screens.ReturnsScreen
import com.bagbulshops.app.ui.screens.SettingsScreen
import com.bagbulshops.app.ui.screens.StockInOutScreen
import com.bagbulshops.app.ui.screens.SupplierOrdersScreen
import com.bagbulshops.app.ui.screens.ToolsScreen
import com.bagbulshops.app.ui.screens.UsersScreen
import com.bagbulshops.app.ui.theme.DokanlyColors
import com.bagbulshops.app.ui.theme.DokanlyTheme
import com.bagbulshops.app.work.WorkScheduler
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private var openOrdersOnStart = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        openOrdersOnStart = intent?.getBooleanExtra("open_orders", false) == true
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            registerForActivityResult(ActivityResultContracts.RequestPermission()) { }
                .launch(Manifest.permission.POST_NOTIFICATIONS)
        }
        setContent {
            DokanlyTheme {
                var showSplash by remember { mutableStateOf(true) }
                if (showSplash) {
                    com.bagbulshops.app.ui.screens.SplashScreen { showSplash = false }
                } else {
                    Surface(Modifier.fillMaxSize(), color = DokanlyColors.Bg) {
                        DokanlyRoot(openOrdersOnStart)
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DokanlyRoot(openOrdersOnStart: Boolean) {
    val appVm: AppViewModel = viewModel()
    val billingVm: BillingViewModel = viewModel()
    val p2Vm: Phase2ViewModel = viewModel()
    val payVm: PayViewModel = viewModel()
    val homeVm: HomeExtrasViewModel = viewModel()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbar = remember { SnackbarHostState() }

    val screen by appVm.screen.collectAsState()
    val me by appVm.me.collectAsState()
    val dashboard by appVm.dashboard.collectAsState()
    val items by appVm.items.collectAsState()
    val parties by appVm.parties.collectAsState()
    val bills by appVm.bills.collectAsState()
    val pendingBills by appVm.pendingBills.collectAsState()
    val pendingActions by appVm.pendingActions.collectAsState()
    val orders by appVm.orders.collectAsState()
    val online by appVm.online.collectAsState()
    val busy by appVm.busy.collectAsState()
    val googleClientId by appVm.googleClientId.collectAsState()
    val message by appVm.message.collectAsState()
    val billingState by billingVm.state.collectAsState()
    val moneyState by p2Vm.money.collectAsState()
    val expensesState by p2Vm.expenses.collectAsState()
    val dayCloseState by p2Vm.dayClose.collectAsState()
    val purchasesState by p2Vm.purchases.collectAsState()
    val supplierOrdersState by p2Vm.supplierOrders.collectAsState()
    val reportsState by p2Vm.reports.collectAsState()
    val chartsState by p2Vm.charts.collectAsState()
    val profitState by p2Vm.productProfit.collectAsState()
    val peakState by p2Vm.peak.collectAsState()
    val deadstockState by p2Vm.deadstock.collectAsState()
    val combosState by p2Vm.combos.collectAsState()
    val salesState by p2Vm.salesEvents.collectAsState()
    val cartsState by p2Vm.abandonedCarts.collectAsState()
    val referralsState by p2Vm.referrals.collectAsState()
    val ageingState by p2Vm.ageing.collectAsState()
    val gstState by p2Vm.gst.collectAsState()
    val accountingState by p2Vm.accounting.collectAsState()
    val caExportState by p2Vm.caExport.collectAsState()
    val ledgerState by p2Vm.ledger.collectAsState()
    val returnsState by p2Vm.returns.collectAsState()
    val emiState by p2Vm.emiPlans.collectAsState()
    val collectState by payVm.collect.collectAsState()
    val payAttemptsState by payVm.attempts.collectAsState()
    val payTestState by payVm.test.collectAsState()
    val bcoinState by homeVm.bcoin.collectAsState()
    val couponsState by homeVm.coupons.collectAsState()
    val aiState by homeVm.ai.collectAsState()
    val usersState by homeVm.users.collectAsState()
    val quotationsState by homeVm.quotations.collectAsState()
    val quotationDetailState by homeVm.quotationDetail.collectAsState()
    val photoUploadState by homeVm.photoUpload.collectAsState()

    var showBusinessSwitch by remember { mutableStateOf(false) }
    var billDetail by remember { mutableStateOf<BillDetailResponse?>(null) }
    var billLoading by remember { mutableStateOf(false) }
    var itemDetail by remember { mutableStateOf<ItemDetailResponse?>(null) }
    var itemLoading by remember { mutableStateOf(false) }
    var itemSaving by remember { mutableStateOf(false) }
    var partyDetail by remember { mutableStateOf<PartyDetailResponse?>(null) }
    var partyLoading by remember { mutableStateOf(false) }
    var partySaving by remember { mutableStateOf(false) }
    var dues by remember { mutableStateOf<DuesResponse?>(null) }
    var lowStock by remember { mutableStateOf<LowStockResponse?>(null) }
    var lowStockLoading by remember { mutableStateOf(false) }
    var stockSaving by remember { mutableStateOf(false) }
    var orderActing by remember { mutableStateOf(false) }
    var settingsSaving by remember { mutableStateOf(false) }
    var notifyOrders by remember { mutableStateOf(true) }
    var notifyEmi by remember { mutableStateOf(true) }
    var printerWidth by remember { mutableStateOf(58) }
    var printerAddress by remember { mutableStateOf("") }
    var lastMobile by remember { mutableStateOf("") }
    var stockInItemId by remember { mutableStateOf<Long?>(null) }
    var customerGstin by remember { mutableStateOf<String?>(null) }
    var returnDetail by remember { mutableStateOf<BillDetailResponse?>(null) }
    var returnLoading by remember { mutableStateOf(false) }
    var emiDetail by remember { mutableStateOf<BillDetailResponse?>(null) }
    var emiLoading by remember { mutableStateOf(false) }
    var p2Saving by remember { mutableStateOf(false) }
    var supplierConfirm by remember { mutableStateOf<SupplierOrderDto?>(null) }
    var ledgerAccount by remember { mutableStateOf<String?>(null) }
    var discountingId by remember { mutableStateOf<Long?>(null) }

    val shopId = me?.shop?.id ?: 0L
    val shopName = me?.shop?.name ?: "Dokanly"
    val shopPhone = me?.setting("whatsapp")?.ifBlank { me?.user?.mobile ?: "" } ?: ""
    val newOrderCount = orders.count { it.status == "placed" }
    val pendingCount = pendingBills.size + pendingActions.size
    val returnOn = me?.setting("return_on") != "0"
    val returnDays = me?.setting("return_days")?.toIntOrNull() ?: 7
    val appVersionName = remember {
        try {
            context.packageManager.getPackageInfo(context.packageName, 0).versionName ?: "3.6.0"
        } catch (_: Exception) {
            "3.6.0"
        }
    }

    LaunchedEffect(Unit) {
        lastMobile = appVm.repo.sessionStore.lastMobile.first()
        notifyOrders = appVm.repo.sessionStore.notifyOrders.first()
        notifyEmi = appVm.repo.sessionStore.notifyEmi.first()
        printerWidth = appVm.repo.sessionStore.printerWidth.first().toIntOrNull() ?: 58
        printerAddress = appVm.repo.sessionStore.printerAddress.first()
        WorkScheduler.checkOrdersNow(context)
        WorkScheduler.checkEmiNow(context)
    }
    LaunchedEffect(me) {
        me?.let { m ->
            billingVm.setGst(
                on = m.setting("gst_on") == "1",
                rate = m.setting("gst_rate").toDoubleOrNull() ?: 0.0,
                inclusive = m.setting("gst_inclusive") == "1"
            )
        }
    }
    LaunchedEffect(openOrdersOnStart, me) {
        if (openOrdersOnStart && me != null && screen == Screen.Home) appVm.navigate(Screen.Orders)
    }
    LaunchedEffect(message) {
        message?.let {
            snackbar.showSnackbar(it)
            appVm.clearMessage()
        }
    }
    LaunchedEffect(screen) {
        when (val s = screen) {
            is Screen.BillDetail -> {
                billLoading = true
                billDetail = null
                customerGstin = null
                when (val r = appVm.repo.billDetail(s.billId)) {
                    is ApiResult.Ok -> {
                        billDetail = r.value
                        val partyId = r.value.bill?.partyId
                        if (partyId != null) {
                            when (val p = appVm.repo.partyDetail(partyId)) {
                                is ApiResult.Ok -> customerGstin = p.value.party?.gstin
                                is ApiResult.Err -> { }
                            }
                        }
                    }
                    is ApiResult.Err -> appVm.showMessage(r.message)
                }
                billLoading = false
            }
            is Screen.ReturnNew -> {
                returnLoading = true
                returnDetail = null
                when (val r = appVm.repo.billDetail(s.billId)) {
                    is ApiResult.Ok -> returnDetail = r.value
                    is ApiResult.Err -> appVm.showMessage(r.message)
                }
                returnLoading = false
            }
            is Screen.EmiCreate -> {
                emiLoading = true
                emiDetail = null
                when (val r = appVm.repo.billDetail(s.billId)) {
                    is ApiResult.Ok -> emiDetail = r.value
                    is ApiResult.Err -> appVm.showMessage(r.message)
                }
                emiLoading = false
            }
            Screen.Money -> p2Vm.loadMoney()
            Screen.CashBook -> p2Vm.loadAccounting(p2Vm.accountingRange)
            Screen.Expenses -> p2Vm.loadExpenses()
            Screen.DayClose -> p2Vm.loadDayClose()
            Screen.Purchases -> p2Vm.loadPurchases()
            Screen.SupplierOrders -> p2Vm.loadSupplierOrders()
            is Screen.Reports -> { p2Vm.loadReports(); p2Vm.loadCharts() }
            is Screen.GstReport -> p2Vm.loadGst()
            is Screen.CaReports -> p2Vm.loadAccounting()
            Screen.Bcoin -> homeVm.loadBcoin()
            is Screen.Coupons -> homeVm.loadCoupons()
            Screen.AiTools -> homeVm.loadAiTools()
            Screen.Users -> homeVm.loadUsers()
            Screen.Quotations -> homeVm.loadQuotations()
            is Screen.QuotationDetail -> homeVm.loadQuotationDetail(s.quotationId)
            Screen.OnlineStore -> homeVm.loadCrowd()
            Screen.DeadStock -> p2Vm.loadDeadstock(com.bagbulshops.app.domain.StoreFeatureMath.deadDays(me?.setting("dead_days") ?: ""))
            Screen.Combos -> p2Vm.loadCombos()
            Screen.Sales -> p2Vm.loadSalesEvents()
            Screen.AbandonedCarts -> p2Vm.loadAbandonedCarts()
            Screen.Referrals -> p2Vm.loadReferrals()
            Screen.Ageing -> p2Vm.loadAgeing()
            Screen.Returns -> p2Vm.loadReturns()
            Screen.EmiList -> p2Vm.loadEmiPlans()
            is Screen.ItemEdit -> {
                if (s.itemId != 0L) {
                    itemLoading = true
                    itemDetail = null
                    when (val r = appVm.repo.itemDetail(s.itemId)) {
                        is ApiResult.Ok -> itemDetail = r.value
                        is ApiResult.Err -> appVm.showMessage(r.message)
                    }
                    itemLoading = false
                } else {
                    itemDetail = null
                }
            }
            is Screen.PartyDetail -> {
                partyLoading = true
                partyDetail = null
                when (val r = appVm.repo.partyDetail(s.partyId)) {
                    is ApiResult.Ok -> partyDetail = r.value
                    is ApiResult.Err -> appVm.showMessage(r.message)
                }
                partyLoading = false
            }
            Screen.Khata, Screen.KhataSuppliers -> {
                when (val r = appVm.repo.dues()) {
                    is ApiResult.Ok -> dues = r.value
                    is ApiResult.Err -> { }
                }
            }
            Screen.LowStock -> {
                lowStockLoading = true
                when (val r = appVm.repo.lowStock()) {
                    is ApiResult.Ok -> lowStock = r.value
                    is ApiResult.Err -> appVm.showMessage(r.message)
                }
                lowStockLoading = false
            }
            Screen.Orders -> appVm.repo.refreshOrders(shopId)
            is Screen.CollectPayment -> payVm.startCollect(s.billId, s.orderId)
            Screen.PaymentsHistory -> payVm.loadAttempts()
            Screen.Settings -> payVm.loadAttempts()
            Screen.Home -> { appVm.refreshAll(showErrors = false); homeVm.loadCrowd(); p2Vm.loadDeadstock(com.bagbulshops.app.domain.StoreFeatureMath.deadDays(me?.setting("dead_days") ?: "")) }
            Screen.Bills, Screen.Items -> appVm.refreshAll(showErrors = false)
            else -> { }
        }
    }
    // When a collected payment lands, refresh the bill/order underneath.
    LaunchedEffect(collectState.status, collectState.attemptId) {
        if (collectState.isPaid && collectState.attemptId != 0L) {
            collectState.billId?.let { billId ->
                when (val r = appVm.repo.billDetail(billId)) {
                    is ApiResult.Ok -> billDetail = r.value
                    is ApiResult.Err -> { }
                }
            }
            appVm.refreshAll(showErrors = false)
        }
    }

    val stackSize by appVm.screenStack.collectAsState()
    BackHandler(enabled = screen !is Screen.Login && stackSize.size > 1) {
        appVm.back()
    }

    fun openWeb(path: String) {
        val url = "https://dokanlyapp.pages.dev$path"
        try {
            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
        } catch (_: Exception) {
            appVm.showMessage("Could not open the web app")
        }
    }

    fun syncEverything() {
        scope.launch {
            val billsSynced = appVm.repo.syncPendingBills()
            val actionsSynced = appVm.repo.syncPendingActions()
            val total = billsSynced + actionsSynced
            appVm.showMessage(if (total > 0) "$total item(s) synced" else "Nothing synced yet — check internet")
            appVm.refreshAll(showErrors = false)
        }
    }

    fun outcomeText(r: ShopRepository.WriteOutcome): String = when (r) {
        is ShopRepository.WriteOutcome.Saved -> r.message
        is ShopRepository.WriteOutcome.Queued -> "Saved on phone — will sync when internet is back"
        is ShopRepository.WriteOutcome.Failed -> r.message
    }

    fun saveBill(calcOnly: Boolean) {
        billingVm.save(shopId, calcOnly) { savedId, queued, error ->
            when {
                savedId != null -> {
                    billingVm.reset()
                    appVm.replaceTop(Screen.BillDetail(savedId))
                    appVm.refreshAll(showErrors = false)
                    appVm.showMessage("Bill saved")
                }
                queued -> {
                    billingVm.reset()
                    WorkScheduler.syncNow(context)
                    appVm.switchTab(Screen.Bills)
                    appVm.showMessage("Saved on phone — will sync when internet is back")
                }
                error != null -> appVm.showMessage(error)
            }
        }
    }

    val showBottomBar = screen !is Screen.Login && screen !is Screen.Signup
    Scaffold(
        containerColor = DokanlyColors.Bg,
        snackbarHost = { SnackbarHost(snackbar) },
        bottomBar = {
            if (showBottomBar) {
                BottomBar(
                    screen = screen,
                    newOrderCount = newOrderCount,
                    onTab = { tab ->
                        when (tab) {
                            is Screen.NewBill -> {
                                billingVm.clearCart()
                                billingVm.clearCalc()
                                appVm.navigate(Screen.NewBill())
                            }
                            else -> appVm.switchTab(tab)
                        }
                    }
                )
            }
        }
    ) { padding ->
        Box(Modifier.fillMaxSize().padding(padding)) {
            when (val s = screen) {
                Screen.Login -> {
                    LaunchedEffect(Unit) { appVm.loadAuthConfig() }
                    LoginScreen(
                        initialMobile = lastMobile,
                        busy = busy,
                        error = null,
                        googleClientId = googleClientId,
                        onLogin = { identifier, password -> appVm.login(identifier, password) { } },
                        onGoogleToken = { token -> appVm.loginWithGoogle(token) { } },
                        onGoogleError = { appVm.showMessage(it) },
                        onCreateAccount = { appVm.navigate(Screen.Signup) }
                    )
                }
                Screen.Signup -> com.bagbulshops.app.ui.screens.SignupScreen(
                    busy = busy,
                    error = null,
                    onSignup = { request -> appVm.signup(request) { } },
                    onBackToLogin = { appVm.back() }
                )
                Screen.Home -> HomeScreen(
                    me = me,
                    dashboard = dashboard,
                    crowd = aiState.crowd.data,
                    newOrderCount = newOrderCount,
                    pendingSyncCount = pendingCount,
                    online = online,
                    onSwitchBusiness = { showBusinessSwitch = true },
                    onOpenOrders = { appVm.navigate(Screen.Orders) },
                    onNewBill = { billingVm.clearCart(); billingVm.clearCalc(); appVm.navigate(Screen.NewBill()) },
                    onPurchase = { appVm.navigate(Screen.PurchaseNew) },
                    onAddItem = { appVm.navigate(Screen.ItemEdit(0)) },
                    onOpenKhata = { appVm.switchTab(Screen.Khata) },
                    onOpenKhataSuppliers = { appVm.navigate(Screen.KhataSuppliers) },
                    onOpenLowStock = { appVm.navigate(Screen.LowStock) },
                    onOpenItems = { appVm.navigate(Screen.Items) },
                    onUsers = { appVm.navigate(Screen.Users) },
                    onQuotation = { appVm.navigate(Screen.Quotations) },
                    onMoney = { appVm.navigate(Screen.Money) },
                    onReturn = { appVm.navigate(Screen.Returns) },
                    onBcoin = { appVm.navigate(Screen.Bcoin) },
                    onAiTools = { appVm.navigate(Screen.AiTools) },
                    onCoupons = { appVm.navigate(Screen.Coupons()) },
                    onCouponCreate = { appVm.navigate(Screen.Coupons(openCreate = true)) },
                    onGstSection = { appVm.navigate(Screen.GstReport(it)) },
                    onCaSection = { appVm.navigate(Screen.CaReports(it)) },
                    onStockReport = { appVm.navigate(Screen.Reports("stock")) },
                    onOnlineStore = { appVm.navigate(Screen.OnlineStore) },
                    onSettings = { appVm.navigate(Screen.Settings) },
                    onSyncNow = { syncEverything() },
                    onOpenPendingSync = { appVm.navigate(Screen.PendingSync) },
                    deadStockCount = deadstockState.data?.count ?: 0,
                    deadStockStuck = deadstockState.data?.totalStuck ?: 0.0,
                    onDeadStock = { appVm.navigate(Screen.DeadStock) }
                )
                Screen.Bills -> BillsScreen(
                    bills = bills,
                    pendingBills = pendingBills,
                    onBillClick = { appVm.navigate(Screen.BillDetail(it)) },
                    onRetryPending = { ref ->
                        scope.launch {
                            appVm.repo.retryPending(ref)
                            appVm.refreshAll(showErrors = false)
                        }
                    },
                    onDiscardPending = { ref ->
                        scope.launch { appVm.repo.discardPending(ref) }
                    }
                )
                is Screen.BillDetail -> BillDetailScreen(
                    detail = billDetail,
                    loading = billLoading,
                    shopName = shopName,
                    shopPhone = shopPhone,
                    printerWidthMm = printerWidth,
                    printerAddress = printerAddress,
                    onBack = { appVm.back() },
                    onVoid = {
                        scope.launch {
                            when (val r = appVm.repo.voidBill(shopId, s.billId)) {
                                is ApiResult.Ok -> {
                                    appVm.showMessage("Bill voided — stock restored")
                                    appVm.back()
                                    appVm.refreshAll(showErrors = false)
                                }
                                is ApiResult.Err -> appVm.showMessage(r.message)
                            }
                        }
                    },
                    onMessage = { appVm.showMessage(it) },
                    customerGstin = customerGstin,
                    hsnByProductId = items.mapNotNull { item -> item.hsn?.ifBlank { null }?.let { item.id to it } }.toMap(),
                    mrpByProductId = items.mapNotNull { item -> item.mrp?.let { item.id to it } }.toMap(),
                    returnOn = returnOn,
                    shopAddress = me?.setting("address") ?: "",
                    billNote = me?.setting("bill_note") ?: "",
                    onOpenEmi = { appVm.navigate(Screen.EmiList) },
                    onReturnItems = { appVm.navigate(Screen.ReturnNew(s.billId)) },
                    onMakeEmi = { appVm.navigate(Screen.EmiCreate(s.billId)) },
                    onCollectPayment = { appVm.navigate(Screen.CollectPayment(s.billId, null)) },
                    printOptions = com.bagbulshops.app.domain.PrintOptions.fromMe(me)
                )
                is Screen.NewBill -> NewBillScreen(
                    items = items,
                    state = billingState,
                    initialCalcMode = s.calcMode,
                    onCalcKey = { billingVm.calcKey(it) },
                    onRemoveCalcLine = { billingVm.removeCalcLine(it) },
                    variantsOf = { billingVm.variantsOf(it) },
                    onAddItem = { item, variant -> billingVm.addItem(item, variant) },
                    onScanCode = { code, done ->
                        scope.launch {
                            when (val r = appVm.repo.itemByCode(code)) {
                                is ApiResult.Ok -> {
                                    val entity = items.firstOrNull { it.id == r.value.id }
                                    val variant = r.value.variants.firstOrNull { it.barcode == code }
                                        ?: r.value.variants.firstOrNull()
                                    if (entity != null) done(entity, variant) else done(null, null)
                                }
                                is ApiResult.Err -> done(null, null)
                            }
                        }
                    },
                    onSetQty = { k, q -> billingVm.setQty(k, q) },
                    onSetPrice = { k, p -> billingVm.setLinePrice(k, p) },
                    onRemoveLine = { billingVm.removeLine(it) },
                    onDiscount = { billingVm.setDiscount(it) },
                    onPayMode = { billingVm.setPayMode(it) },
                    onPaid = { billingVm.setPaid(it) },
                    onSplitCash = { billingVm.setSplitCash(it) },
                    onSplitUpi = { billingVm.setSplitUpi(it) },
                    onCustomer = { billingVm.setCustomer(it) },
                    onPhone = { billingVm.setPhone(it) },
                    onNote = { billingVm.setNote(it) },
                    onSave = { saveBill(calcOnly = false) },
                    onBack = { appVm.back() },
                    onEmiMonths = { billingVm.setEmiMonths(it) }
                )
                Screen.CalcBill -> CalcBillScreen(
                    state = billingState,
                    onKey = { billingVm.calcKey(it) },
                    onRemoveLine = { billingVm.removeCalcLine(it) },
                    onDiscount = { billingVm.setDiscount(it) },
                    onPayMode = { billingVm.setPayMode(it) },
                    onPaid = { billingVm.setPaid(it) },
                    onSplitCash = { billingVm.setSplitCash(it) },
                    onSplitUpi = { billingVm.setSplitUpi(it) },
                    onCustomer = { billingVm.setCustomer(it) },
                    onPhone = { billingVm.setPhone(it) },
                    onNote = { billingVm.setNote(it) },
                    onSave = { saveBill(calcOnly = false) },
                    onBack = { appVm.back() },
                    onEmiMonths = { billingVm.setEmiMonths(it) }
                )
                Screen.Items -> ItemsScreen(
                    items = items,
                    categories = me?.cats?.map { it.name }?.filter { it.isNotBlank() } ?: items.map { it.category }.filter { it.isNotBlank() }.distinct(),
                    onItemClick = { appVm.navigate(Screen.ItemEdit(it)) },
                    onAddItem = { appVm.navigate(Screen.ItemEdit(0)) },
                    onBack = { appVm.back() }
                )
                is Screen.ItemEdit -> ItemEditScreen(
                    itemId = s.itemId,
                    detail = itemDetail,
                    loading = itemLoading,
                    saving = itemSaving,
                    onSave = { form ->
                        scope.launch {
                            itemSaving = true
                            when (val r = appVm.repo.saveItem(
                                shopId, s.itemId, form.name, form.category, form.sellPrice, form.buyPrice,
                                form.mrp, form.stock, form.lowStock, form.barcode, form.unit, form.description,
                                form.photos, form.variants, form.active, form.hsn
                            )) {
                                is ApiResult.Ok -> {
                                    appVm.showMessage(if (s.itemId == 0L) "Item added" else "Item saved")
                                    appVm.back()
                                    appVm.refreshAll(showErrors = false)
                                }
                                is ApiResult.Err -> appVm.showMessage(r.message)
                            }
                            itemSaving = false
                        }
                    },
                    onDelete = {
                        scope.launch {
                            when (val r = appVm.repo.deleteItem(shopId, s.itemId)) {
                                is ApiResult.Ok -> {
                                    appVm.showMessage("Item deleted")
                                    appVm.back()
                                    appVm.refreshAll(showErrors = false)
                                }
                                is ApiResult.Err -> appVm.showMessage(r.message)
                            }
                        }
                    },
                    onStockInOut = {
                        stockInItemId = s.itemId
                        appVm.navigate(Screen.StockInOut)
                    },
                    onBack = { appVm.back() },
                    photoUploading = photoUploadState.busy,
                    onUploadPhoto = { uri, done ->
                        scope.launch {
                            val dataUrl = PhotoUpload.compressToDataUrl(context, uri)
                            if (dataUrl == null) {
                                done(0, "Photo could not be read. Try another photo.")
                            } else {
                                homeVm.uploadPhoto(dataUrl) { id, err ->
                                    if (id > 0) appVm.showMessage("Photo added ✓")
                                    done(id, err)
                                }
                            }
                        }
                    }
                )
                Screen.LowStock -> LowStockScreen(
                    lowStock = lowStock,
                    loading = lowStockLoading,
                    onItemClick = { appVm.navigate(Screen.ItemEdit(it)) },
                    onStockIn = { id ->
                        stockInItemId = id
                        appVm.navigate(Screen.StockInOut)
                    },
                    onBack = { appVm.back() }
                )
                Screen.StockInOut -> StockInOutScreen(
                    items = items,
                    variantsOf = { billingVm.variantsOf(it) },
                    preselectedItemId = stockInItemId,
                    saving = stockSaving,
                    onSave = { itemId, variantId, qty, buyPrice, supplierName, unpaid, note ->
                        scope.launch {
                            stockSaving = true
                            val req = com.bagbulshops.app.data.api.StockInRequest(itemId, qty, variantId, buyPrice, supplierName, null, unpaid, note)
                            val itemName = items.firstOrNull { it.id == itemId }?.name ?: "Item"
                            when (val r = appVm.repo.stockInQueued(shopId, itemName, req)) {
                                is ShopRepository.WriteOutcome.Saved -> {
                                    appVm.showMessage(r.message)
                                    appVm.back()
                                    appVm.refreshAll(showErrors = false)
                                }
                                is ShopRepository.WriteOutcome.Queued -> {
                                    appVm.showMessage("Saved on phone — will sync when internet is back")
                                    appVm.back()
                                }
                                is ShopRepository.WriteOutcome.Failed -> appVm.showMessage(r.message)
                            }
                            stockSaving = false
                        }
                    },
                    onBack = { appVm.back() }
                )
                Screen.Labels -> LabelsScreen(
                    items = items,
                    shopName = shopName,
                    onBack = { appVm.back() },
                    onMessage = { appVm.showMessage(it) },
                    shopNameOn = me?.setting("label_shopname_on") != "0",
                    onGenerateBarcode = { itemId, done ->
                        scope.launch {
                            when (val r = appVm.repo.generateBarcode(shopId, itemId)) {
                                is ApiResult.Ok -> { appVm.refreshAll(showErrors = false); done(null) }
                                is ApiResult.Err -> done(r.message)
                            }
                        }
                    }
                )
                Screen.Khata -> KhataScreen(
                    parties = parties,
                    dues = dues,
                    onPartyClick = { appVm.navigate(Screen.PartyDetail(it)) },
                    onAddParty = { type, name, phone, opening, gstin ->
                        scope.launch {
                            partySaving = true
                            when (val r = appVm.repo.createParty(shopId, com.bagbulshops.app.data.api.CreatePartyRequest(type, name, phone.ifBlank { null }, opening))) {
                                is ApiResult.Ok -> {
                                    if (gstin.isNotBlank()) appVm.repo.updatePartyGstin(r.value, gstin)
                                    appVm.showMessage("Saved to khata")
                                    appVm.refreshAll(showErrors = false)
                                }
                                is ApiResult.Err -> appVm.showMessage(r.message)
                            }
                            partySaving = false
                        }
                    },
                    saving = partySaving
                )
                Screen.KhataSuppliers -> KhataScreen(
                    parties = parties,
                    dues = dues,
                    onPartyClick = { appVm.navigate(Screen.PartyDetail(it)) },
                    onAddParty = { type, name, phone, opening, gstin ->
                        scope.launch {
                            partySaving = true
                            when (val r = appVm.repo.createParty(shopId, com.bagbulshops.app.data.api.CreatePartyRequest(type, name, phone.ifBlank { null }, opening))) {
                                is ApiResult.Ok -> {
                                    if (gstin.isNotBlank()) appVm.repo.updatePartyGstin(r.value, gstin)
                                    appVm.showMessage("Saved to khata")
                                    appVm.refreshAll(showErrors = false)
                                }
                                is ApiResult.Err -> appVm.showMessage(r.message)
                            }
                            partySaving = false
                        }
                    },
                    saving = partySaving,
                    initialTab = "suppliers"
                )
                is Screen.PartyDetail -> PartyDetailScreen(
                    detail = partyDetail,
                    loading = partyLoading,
                    shopName = shopName,
                    remindText = dues?.customers?.firstOrNull { it.id == s.partyId }?.remindText,
                    saving = partySaving,
                    onPay = { amount, note ->
                        partySaving = true
                        val partyName = partyDetail?.party?.name ?: ""
                        p2Vm.partyPay(shopId, s.partyId, partyName, amount, note) { r ->
                            partySaving = false
                            when (r) {
                                is ShopRepository.WriteOutcome.Saved -> {
                                    appVm.showMessage("Payment saved")
                                    scope.launch {
                                        when (val d = appVm.repo.partyDetail(s.partyId)) {
                                            is ApiResult.Ok -> partyDetail = d.value
                                            is ApiResult.Err -> { }
                                        }
                                    }
                                    appVm.refreshAll(showErrors = false)
                                }
                                is ShopRepository.WriteOutcome.Queued -> appVm.showMessage("Saved on phone — will sync when internet is back")
                                is ShopRepository.WriteOutcome.Failed -> appVm.showMessage(r.message)
                            }
                        }
                    },
                    onBack = { appVm.back() },
                    onMessage = { appVm.showMessage(it) },
                    onSaveGstin = { gstin ->
                        scope.launch {
                            partySaving = true
                            when (val r = appVm.repo.updatePartyGstin(s.partyId, gstin)) {
                                is ApiResult.Ok -> {
                                    appVm.showMessage("GSTIN saved")
                                    when (val d = appVm.repo.partyDetail(s.partyId)) {
                                        is ApiResult.Ok -> partyDetail = d.value
                                        is ApiResult.Err -> { }
                                    }
                                }
                                is ApiResult.Err -> appVm.showMessage(r.message)
                            }
                            partySaving = false
                        }
                    },
                    onAddEntry = { kind, amount, note, at, done ->
                        scope.launch {
                            partySaving = true
                            val req = com.bagbulshops.app.data.api.PartyEntryRequest(kind, amount, note, at)
                            when (val r = appVm.repo.createPartyEntry(shopId, s.partyId, req)) {
                                is ApiResult.Ok -> {
                                    when (val d = appVm.repo.partyDetail(s.partyId)) {
                                        is ApiResult.Ok -> partyDetail = d.value
                                        is ApiResult.Err -> { }
                                    }
                                    appVm.refreshAll(showErrors = false)
                                    done(null)
                                }
                                is ApiResult.Err -> done(r.message)
                            }
                            partySaving = false
                        }
                    },
                    onEditEntry = { entryId, kind, amount, note, at, done ->
                        scope.launch {
                            partySaving = true
                            val req = com.bagbulshops.app.data.api.PartyEntryRequest(kind, amount, note, at)
                            when (val r = appVm.repo.updatePartyEntry(shopId, s.partyId, entryId, req)) {
                                is ApiResult.Ok -> {
                                    when (val d = appVm.repo.partyDetail(s.partyId)) {
                                        is ApiResult.Ok -> partyDetail = d.value
                                        is ApiResult.Err -> { }
                                    }
                                    appVm.refreshAll(showErrors = false)
                                    done(null)
                                }
                                is ApiResult.Err -> done(r.message)
                            }
                            partySaving = false
                        }
                    },
                    onDeleteEntry = { entryId, done ->
                        scope.launch {
                            partySaving = true
                            when (val r = appVm.repo.deletePartyEntry(shopId, s.partyId, entryId)) {
                                is ApiResult.Ok -> {
                                    when (val d = appVm.repo.partyDetail(s.partyId)) {
                                        is ApiResult.Ok -> partyDetail = d.value
                                        is ApiResult.Err -> { }
                                    }
                                    appVm.refreshAll(showErrors = false)
                                    done(null)
                                }
                                is ApiResult.Err -> done(r.message)
                            }
                            partySaving = false
                        }
                    }
                )
                Screen.Orders -> OrdersScreen(
                    orders = orders,
                    onOrderClick = { appVm.navigate(Screen.OrderDetail(it)) },
                    onBack = { appVm.back() }
                )
                is Screen.OrderDetail -> OrderDetailScreen(
                    order = orders.firstOrNull { it.id == s.orderId },
                    shopName = shopName,
                    acting = orderActing,
                    onAction = { req ->
                        scope.launch {
                            orderActing = true
                            when (val r = appVm.repo.orderAction(shopId, s.orderId, req)) {
                                is ApiResult.Ok -> {
                                    appVm.showMessage(
                                        when (req.action) {
                                            "confirm" -> "Order accepted"
                                            "approve" -> "Payment approved — order accepted"
                                            "reject" -> "Payment rejected"
                                            "ship" -> "Order shipped"
                                            "deliver" -> "Order delivered"
                                            "cancel" -> "Order cancelled"
                                            else -> "Done"
                                        }
                                    )
                                    appVm.refreshAll(showErrors = false)
                                }
                                is ApiResult.Err -> appVm.showMessage(r.message)
                            }
                            orderActing = false
                        }
                    },
                    onBack = { appVm.back() },
                    onCollectPayment = { appVm.navigate(Screen.CollectPayment(null, s.orderId)) }
                )
                is Screen.CollectPayment -> {
                    val collectOrder = s.orderId?.let { oid -> orders.firstOrNull { it.id == oid } }
                    CollectPaymentScreen(
                        state = collectState,
                        title = "Collect payment",
                        subtitle = when {
                            s.billId != null -> billDetail?.bill?.let { "Bill #${it.no}" } ?: "Bill payment"
                            collectOrder != null -> "Order ${collectOrder.no}"
                            else -> "UPI payment"
                        },
                        fallbackUpiLink = if (s.billId != null) billDetail?.upiLink ?: "" else "",
                        fallbackAmount = if (s.billId != null) billDetail?.upiAmount ?: 0.0 else collectOrder?.total ?: 0.0,
                        onBack = {
                            if (collectState.isWaiting) payVm.cancelAttempt { }
                            appVm.back()
                        },
                        onConfirmManual = {
                            payVm.confirmManually { ok ->
                                if (ok) appVm.showMessage("Payment received — marked paid")
                                else appVm.showMessage(collectState.error ?: "Could not confirm. Try again.")
                            }
                        },
                        onCancel = {
                            payVm.cancelAttempt {
                                appVm.showMessage("Payment cancelled")
                                appVm.back()
                            }
                        },
                        onRetry = { payVm.retryCollect() },
                        onPrintBill = { appVm.back() },
                        onDone = { appVm.back() },
                        onMessage = { appVm.showMessage(it) }
                    )
                }
                Screen.PaymentsHistory -> PaymentsHistoryScreen(
                    state = payAttemptsState,
                    onRetry = { payVm.loadAttempts() },
                    onConfirm = { id ->
                        payVm.confirmAttempt(id) { err ->
                            appVm.showMessage(err ?: "Payment received — marked paid")
                            if (err == null) appVm.refreshAll(showErrors = false)
                        }
                    },
                    onCancel = { id ->
                        payVm.cancelAttemptFromHistory(id) { err ->
                            appVm.showMessage(err ?: "Payment cancelled")
                        }
                    },
                    onBack = { appVm.back() },
                    receiver = me?.setting("pay_receiver")?.ifBlank { "bharatpe" } ?: "bharatpe"
                )
                Screen.Tools -> ToolsScreen(
                    onLowStock = { appVm.navigate(Screen.LowStock) },
                    onStockInOut = { stockInItemId = null; appVm.navigate(Screen.StockInOut) },
                    onLabels = { appVm.navigate(Screen.Labels) },
                    onItems = { appVm.navigate(Screen.Items) },
                    onOrders = { appVm.navigate(Screen.Orders) },
                    onOpenWeb = { openWeb(it) },
                    onMoney = { appVm.navigate(Screen.Money) },
                    onPaymentIn = { appVm.navigate(Screen.PaymentEntry(false)) },
                    onPaymentOut = { appVm.navigate(Screen.PaymentEntry(true)) },
                    onExpenses = { appVm.navigate(Screen.Expenses) },
                    onDayClose = { appVm.navigate(Screen.DayClose) },
                    onPurchaseNew = { appVm.navigate(Screen.PurchaseNew) },
                    onPurchases = { appVm.navigate(Screen.Purchases) },
                    onSupplierOrders = { appVm.navigate(Screen.SupplierOrders) },
                    onSuppliers = { appVm.navigate(Screen.KhataSuppliers) },
                    onReports = { appVm.navigate(Screen.Reports()) },
                    onGstReport = { appVm.navigate(Screen.GstReport()) },
                    onCaReports = { appVm.navigate(Screen.CaReports()) },
                    onDeadStock = { appVm.navigate(Screen.DeadStock) },
                    onAgeing = { appVm.navigate(Screen.Ageing) },
                    onReturns = { appVm.navigate(Screen.Returns) },
                    onEmi = { appVm.navigate(Screen.EmiList) },
                    onPaymentsHistory = { appVm.navigate(Screen.PaymentsHistory) },
                    onOnlineStore = { appVm.navigate(Screen.OnlineStore) },
                    onBcoin = { appVm.navigate(Screen.Bcoin) },
                    onCoupons = { appVm.navigate(Screen.Coupons()) },
                    onAiTools = { appVm.navigate(Screen.AiTools) },
                    onUsers = { appVm.navigate(Screen.Users) },
                    onQuotations = { appVm.navigate(Screen.Quotations) },
                    onPoster = { appVm.navigate(Screen.Poster) },
                    onCombos = { appVm.navigate(Screen.Combos) },
                    onSales = { appVm.navigate(Screen.Sales) },
                    onAbandonedCarts = { appVm.navigate(Screen.AbandonedCarts) },
                    onReferrals = { appVm.navigate(Screen.Referrals) }
                )
                Screen.More -> MoreScreen(
                    me = me,
                    pendingSyncCount = pendingCount,
                    onSwitchBusiness = { showBusinessSwitch = true },
                    onSettings = { appVm.navigate(Screen.Settings) },
                    onPrinter = { appVm.navigate(Screen.PrinterSettings) },
                    onHelp = { appVm.navigate(Screen.Help) },
                    onAbout = { appVm.navigate(Screen.About) },
                    onSyncNow = { syncEverything() },
                    onOpenWeb = { openWeb(it) },
                    onLogout = { appVm.logout() },
                    onOpenPendingSync = { appVm.navigate(Screen.PendingSync) }
                )
                Screen.Settings -> SettingsScreen(
                    me = me,
                    notifyOrders = notifyOrders,
                    saving = settingsSaving,
                    onSave = { values ->
                        scope.launch {
                            settingsSaving = true
                            when (val r = appVm.repo.updateSettings(values)) {
                                is ApiResult.Ok -> appVm.showMessage("Settings saved")
                                is ApiResult.Err -> appVm.showMessage(r.message)
                            }
                            settingsSaving = false
                        }
                    },
                    onNotifyChange = { on ->
                        notifyOrders = on
                        scope.launch { appVm.repo.sessionStore.saveNotifyOrders(on) }
                    },
                    onOpenWeb = { openWeb(it) },
                    onBack = { appVm.back() },
                    notifyEmi = notifyEmi,
                    onNotifyEmiChange = { on ->
                        notifyEmi = on
                        scope.launch { appVm.repo.sessionStore.saveNotifyEmi(on) }
                    },
                    googleClientId = googleClientId,
                    accountBusy = busy,
                    onSaveEmail = { email, pw -> appVm.setAccountEmail(email, pw) { } },
                    onLinkGoogle = { token -> appVm.linkGoogle(token) { } },
                    onGoogleError = { appVm.showMessage(it) },
                    onPayTest = { provider, done -> payVm.testProvider(provider, done) },
                    onGenerateAlertToken = { done -> payVm.generateAlertToken(done) },
                    onPasteAlert = { text, done ->
                        payVm.pasteAlert(text) { msg ->
                            done(msg)
                            appVm.refreshAll(showErrors = false)
                        }
                    },
                    onMessage = { appVm.showMessage(it) },
                    payMonthInflow = payAttemptsState.monthInflow,
                    payFamFee = payAttemptsState.famFee,
                    payGmailLastAt = payAttemptsState.gmailLastAt,
                    payGmailLastStatus = payAttemptsState.gmailLastStatus,
                    payTestState = payTestState,
                    onFreeqrTest = { payVm.startFreeqrTest() },
                    onUploadStampImage = { uri, done ->
                        scope.launch {
                            val dataUrl = PhotoUpload.compressToDataUrl(context, uri)
                            if (dataUrl == null) done(0, "Stamp photo could not be read. Try another photo.")
                            else homeVm.uploadPhoto(dataUrl) { id, err -> done(id, err) }
                        }
                    }
                )
                Screen.PrinterSettings -> PrinterScreen(
                    shopName = shopName,
                    widthMm = printerWidth,
                    selectedAddress = printerAddress,
                    onWidthChange = { w ->
                        printerWidth = w
                        scope.launch { appVm.repo.sessionStore.savePrinterWidth(w.toString()) }
                    },
                    onSelectPrinter = { addr ->
                        printerAddress = addr
                        scope.launch { appVm.repo.sessionStore.savePrinterAddress(addr) }
                    },
                    onBack = { appVm.back() },
                    onMessage = { appVm.showMessage(it) }
                )
                Screen.Help -> HelpScreen(onBack = { appVm.back() })
                Screen.About -> AboutScreen(versionName = appVersionName, onBack = { appVm.back() })
                Screen.Money -> MoneyScreen(
                    state = moneyState,
                    range = p2Vm.moneyRange,
                    onRange = { p2Vm.loadMoney(it) },
                    onRetry = { p2Vm.loadMoney() },
                    onPaymentIn = { appVm.navigate(Screen.PaymentEntry(false)) },
                    onPaymentOut = { appVm.navigate(Screen.PaymentEntry(true)) },
                    onExpenses = { appVm.navigate(Screen.Expenses) },
                    onCashBook = { appVm.navigate(Screen.CashBook) },
                    onDayClose = { appVm.navigate(Screen.DayClose) },
                    onBack = { appVm.back() },
                    onPaymentsHistory = { appVm.navigate(Screen.PaymentsHistory) }
                )
                Screen.CashBook -> CashBookScreen(
                    state = accountingState,
                    range = p2Vm.accountingRange,
                    onRange = { p2Vm.loadAccounting(it) },
                    onRetry = { p2Vm.loadAccounting() },
                    onBack = { appVm.back() }
                )
                is Screen.PaymentEntry -> PaymentEntryScreen(
                    outgoing = s.outgoing,
                    parties = parties,
                    saving = p2Saving,
                    onSave = { partyId, partyName, amount, note ->
                        p2Saving = true
                        p2Vm.partyPay(shopId, partyId, partyName, amount, note) { r ->
                            p2Saving = false
                            when (r) {
                                is ShopRepository.WriteOutcome.Failed -> appVm.showMessage(r.message)
                                else -> {
                                    appVm.showMessage(outcomeText(r))
                                    appVm.back()
                                    appVm.refreshAll(showErrors = false)
                                }
                            }
                        }
                    },
                    onBack = { appVm.back() }
                )
                Screen.Expenses -> ExpensesScreen(
                    state = expensesState,
                    range = p2Vm.expensesRange,
                    onRange = { p2Vm.loadExpenses(it) },
                    onRetry = { p2Vm.loadExpenses() },
                    saving = p2Saving,
                    onSaveExpense = { editId, req ->
                        p2Saving = true
                        p2Vm.saveExpense(shopId, editId, req) { r ->
                            p2Saving = false
                            appVm.showMessage(outcomeText(r))
                        }
                    },
                    onDeleteExpense = { expense ->
                        p2Saving = true
                        p2Vm.deleteExpense(shopId, expense) { r ->
                            p2Saving = false
                            appVm.showMessage(outcomeText(r))
                        }
                    },
                    onBack = { appVm.back() }
                )
                Screen.DayClose -> DayCloseScreen(
                    state = dayCloseState,
                    day = p2Vm.dayCloseDay,
                    onDayChange = { p2Vm.loadDayClose(it) },
                    onRetry = { p2Vm.loadDayClose() },
                    saving = p2Saving,
                    onSave = { req, notes ->
                        p2Saving = true
                        p2Vm.saveDayClose(shopId, req, notes) { msg, _ ->
                            p2Saving = false
                            appVm.showMessage(msg)
                            appVm.refreshAll(showErrors = false)
                        }
                    },
                    onBack = { appVm.back() }
                )
                Screen.PurchaseNew -> PurchaseNewScreen(
                    items = items,
                    variantsOf = { billingVm.variantsOf(it) },
                    suppliers = parties.filter { it.type == "supplier" },
                    saving = p2Saving,
                    onSave = { payloads ->
                        p2Saving = true
                        p2Vm.purchaseAll(shopId, payloads) { r ->
                            p2Saving = false
                            when (r) {
                                is ShopRepository.WriteOutcome.Failed -> appVm.showMessage(r.message)
                                else -> {
                                    appVm.showMessage(outcomeText(r))
                                    appVm.replaceTop(Screen.Purchases)
                                    appVm.refreshAll(showErrors = false)
                                }
                            }
                        }
                    },
                    onBack = { appVm.back() }
                )
                Screen.Purchases -> PurchasesScreen(
                    state = purchasesState,
                    onRetry = { p2Vm.loadPurchases() },
                    onNewPurchase = { appVm.navigate(Screen.PurchaseNew) },
                    onBack = { appVm.back() }
                )
                Screen.SupplierOrders -> SupplierOrdersScreen(
                    state = supplierOrdersState,
                    pendingActions = pendingActions,
                    items = items,
                    suppliers = parties.filter { it.type == "supplier" },
                    saving = p2Saving,
                    confirmOrder = supplierConfirm,
                    onDismissConfirm = { supplierConfirm = null },
                    onCreateOrder = { req ->
                        p2Saving = true
                        p2Vm.createSupplierOrder(shopId, req) { r ->
                            p2Saving = false
                            when (r) {
                                is ShopRepository.SupplierOrderOutcome.Created -> {
                                    if (r.order != null) supplierConfirm = r.order
                                    else appVm.showMessage("Order draft saved — tap Review & Send")
                                }
                                is ShopRepository.SupplierOrderOutcome.Queued -> appVm.showMessage("Saved on phone — will sync when internet is back")
                                is ShopRepository.SupplierOrderOutcome.Failed -> appVm.showMessage(r.message)
                            }
                        }
                    },
                    onRestock = { req ->
                        p2Saving = true
                        p2Vm.restockDraft(req) { r ->
                            p2Saving = false
                            when (r) {
                                is ShopRepository.SupplierOrderOutcome.Created -> {
                                    if (r.order != null) supplierConfirm = r.order
                                    else appVm.showMessage("Restock draft saved — tap Review & Send")
                                }
                                is ShopRepository.SupplierOrderOutcome.Queued -> appVm.showMessage("Saved on phone — will sync when internet is back")
                                is ShopRepository.SupplierOrderOutcome.Failed -> appVm.showMessage(r.message)
                            }
                        }
                    },
                    onMarkSent = { orderId ->
                        p2Saving = true
                        p2Vm.supplierOrderSent(shopId, orderId) { r ->
                            p2Saving = false
                            appVm.showMessage(outcomeText(r))
                        }
                    },
                    onRetry = { p2Vm.loadSupplierOrders() },
                    onBack = { appVm.back() }
                )
                is Screen.Reports -> ReportsScreen(
                    state = reportsState,
                    chartsState = chartsState,
                    profitState = profitState,
                    peakState = peakState,
                    range = p2Vm.reportsRange,
                    chartDays = p2Vm.chartDays,
                    onRange = { range, from, to -> p2Vm.loadReports(range, from, to) },
                    onChartDays = { p2Vm.loadCharts(it) },
                    onRetry = { p2Vm.loadReports() },
                    onDeadStock = { appVm.navigate(Screen.DeadStock) },
                    onAgeing = { appVm.navigate(Screen.Ageing) },
                    onGstReport = { appVm.navigate(Screen.GstReport()) },
                    onCaReports = { appVm.navigate(Screen.CaReports()) },
                    onBack = { appVm.back() },
                    section = s.section
                )
                is Screen.GstReport -> GstReportScreen(
                    state = gstState,
                    range = p2Vm.gstRange,
                    onRange = { p2Vm.loadGst(it) },
                    onRetry = { p2Vm.loadGst() },
                    onOpenSettings = { appVm.navigate(Screen.Settings) },
                    onBack = { appVm.back() },
                    section = s.section
                )
                is Screen.CaReports -> CaReportsScreen(
                    state = accountingState,
                    caState = caExportState,
                    ledgerState = ledgerState,
                    range = p2Vm.accountingRange,
                    ledgerAccount = ledgerAccount,
                    onRange = { p2Vm.loadAccounting(it) },
                    onLoadLedger = { account ->
                        ledgerAccount = account
                        p2Vm.loadLedger(account)
                    },
                    onRetry = { p2Vm.loadAccounting() },
                    onBack = { appVm.back() },
                    section = s.section
                )
                Screen.Bcoin -> BcoinScreen(
                    state = bcoinState,
                    coinName = me?.setting("coin_name")?.ifBlank { "Bcoin" } ?: "Bcoin",
                    coinsOutstanding = dashboard?.coinsOutstanding ?: 0,
                    coinValue = me?.setting("coin_value")?.toDoubleOrNull()?.takeIf { it > 0 } ?: 0.5,
                    onLookup = { homeVm.lookupCoins(it) },
                    onGift = { phone, coins, name, note, done -> homeVm.giftCoins(phone, coins, name, note, done) },
                    onRetry = { homeVm.loadBcoin() },
                    onBack = { appVm.back() },
                    onMessage = { appVm.showMessage(it) },
                    me = me,
                    onSaveCoinSettings = { values, done ->
                        scope.launch {
                            when (val r = appVm.repo.updateSettings(values)) {
                                is ApiResult.Ok -> {
                                    homeVm.loadBcoin()
                                    appVm.refreshAll(showErrors = false)
                                    done(null)
                                }
                                is ApiResult.Err -> done(r.message)
                            }
                        }
                    }
                )
                is Screen.Coupons -> CouponsScreen(
                    state = couponsState,
                    openCreate = s.openCreate,
                    categories = me?.cats?.map { it.name }?.filter { it.isNotBlank() } ?: items.map { it.category }.filter { it.isNotBlank() }.distinct(),
                    items = items,
                    onSave = { id, req, done -> homeVm.saveCoupon(id, req, done) },
                    onDelete = { id, done -> homeVm.deleteCoupon(id, done) },
                    onRetry = { homeVm.loadCoupons() },
                    onBack = { appVm.back() },
                    onMessage = { appVm.showMessage(it) }
                )
                Screen.AiTools -> AiToolsScreen(
                    state = aiState,
                    items = items,
                    onDescription = { name, productId, done ->
                        homeVm.aiDescription(com.bagbulshops.app.data.api.AiDescriptionRequest(productId = productId, name = name)) { r, err -> done(r?.description, err) }
                    },
                    onTags = { name, done ->
                        homeVm.aiTags(com.bagbulshops.app.data.api.AiTagsRequest(name)) { r, err -> done(r?.tags, err) }
                    },
                    onReply = { question, productId, done ->
                        homeVm.aiReply(com.bagbulshops.app.data.api.AiReplyRequest(question, productId)) { r, err -> done(r?.reply, err) }
                    },
                    onBanner = { offer, done ->
                        homeVm.aiBanner(com.bagbulshops.app.data.api.AiBannerRequest(offer)) { r, err -> done(r?.let { it.title + "\n" + it.text }, err) }
                    },
                    onSocialPost = { productId, done ->
                        homeVm.aiSocialPost(com.bagbulshops.app.data.api.AiSocialPostRequest(productId)) { r, err -> done(r?.text, r?.share?.whatsapp, err) }
                    },
                    onRetry = { homeVm.loadAiTools() },
                    onBack = { appVm.back() },
                    onMessage = { appVm.showMessage(it) }
                )
                Screen.Users -> UsersScreen(
                    state = usersState,
                    onAddWebsiteUser = { req, done -> homeVm.addWebsiteUser(req, done) },
                    onAddNormalUser = { appVm.navigate(Screen.Khata) },
                    onUserClick = { user ->
                        val pid = user.partyId
                        if (pid != null && pid > 0) appVm.navigate(Screen.PartyDetail(pid))
                        else appVm.showMessage("Website customer — add the same mobile in Khata to open the full profile")
                    },
                    onRetry = { homeVm.loadUsers() },
                    onBack = { appVm.back() },
                    onMessage = { appVm.showMessage(it) }
                )
                Screen.Quotations -> QuotationsScreen(
                    state = quotationsState,
                    onNew = { appVm.navigate(Screen.QuotationNew) },
                    onOpen = { appVm.navigate(Screen.QuotationDetail(it)) },
                    onRetry = { homeVm.loadQuotations() },
                    onBack = { appVm.back() }
                )
                Screen.QuotationNew -> QuotationNewScreen(
                    items = items,
                    onCreate = { req, done -> homeVm.createQuotation(req, done) },
                    onCreated = { id -> appVm.replaceTop(Screen.QuotationDetail(id)) },
                    onBack = { appVm.back() },
                    onMessage = { appVm.showMessage(it) }
                )
                is Screen.QuotationDetail -> QuotationDetailScreen(
                    state = quotationDetailState,
                    shopName = shopName,
                    onConvert = { payMode, done -> homeVm.convertQuotation(s.quotationId, payMode, done) },
                    onOpenBill = { appVm.replaceTop(Screen.BillDetail(it)) },
                    onRetry = { homeVm.loadQuotationDetail(s.quotationId) },
                    onBack = { appVm.back() },
                    onMessage = { appVm.showMessage(it) }
                )
                Screen.OnlineStore -> OnlineStoreScreen(
                    me = me,
                    todayOrders = dashboard?.todayOrders ?: 0,
                    openOrders = dashboard?.pending ?: newOrderCount,
                    todayOrdersAmount = dashboard?.todayOrdersAmount ?: 0.0,
                    crowd = aiState.crowd.data,
                    onSaveSettings = { values, done ->
                        scope.launch {
                            when (val r = appVm.repo.updateSettings(values)) {
                                is ApiResult.Ok -> { appVm.refreshAll(showErrors = false); done(null) }
                                is ApiResult.Err -> done(r.message)
                            }
                        }
                    },
                    onOpenOrders = { appVm.navigate(Screen.Orders) },
                    onOpenItems = { appVm.navigate(Screen.Items) },
                    onCoupons = { appVm.navigate(Screen.Coupons()) },
                    onBcoin = { appVm.navigate(Screen.Bcoin) },
                    onSettings = { appVm.navigate(Screen.Settings) },
                    onBack = { appVm.back() },
                    onMessage = { appVm.showMessage(it) }
                )
                Screen.DeadStock -> DeadStockScreen(
                    state = deadstockState,
                    days = p2Vm.deadstockDays,
                    onDays = { p2Vm.loadDeadstock(it) },
                    onRetry = { p2Vm.loadDeadstock() },
                    onItemClick = { appVm.navigate(Screen.ItemEdit(it)) },
                    onBack = { appVm.back() },
                    offPct = com.bagbulshops.app.domain.StoreFeatureMath.deadOffPct(me?.setting("dead_off_pct") ?: ""),
                    discountingId = discountingId,
                    onDiscount = { itemId ->
                        discountingId = itemId
                        p2Vm.deadstockDiscount(itemId, com.bagbulshops.app.domain.StoreFeatureMath.deadOffPct(me?.setting("dead_off_pct") ?: "")) { err, pct ->
                            discountingId = null
                            appVm.showMessage(err ?: "Item is on ${pct.toInt()}% clearance sale for 14 days")
                        }
                    }
                )
                Screen.Poster -> PosterScreen(
                    shopName = shopName,
                    storeUrl = me?.storeUrl ?: "",
                    headline = me?.setting("poster_headline") ?: "",
                    dealOn = me?.setting("poster_deal_on") != "0",
                    defaultSize = me?.setting("poster_size") ?: "a4",
                    items = items,
                    onBack = { appVm.back() },
                    onMessage = { appVm.showMessage(it) }
                )
                Screen.Combos -> CombosScreen(
                    state = combosState,
                    items = items,
                    comboOn = me?.setting("combo_on") != "0",
                    onRetry = { p2Vm.loadCombos() },
                    onCreate = { req, done -> p2Vm.createCombo(req, done) },
                    onDelete = { id, done -> p2Vm.deleteCombo(id, done) },
                    onBack = { appVm.back() },
                    onMessage = { appVm.showMessage(it) }
                )
                Screen.Sales -> SalesScreen(
                    state = salesState,
                    cats = me?.cats ?: emptyList(),
                    items = items,
                    onRetry = { p2Vm.loadSalesEvents() },
                    onCreate = { req, done -> p2Vm.createSalesEvent(req, done) },
                    onDelete = { id, done -> p2Vm.deleteSalesEvent(id, done) },
                    onBack = { appVm.back() },
                    onMessage = { appVm.showMessage(it) }
                )
                Screen.AbandonedCarts -> AbandonedCartsScreen(
                    state = cartsState,
                    shopName = shopName,
                    storeUrl = me?.storeUrl ?: "",
                    onRetry = { p2Vm.loadAbandonedCarts() },
                    onBack = { appVm.back() }
                )
                Screen.Referrals -> ReferralsScreen(
                    state = referralsState,
                    shopName = shopName,
                    storeUrl = me?.storeUrl ?: "",
                    referCoinsText = me?.setting("refer_friend_coins")?.ifBlank { me?.setting("refer_coins") ?: "" } ?: "",
                    onRetry = { p2Vm.loadReferrals() },
                    onBack = { appVm.back() }
                )
                Screen.Ageing -> AgeingScreen(
                    state = ageingState,
                    onRetry = { p2Vm.loadAgeing() },
                    onPartyClick = { appVm.navigate(Screen.PartyDetail(it)) },
                    onBack = { appVm.back() }
                )
                Screen.Returns -> ReturnsScreen(
                    state = returnsState,
                    returnOn = returnOn,
                    onRetry = { p2Vm.loadReturns() },
                    onNewReturn = { appVm.navigate(Screen.ReturnPickBill) },
                    onOpenSettings = { appVm.navigate(Screen.Settings) },
                    onBack = { appVm.back() }
                )
                Screen.ReturnPickBill -> ReturnPickBillScreen(
                    bills = bills,
                    onPick = { appVm.navigate(Screen.ReturnNew(it)) },
                    onBack = { appVm.back() }
                )
                is Screen.ReturnNew -> ReturnNewScreen(
                    detail = returnDetail,
                    loading = returnLoading,
                    returnOn = returnOn,
                    returnDays = returnDays,
                    saving = p2Saving,
                    onSave = { payload ->
                        p2Saving = true
                        p2Vm.createReturn(shopId, payload) { r ->
                            p2Saving = false
                            when (r) {
                                is ShopRepository.WriteOutcome.Saved -> {
                                    if (payload.refundMode == "exchange") {
                                        billingVm.clearCart()
                                        appVm.replaceTop(Screen.NewBill())
                                        appVm.showMessage("Return saved — now make the exchange bill")
                                    } else {
                                        appVm.showMessage("Return saved")
                                        appVm.back()
                                    }
                                    appVm.refreshAll(showErrors = false)
                                }
                                is ShopRepository.WriteOutcome.Queued -> {
                                    appVm.showMessage("Saved on phone — will sync when internet is back")
                                    appVm.back()
                                }
                                is ShopRepository.WriteOutcome.Failed -> appVm.showMessage(r.message)
                            }
                        }
                    },
                    onBack = { appVm.back() }
                )
                Screen.EmiList -> EmiListScreen(
                    state = emiState,
                    saving = p2Saving,
                    onRetry = { p2Vm.loadEmiPlans() },
                    onPay = { plan, amount ->
                        p2Saving = true
                        p2Vm.emiPay(shopId, plan, amount) { r ->
                            p2Saving = false
                            appVm.showMessage(outcomeText(r))
                            if (r is ShopRepository.WriteOutcome.Saved) appVm.refreshAll(showErrors = false)
                        }
                    },
                    onBack = { appVm.back() }
                )
                is Screen.EmiCreate -> EmiCreateScreen(
                    detail = emiDetail,
                    loading = emiLoading,
                    saving = p2Saving,
                    onCreate = { months ->
                        p2Saving = true
                        p2Vm.emiCreate(shopId, s.billId, months) { r ->
                            p2Saving = false
                            when (r) {
                                is ShopRepository.WriteOutcome.Failed -> appVm.showMessage(r.message)
                                else -> {
                                    appVm.showMessage(outcomeText(r))
                                    appVm.replaceTop(Screen.EmiList)
                                    appVm.refreshAll(showErrors = false)
                                }
                            }
                        }
                    },
                    onBack = { appVm.back() }
                )
                Screen.PendingSync -> PendingSyncScreen(
                    pendingBills = pendingBills,
                    pendingActions = pendingActions,
                    onRetryBill = { ref ->
                        scope.launch {
                            appVm.repo.retryPending(ref)
                            appVm.refreshAll(showErrors = false)
                        }
                    },
                    onDiscardBill = { ref -> scope.launch { appVm.repo.discardPending(ref) } },
                    onRetryAction = { ref ->
                        scope.launch {
                            appVm.repo.retryAction(ref)
                            appVm.refreshAll(showErrors = false)
                        }
                    },
                    onDiscardAction = { ref -> scope.launch { appVm.repo.discardAction(ref) } },
                    onSyncNow = { syncEverything() },
                    onBack = { appVm.back() }
                )
            }
        }
    }

    if (showBusinessSwitch) {
        ModalBottomSheet(onDismissRequest = { showBusinessSwitch = false }) {
            Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                SheetHeader("Switch business") { showBusinessSwitch = false }
                Text("Each business has its own stock, bills and khata.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                Spacer(Modifier.height(12.dp))
                (me?.businesses ?: emptyList()).forEach { business ->
                    AppCard(onClick = {
                        showBusinessSwitch = false
                        if (!business.active) appVm.switchBusiness(business.id)
                    }) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(
                                Modifier.size(42.dp).clip(CircleShape).background(if (business.active) DokanlyColors.Maroon else DokanlyColors.MaroonSoft),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    business.name.trim().firstOrNull()?.uppercase() ?: "B",
                                    color = if (business.active) Color.White else DokanlyColors.Maroon,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text(business.name, fontWeight = FontWeight.Bold)
                                Text(business.slug, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            }
                            if (business.active) {
                                Text("Current", color = DokanlyColors.Green, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                }
                Spacer(Modifier.height(6.dp))
                Text(
                    "Add a new business from the web app (More → Open web app). It will appear here automatically.",
                    color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                )
                Spacer(Modifier.height(18.dp))
            }
        }
    }
}

@Composable
private fun BottomBar(screen: Screen, newOrderCount: Int, onTab: (Screen) -> Unit) {
    Surface(color = DokanlyColors.Card, shadowElevation = 8.dp) {
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceAround,
            verticalAlignment = Alignment.CenterVertically
        ) {
            TabItem(Icons.Filled.Home, "Home", screen == Screen.Home, 0) { onTab(Screen.Home) }
            TabItem(Icons.Filled.ReceiptLong, "Bills", screen == Screen.Bills || screen is Screen.BillDetail, 0) { onTab(Screen.Bills) }
            // Center raised Sale button
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Box(
                    Modifier.size(52.dp).clip(CircleShape).background(DokanlyColors.Maroon).clickable { onTab(Screen.NewBill()) },
                    contentAlignment = Alignment.Center
                ) {
                    Icon(Icons.Filled.PointOfSale, contentDescription = "New sale", tint = Color.White, modifier = Modifier.size(26.dp))
                }
                Text("Sale", color = DokanlyColors.Maroon, fontSize = 11.sp, fontWeight = FontWeight.Bold)
            }
            TabItem(Icons.Filled.Construction, "Tools", screen == Screen.Tools, newOrderCount) { onTab(Screen.Tools) }
            TabItem(Icons.Filled.MenuBook, "Khata", screen == Screen.Khata || screen == Screen.KhataSuppliers || screen is Screen.PartyDetail, 0) { onTab(Screen.Khata) }
            TabItem(Icons.Filled.MoreHoriz, "More", screen == Screen.More, 0) { onTab(Screen.More) }
        }
    }
}

@Composable
private fun TabItem(icon: ImageVector, label: String, selected: Boolean, badge: Int, onClick: () -> Unit) {
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = Modifier.clip(CircleShape).clickable { onClick() }.padding(horizontal = 8.dp, vertical = 2.dp)
    ) {
        Box {
            Icon(
                icon,
                contentDescription = label,
                tint = if (selected) DokanlyColors.Maroon else DokanlyColors.Muted,
                modifier = Modifier.size(24.dp)
            )
            CountBadge(badge, Modifier.align(Alignment.TopEnd))
        }
        Text(label, color = if (selected) DokanlyColors.Maroon else DokanlyColors.Muted, fontSize = 11.sp, fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal)
    }
}
