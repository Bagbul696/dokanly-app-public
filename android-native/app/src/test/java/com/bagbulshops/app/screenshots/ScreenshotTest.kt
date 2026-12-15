package com.bagbulshops.app.screenshots

import app.cash.paparazzi.DeviceConfig
import app.cash.paparazzi.Paparazzi
import com.bagbulshops.app.data.api.AccountingResponse
import com.bagbulshops.app.data.api.AgeingDataDto
import com.bagbulshops.app.data.api.AgeingPartyDto
import com.bagbulshops.app.data.api.AgeingResponse
import com.bagbulshops.app.data.api.BillDetailResponse
import com.bagbulshops.app.data.api.BillItemDto
import com.bagbulshops.app.data.api.BillRowDto
import com.bagbulshops.app.data.api.BsAssetsDto
import com.bagbulshops.app.data.api.BsDto
import com.bagbulshops.app.data.api.BsLiabilitiesDto
import com.bagbulshops.app.data.api.BucketsDto
import com.bagbulshops.app.data.api.BusinessDto
import com.bagbulshops.app.data.api.CashBankDto
import com.bagbulshops.app.data.api.CashflowDto
import com.bagbulshops.app.data.api.ChartDayDto
import com.bagbulshops.app.data.api.ChartsResponse
import com.bagbulshops.app.data.api.DashboardResponse
import com.bagbulshops.app.data.api.DayCloseResponse
import com.bagbulshops.app.data.api.DaybookDayDto
import com.bagbulshops.app.data.api.DaybookEntryDto
import com.bagbulshops.app.data.api.DeadStockItemDto
import com.bagbulshops.app.data.api.DeadStockResponse
import com.bagbulshops.app.data.api.DuesDto
import com.bagbulshops.app.data.api.EmiPlanDto
import com.bagbulshops.app.data.api.EmiResponse
import com.bagbulshops.app.data.api.ExpenseDto
import com.bagbulshops.app.data.api.ExpensesResponse
import com.bagbulshops.app.data.api.GstDataDto
import com.bagbulshops.app.data.api.GstResponse
import com.bagbulshops.app.data.api.Gstr1Dto
import com.bagbulshops.app.data.api.Gstr3bDto
import com.bagbulshops.app.data.api.GstrBucketDto
import com.bagbulshops.app.data.api.HsnRowDto
import com.bagbulshops.app.data.api.LedgerResponse
import com.bagbulshops.app.data.api.LedgerRowDto
import com.bagbulshops.app.data.api.LowStockItemDto
import com.bagbulshops.app.data.api.MeResponse
import com.bagbulshops.app.data.api.MoneyExpenseDto
import com.bagbulshops.app.data.api.MoneyRecentDto
import com.bagbulshops.app.data.api.MoneyResponse
import com.bagbulshops.app.data.api.OrderDto
import com.bagbulshops.app.data.api.OrderItemDto
import com.bagbulshops.app.data.api.PeakHourDto
import com.bagbulshops.app.data.api.PayAttemptDto
import com.bagbulshops.app.data.api.PeakResponse
import com.bagbulshops.app.data.api.PlDto
import com.bagbulshops.app.data.api.PortalDocDto
import com.bagbulshops.app.data.api.ProductProfitDto
import com.bagbulshops.app.data.api.ProductProfitResponse
import com.bagbulshops.app.data.api.PurchaseRowDto
import com.bagbulshops.app.data.api.PurchasesResponse
import com.bagbulshops.app.data.api.ReportDto
import com.bagbulshops.app.data.api.ReportPart
import com.bagbulshops.app.data.api.ReportsResponse
import com.bagbulshops.app.data.api.ReturnDto
import com.bagbulshops.app.data.api.ReturnsResponse
import com.bagbulshops.app.data.api.ShopDto
import com.bagbulshops.app.data.api.StockSummaryDto
import com.bagbulshops.app.data.api.StockValueDto
import com.bagbulshops.app.data.api.SupplierOrderDto
import com.bagbulshops.app.data.api.SupplierOrdersResponse
import com.bagbulshops.app.data.api.TbDto
import com.bagbulshops.app.data.api.TbRowDto
import com.bagbulshops.app.data.api.TopItemDto
import com.bagbulshops.app.data.api.UserDto
import com.bagbulshops.app.data.local.BillEntity
import com.bagbulshops.app.data.local.ItemEntity
import com.bagbulshops.app.data.local.PartyEntity
import com.bagbulshops.app.data.local.PendingActionEntity
import com.bagbulshops.app.data.local.PendingBillEntity
import com.bagbulshops.app.data.api.AiPredictionResponse
import com.bagbulshops.app.data.api.CoinBalanceResponse
import com.bagbulshops.app.data.api.CoinCfgDto
import com.bagbulshops.app.data.api.CoinHistoryResponse
import com.bagbulshops.app.data.api.CoinLeaderDto
import com.bagbulshops.app.data.api.CoinLeaderboardResponse
import com.bagbulshops.app.data.api.CoinHistoryRow
import com.bagbulshops.app.data.api.CouponDto
import com.bagbulshops.app.data.api.CouponsResponse
import com.bagbulshops.app.data.api.CrowdResponse
import com.bagbulshops.app.data.api.FestivalRow
import com.bagbulshops.app.data.api.FestivalPlanResponse
import com.bagbulshops.app.data.api.ItemDetailResponse
import com.bagbulshops.app.data.api.ItemDto
import com.bagbulshops.app.data.api.MoodOfferResponse
import com.bagbulshops.app.data.api.PredictionDto
import com.bagbulshops.app.data.api.QuotationDetailResponse
import com.bagbulshops.app.data.api.QuotationDto
import com.bagbulshops.app.data.api.QuotationItemDto
import com.bagbulshops.app.data.api.QuotationsResponse
import com.bagbulshops.app.data.api.ShopUserDto
import com.bagbulshops.app.data.api.SmartShelfRow
import com.bagbulshops.app.data.api.SmartShelfResponse
import com.bagbulshops.app.data.api.UsersResponse
import com.bagbulshops.app.data.api.UsersStatsDto
import com.bagbulshops.app.ui.BillingState
import com.bagbulshops.app.ui.CalcLine
import com.bagbulshops.app.ui.CartLine
import com.bagbulshops.app.ui.HomeExtrasViewModel
import com.bagbulshops.app.ui.LoadState
import com.bagbulshops.app.ui.PayViewModel
import com.bagbulshops.app.ui.screens.AgeingScreen
import com.bagbulshops.app.ui.screens.BillDetailScreen
import com.bagbulshops.app.ui.screens.BillsScreen
import com.bagbulshops.app.ui.screens.CaReportsScreen
import com.bagbulshops.app.ui.screens.CalcBillScreen
import com.bagbulshops.app.ui.screens.CashBookScreen
import com.bagbulshops.app.ui.screens.CollectPaymentScreen
import com.bagbulshops.app.ui.screens.PaymentsHistoryScreen
import com.bagbulshops.app.ui.screens.DayCloseScreen
import com.bagbulshops.app.ui.screens.DeadStockScreen
import com.bagbulshops.app.ui.screens.EmiCreateScreen
import com.bagbulshops.app.ui.screens.EmiListScreen
import com.bagbulshops.app.ui.screens.ExpensesScreen
import com.bagbulshops.app.ui.screens.GstReportScreen
import com.bagbulshops.app.ui.screens.HomeScreen
import com.bagbulshops.app.ui.screens.ItemsScreen
import com.bagbulshops.app.ui.screens.KhataScreen
import com.bagbulshops.app.ui.screens.LoginScreen
import com.bagbulshops.app.ui.screens.MoneyScreen
import com.bagbulshops.app.ui.screens.MoreScreen
import com.bagbulshops.app.ui.screens.NewBillScreen
import com.bagbulshops.app.ui.screens.OrdersScreen
import com.bagbulshops.app.ui.screens.PaymentEntryScreen
import com.bagbulshops.app.ui.screens.PendingSyncScreen
import com.bagbulshops.app.ui.screens.PurchaseNewScreen
import com.bagbulshops.app.ui.screens.PurchasesScreen
import com.bagbulshops.app.ui.screens.ReportsScreen
import com.bagbulshops.app.ui.screens.ReturnNewScreen
import com.bagbulshops.app.ui.screens.ReturnsScreen
import com.bagbulshops.app.ui.screens.SettingsScreen
import com.bagbulshops.app.ui.screens.AiToolsScreen
import com.bagbulshops.app.ui.screens.BcoinScreen
import com.bagbulshops.app.ui.screens.CouponsScreen
import com.bagbulshops.app.ui.screens.ItemEditScreen
import com.bagbulshops.app.ui.screens.OnlineStoreScreen
import com.bagbulshops.app.ui.screens.QuotationDetailScreen
import com.bagbulshops.app.ui.screens.QuotationNewScreen
import com.bagbulshops.app.ui.screens.QuotationsScreen
import com.bagbulshops.app.ui.screens.SupplierOrdersScreen
import com.bagbulshops.app.ui.screens.ToolsScreen
import com.bagbulshops.app.ui.screens.UsersScreen
import com.bagbulshops.app.ui.theme.DokanlyTheme
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import org.junit.Rule
import org.junit.Test

private val now = System.currentTimeMillis()

private fun sampleMe() = MeResponse(
    ok = true,
    version = "2.0.4",
    user = UserDto(1, "Bagbul", "9000000001"),
    shop = ShopDto(1, "bagbul-shops", "BAGBUL SHOPS"),
    storeUrl = "https://dokanlyapp.pages.dev/s/bagbul-shops",
    businesses = listOf(BusinessDto(1, "bagbul-shops", "BAGBUL SHOPS", true))
)

private fun sampleDashboard() = DashboardResponse(
    ok = true,
    today = ReportDto(
        online = ReportPart(orders = 3, sales = 1250.0, profit = 300.0),
        counter = ReportPart(bills = 12, sales = 8450.0, cash = 5000.0, upi = 2500.0, due = 950.0, profit = 2100.0),
        sales = 9700.0, profit = 2400.0, expenses = 200.0, netProfit = 2200.0
    ),
    dues = DuesDto(collect = 3250.0, pay = 1800.0),
    lowTotal = 4,
    outOfStockTotal = 2,
    stockSummary = StockSummaryDto(items = 23, lowTotal = 4, outOfStockTotal = 2),
    stockValue = StockValueDto(items = 23, pieces = 412.0, buyValue = 38500.0, sellValue = 54900.0),
    collectCount = 6,
    payCount = 2,
    todayOrders = 3,
    todayOrdersAmount = 1250.0,
    pending = 2,
    coinsOutstanding = 850,
    couponsActive = 3,
    recent = listOf(
        com.bagbulshops.app.data.api.RecentBillDto(3, 3, "Rahim", 463.0, "cash", "ok", now),
        com.bagbulshops.app.data.api.RecentBillDto(2, 2, null, 270.0, "due", "ok", now - 3600_000),
        com.bagbulshops.app.data.api.RecentBillDto(1, 1, "Test", 1.0, "cash", "ok", now - 7200_000)
    )
)

private fun sampleItems() = listOf(
    ItemEntity(1, 1, "AAA Out Cable", "Cable", 149.0, 90.0, 199.0, 0, 0, 3, "8901234567890", 1, null, 0, false, "[]", now),
    ItemEntity(2, 1, "Data Cable TC", "Cable", 149.0, 90.0, 199.0, 8, 8, 3, "8901234567891", 1, 102L, 2, false, "[]", now),
    ItemEntity(3, 1, "Chargebal Bulb", "Light", 463.0, 300.0, 599.0, 25, 25, 5, "8901234567892", 1, 103L, 0, false, "[]", now),
    ItemEntity(4, 1, "Cotton Saree", "Saree", 549.0, 350.0, 799.0, 2, 2, 3, null, 1, 104L, 0, false, "[]", now),
    ItemEntity(5, 1, "2.0A OG Charger", "Charger", 299.0, 180.0, 399.0, 0, 0, 3, null, 1, null, 0, false, "[]", now)
)

private fun samplePhotoBitmaps(): Map<Long, android.graphics.Bitmap> {
    fun bmp(color: Int): android.graphics.Bitmap {
        val b = android.graphics.Bitmap.createBitmap(96, 96, android.graphics.Bitmap.Config.ARGB_8888)
        b.eraseColor(color)
        return b
    }
    return mapOf(
        102L to bmp(android.graphics.Color.rgb(37, 99, 235)),
        103L to bmp(android.graphics.Color.rgb(245, 158, 11)),
        104L to bmp(android.graphics.Color.rgb(190, 24, 93)),
        105L to bmp(android.graphics.Color.rgb(21, 128, 61))
    )
}

private fun sampleBills() = listOf(
    BillEntity(3, 1, 3, "Rahim", "9876543210", 463.0, 463.0, 0.0, "cash", "ok", "", now),
    BillEntity(2, 1, 2, "Karim", "9876543211", 270.0, 100.0, 170.0, "due", "ok", "calc", now - 3600_000),
    BillEntity(1, 1, 1, "", "", 1.0, 1.0, 0.0, "cash", "ok", "", now - 7200_000)
)

private fun sampleParties() = listOf(
    PartyEntity(1, 1, "customer", "Rahim Uddin", "9876543210", 1250.0, 40.0, false, now),
    PartyEntity(2, 1, "customer", "Karim Sheikh", "9876543211", 170.0, 10.0, false, now),
    PartyEntity(3, 1, "customer", "Suman Das", "9876543212", 0.0, 0.0, false, now),
    PartyEntity(4, 1, "supplier", "Kolkata Traders", "9876543213", 1800.0, 0.0, false, now)
)

private fun sampleOrders() = listOf(
    OrderDto(
        id = 5, no = "BP1005", name = "Amina Khatun", phone = "9876543214",
        itemsTotal = 463.0, total = 463.0, payMethod = "cod", payStatus = "cod", status = "placed",
        createdAt = now, items = listOf(OrderItemDto(1, 3, "Chargebal Bulb", 1, 463.0))
    ),
    OrderDto(
        id = 4, no = "BP1004", name = "Rahim Uddin", phone = "9876543210",
        itemsTotal = 298.0, total = 298.0, payMethod = "upi", payStatus = "paid", status = "confirmed",
        createdAt = now - 3600_000, items = listOf(OrderItemDto(2, 2, "Data Cable TC", 2, 149.0, 1, "Type-C"))
    )
)

private fun sampleMeGst() = MeResponse(
    ok = true,
    version = "2.0.5",
    user = UserDto(1, "Bagbul", "9000000001"),
    shop = ShopDto(1, "bagbul-shops", "BAGBUL SHOPS"),
    settings = buildJsonObject {
        put("shop_name", "BAGBUL SHOPS")
        put("upi_id", "9000000001@upi")
        put("gst_on", "1")
        put("gstin", "19ABCDE1234F1Z5")
        put("gst_rate", "18")
        put("gst_inclusive", "0")
        put("invoice_prefix", "INV-")
        put("return_on", "1")
        put("return_days", "7")
    },
    storeUrl = "https://dokanlyapp.pages.dev/s/bagbul-shops",
    businesses = listOf(BusinessDto(1, "bagbul-shops", "BAGBUL SHOPS", true))
)

private fun sampleMeGateway() = MeResponse(
    ok = true,
    version = "3.3.0",
    user = UserDto(1, "Bagbul", "9000000001"),
    shop = ShopDto(1, "bagbul-shops", "BAGBUL SHOPS"),
    settings = buildJsonObject {
        put("shop_name", "BAGBUL SHOPS")
        put("upi_id", "9000000001@upi")
        put("upi_name", "BAGBUL SHOPS")
        put("pay_method", "freeqr")
        put("pay_receiver", "bharatpe")
        put("pay_auto_limit", "0")
        put("pay_alert_token_set", true)
        put("return_on", "1")
        put("return_days", "7")
    },
    storeUrl = "https://dokanlyapp.pages.dev/s/bagbul-shops",
    businesses = listOf(BusinessDto(1, "bagbul-shops", "BAGBUL SHOPS", true))
)

private fun sampleMoney() = MoneyResponse(
    ok = true,
    paymentIn = 4250.0, paymentOut = 1800.0, expense = 650.0, net = 1800.0,
    collected = 9700.0, billCount = 12, onlinePaid = 1250.0, onlineCount = 3,
    dues = DuesDto(collect = 3250.0, pay = 1800.0),
    recent = listOf(
        MoneyRecentDto(-1250.0, "payment", "Baki paid", now, "Rahim Uddin", "customer"),
        MoneyRecentDto(-800.0, "paid", "Goods payment", now - 3600_000, "Kolkata Traders", "supplier")
    ),
    expenses = listOf(
        MoneyExpenseDto(200.0, "Tea & Food", "Tea for customers", now),
        MoneyExpenseDto(450.0, "Transport", "Van fare", now - 7200_000)
    ),
    cashBank = CashBankDto(8500.0, 6200.0, 14700.0, true, "Calculated from bills, payments and expenses")
)

private fun sampleAgeingData() = AgeingDataDto(
    receivables = BucketsDto(3250.0, 1800.0, 900.0, 350.0, 200.0),
    payables = BucketsDto(1800.0, 1200.0, 600.0, 0.0, 0.0),
    parties = listOf(
        AgeingPartyDto(1, "Rahim Uddin", "customer", "9876543210", 1250.0, BucketsDto(1250.0, 900.0, 350.0, 0.0, 0.0), 45),
        AgeingPartyDto(2, "Karim Sheikh", "customer", "9876543211", 170.0, BucketsDto(170.0, 170.0, 0.0, 0.0, 0.0), 5),
        AgeingPartyDto(4, "Kolkata Traders", "supplier", "9876543213", 1800.0, BucketsDto(1800.0, 1200.0, 600.0, 0.0, 0.0), 40)
    )
)

private fun sampleGstData() = GstDataDto(
    gstOn = true, gstin = "19ABCDE1234F1Z5", rate = 18.0, inclusive = false,
    gstr1 = Gstr1Dto(42, 85000.0, 15300.0, 7650.0, 7650.0, GstrBucketDto(5, 20000.0, 3600.0), GstrBucketDto(37, 65000.0, 11700.0)),
    gstr3b = Gstr3bDto(15300.0, 85000.0, 4200.0, 11100.0, 38000.0),
    hsn = listOf(
        HsnRowDto("8544", 120.0, 18000.0, 3240.0, 1620.0, 1620.0, 18.0),
        HsnRowDto("5208", 30.0, 15000.0, 750.0, 375.0, 375.0, 5.0)
    ),
    einvoice = PortalDocDto(
        "GST-ready — preview only. Portal submission needs your GST portal login.",
        buildJsonObject {
            put("DocDtls", buildJsonObject { put("No", "INV-42") })
            put("ValDtls", buildJsonObject { put("TotInvVal", 1062.0) })
            put("BuyerDtls", buildJsonObject { put("Gstin", "19XYZAB5678C1Z9") })
        }
    ),
    eway = PortalDocDto("Not needed for bills under ₹50,000", null)
)

private fun sampleAccounting() = AccountingResponse(
    ok = true, range = "month",
    pl = PlDto(125000.0, 18000.0, 82000.0, 43000.0, 6500.0, 36500.0),
    tb = TbDto(
        rows = listOf(
            TbRowDto("Cash", 8500.0, 0.0, 8500.0),
            TbRowDto("Sales", 0.0, 125000.0, -125000.0),
            TbRowDto("Receivables (Baki)", 3250.0, 0.0, 3250.0)
        ),
        totalDebit = 140000.0, totalCredit = 140000.0
    ),
    bs = BsDto(BsAssetsDto(14700.0, 3250.0, 38500.0), BsLiabilitiesDto(1800.0, 900.0, 120.0, 0.0, 0.0), 56450.0, 2820.0, 53630.0),
    cashflow = CashflowDto(97000.0, 65000.0, 55000.0, 30000.0, 12000.0, 32000.0),
    daybook = listOf(
        DaybookDayDto(
            "2026-12-08", 5000.0, 2500.0, 1250.0, 950.0, 1200.0,
            listOf(
                DaybookEntryDto(now, "Cash", "Sales", 5000.0, "Counter sales", "sale"),
                DaybookEntryDto(now, "Expenses", "Cash", 200.0, "Tea & Food", "expense")
            )
        ),
        DaybookDayDto(
            "2026-12-07", 4200.0, 1800.0, 900.0, 600.0, 800.0,
            listOf(DaybookEntryDto(now - 86400_000, "Cash", "Sales", 4200.0, "Counter sales", "sale"))
        )
    ),
    accounts = listOf("Cash", "UPI/Bank", "Sales", "Receivables (Baki)", "Payables", "Expenses"),
    ageing = sampleAgeingData(),
    gst = sampleGstData(),
    cashBank = CashBankDto(8500.0, 6200.0, 14700.0, true, "Calculated from bills, payments and expenses"),
    note = "Cash + Bank is calculated from bills, payments and expenses. Day Book shows the same entries your CA sees."
)

private fun sampleExpenses() = ExpensesResponse(
    ok = true,
    expenses = listOf(
        ExpenseDto(3, 1, "Tea & Food", 200.0, "Tea for customers", null, now, now),
        ExpenseDto(2, 1, "Transport", 450.0, "Van fare to market", null, now - 7200_000, now),
        ExpenseDto(1, 1, "Rent", 3000.0, "December rent", null, now - 86400_000, now)
    ),
    total = 3650.0,
    byCategory = mapOf("Tea & Food" to 200.0, "Transport" to 450.0, "Rent" to 3000.0),
    categories = listOf("Rent", "Electricity", "Transport", "Packing", "Tea & Food", "Repair", "Salary Advance", "Marketing", "Other")
)

private fun sampleDayClose() = DayCloseResponse(
    ok = true, day = "2026-12-08", openingCash = 3200.0, sales = 9700.0, cash = 5000.0, upi = 2500.0,
    dueGiven = 950.0, duesReceived = 1250.0, supplierPaid = 800.0, expenses = 650.0,
    netProfit = 2200.0, bills = 12, orders = 3, expectedCash = 8000.0
)

private fun samplePurchases() = PurchasesResponse(
    ok = true,
    rows = listOf(
        PurchaseRowDto(20, 300.0, "Purchase", now, "Chargebal Bulb", "Kolkata Traders"),
        PurchaseRowDto(50, 90.0, "Purchase", now - 86400_000, "Data Cable TC", "Kolkata Traders"),
        PurchaseRowDto(5, 350.0, "Purchase", now - 172800_000, "Cotton Saree", null)
    )
)

private fun sampleSupplierOrders() = SupplierOrdersResponse(
    ok = true,
    orders = listOf(
        SupplierOrderDto(
            2, 1, 4, "[{\"name\":\"Chargebal Bulb\",\"qty\":20},{\"name\":\"Data Cable TC\",\"qty\":50}]",
            "Namaskar Kolkata Traders,\nPlease send:\n• Chargebal Bulb × 20\n• Data Cable TC × 50\n— BAGBUL SHOPS",
            "draft", null, now, "Kolkata Traders", "9876543213"
        ),
        SupplierOrderDto(
            1, 1, 4, "[{\"name\":\"Cotton Saree\",\"qty\":10}]",
            "Namaskar Kolkata Traders,\nPlease send:\n• Cotton Saree × 10\n— BAGBUL SHOPS",
            "sent", now - 86400_000, now - 86400_000, "Kolkata Traders", "9876543213"
        )
    )
)

private fun samplePendingOrderAction() = PendingActionEntity(
    "act-1", 1, "supplier_order_create",
    "{\"supplierName\":\"Kolkata Traders\",\"supplierPhone\":\"9876543213\",\"items\":[{\"name\":\"2.0A OG Charger\",\"qty\":30}]}",
    "Order to Kolkata Traders", "PENDING", null, 0, null, now
)

private fun sampleReports() = ReportsResponse(
    ok = true,
    report = ReportDto(
        online = ReportPart(orders = 3, sales = 1250.0, profit = 300.0),
        counter = ReportPart(bills = 12, sales = 8450.0, cash = 5000.0, upi = 2500.0, due = 950.0, profit = 2100.0),
        sales = 9700.0, profit = 2400.0, expenses = 650.0, netProfit = 1750.0,
        top = listOf(TopItemDto("Chargebal Bulb", 12.0, 5556.0), TopItemDto("Data Cable TC", 30.0, 4470.0))
    ),
    stock = StockValueDto(23, 412.0, 38500.0, 54900.0),
    dues = DuesDto(collect = 3250.0, pay = 1800.0),
    low = listOf(LowStockItemDto(4, "Cotton Saree", 2, 2, 3, null, 10)),
    lowTotal = 4, outOfStockTotal = 2,
    text = "BAGBUL SHOPS report: Sales ₹9,700, Profit ₹2,400"
)

private fun sampleCharts() = ChartsResponse(
    ok = true,
    daily = listOf(
        ChartDayDto("2026-12-02", 6200.0, 1500.0, 9, 2),
        ChartDayDto("2026-12-03", 7100.0, 1750.0, 10, 2),
        ChartDayDto("2026-12-04", 5800.0, 1400.0, 8, 1),
        ChartDayDto("2026-12-05", 8400.0, 2100.0, 12, 3),
        ChartDayDto("2026-12-06", 9200.0, 2300.0, 13, 3),
        ChartDayDto("2026-12-07", 7600.0, 1900.0, 11, 2),
        ChartDayDto("2026-12-08", 9700.0, 2400.0, 12, 3)
    )
)

private fun sampleProfit() = ProductProfitResponse(
    ok = true,
    items = listOf(
        ProductProfitDto("Chargebal Bulb", 12.0, 5556.0, 3600.0, 1956.0, 35.2),
        ProductProfitDto("Data Cable TC", 30.0, 4470.0, 2700.0, 1770.0, 39.6),
        ProductProfitDto("Cotton Saree", 4.0, 2196.0, 1400.0, 796.0, 36.2)
    )
)

private fun samplePeak() = PeakResponse(
    ok = true,
    hours = (0..23).map { PeakHourDto(it, when (it) { 19 -> 9; 18 -> 7; 20 -> 6; 11 -> 5; else -> 1 }) },
    peakHour = 19, peakBills = 9
)

private fun sampleGst() = GstResponse(
    ok = true, range = "month", gstOn = true, gstin = "19ABCDE1234F1Z5", rate = 18.0, inclusive = false,
    gstr1 = Gstr1Dto(42, 85000.0, 15300.0, 7650.0, 7650.0, GstrBucketDto(5, 20000.0, 3600.0), GstrBucketDto(37, 65000.0, 11700.0)),
    gstr3b = Gstr3bDto(15300.0, 85000.0, 4200.0, 11100.0, 38000.0),
    hsn = listOf(
        HsnRowDto("8544", 120.0, 18000.0, 3240.0, 1620.0, 1620.0, 18.0),
        HsnRowDto("5208", 30.0, 15000.0, 750.0, 375.0, 375.0, 5.0)
    ),
    einvoice = PortalDocDto(
        "GST-ready — preview only. Portal submission needs your GST portal login.",
        buildJsonObject {
            put("DocDtls", buildJsonObject { put("No", "INV-42") })
            put("ValDtls", buildJsonObject { put("TotInvVal", 1062.0) })
            put("BuyerDtls", buildJsonObject { put("Gstin", "19XYZAB5678C1Z9") })
        }
    ),
    eway = PortalDocDto("Not needed for bills under ₹50,000", null)
)

private fun sampleDeadStock() = DeadStockResponse(
    ok = true, days = 30, count = 3, totalStuck = 8900.0,
    items = listOf(
        DeadStockItemDto(7, "Old Phone Cover", "Cover", 40, 80.0, 149.0, 3200.0, null, 75),
        DeadStockItemDto(8, "Winter Cap", "Cloth", 25, 120.0, 199.0, 3000.0, now - 40 * 86400_000L, 40),
        DeadStockItemDto(9, "USB Fan", "Gadget", 18, 150.0, 249.0, 2700.0, now - 35 * 86400_000L, 35)
    )
)

private fun sampleAgeing() = AgeingResponse(
    ok = true,
    receivables = BucketsDto(3250.0, 1800.0, 900.0, 350.0, 200.0),
    payables = BucketsDto(1800.0, 1200.0, 600.0, 0.0, 0.0),
    parties = sampleAgeingData().parties
)

private fun sampleReturns() = ReturnsResponse(
    ok = true,
    returns = listOf(
        ReturnDto(
            2, 1, 3, null, 1, "Rahim Uddin", "9876543210",
            "[{\"product_id\":3,\"variant_id\":null,\"variant_name\":null,\"name\":\"Chargebal Bulb\",\"qty\":1,\"price\":463.0}]",
            463.0, "cash", "Bulb not working", "ok", now
        ),
        ReturnDto(
            1, 1, 2, null, null, null, null,
            "[{\"product_id\":2,\"variant_id\":1,\"variant_name\":\"Type-C\",\"name\":\"Data Cable TC\",\"qty\":1,\"price\":149.0}]",
            149.0, "wallet", null, "ok", now - 86400_000
        )
    )
)

private fun sampleEmi() = EmiResponse(
    ok = true,
    plans = listOf(
        EmiPlanDto(3, 1, 1, 10, 3000.0, 6, 1000.0, now - 5 * 86400_000L, "active", now - 35 * 86400_000L, "Rahim Uddin", "9876543210"),
        EmiPlanDto(2, 1, 2, 9, 1180.0, 3, 393.33, now + 2 * 86400_000L, "active", now - 28 * 86400_000L, "Karim Sheikh", "9876543211"),
        EmiPlanDto(1, 1, 1, 8, 590.0, 3, 590.0, now - 10 * 86400_000L, "done", now - 100 * 86400_000L, "Rahim Uddin", "9876543210")
    )
)

private fun sampleGstBillDetail() = BillDetailResponse(
    ok = true,
    bill = BillRowDto(
        id = 42, no = 42, partyId = 1, customerName = "Rahim Uddin", phone = "9876543210",
        subtotal = 900.0, discount = 0.0, total = 1062.0, payMode = "due", paid = 62.0, due = 1000.0,
        status = "ok", createdAt = now, invoiceNo = "INV-42",
        taxJson = "{\"taxable\":900.0,\"tax\":162.0,\"cgst\":81.0,\"sgst\":81.0,\"total\":1062.0,\"rate\":18.0}",
        gstin = "19ABCDE1234F1Z5"
    ),
    items = listOf(BillItemDto(1, 3, null, null, "Chargebal Bulb", 2, 450.0)),
    url = "https://dokanlyapp.pages.dev/b/test42", upiLink = "upi://pay?pa=shop@upi&am=1000", upiAmount = 1000.0
)

private fun sampleReturnBillDetail() = BillDetailResponse(
    ok = true,
    bill = BillRowDto(
        id = 3, no = 3, partyId = 1, customerName = "Rahim Uddin", phone = "9876543210",
        subtotal = 1075.0, total = 1075.0, payMode = "cash", paid = 1075.0, due = 0.0,
        status = "ok", createdAt = now
    ),
    items = listOf(
        BillItemDto(1, 3, null, null, "Chargebal Bulb", 2, 463.0),
        BillItemDto(2, 2, 1, "Type-C", "Data Cable TC", 1, 149.0)
    ),
    url = "https://dokanlyapp.pages.dev/b/test3", upiLink = "", upiAmount = 0.0
)

private fun sampleEmiBillDetail() = BillDetailResponse(
    ok = true,
    bill = BillRowDto(
        id = 9, no = 9, partyId = 2, customerName = "Karim Sheikh", phone = "9876543211",
        subtotal = 590.0, total = 590.0, payMode = "due", paid = 0.0, due = 590.0,
        status = "ok", createdAt = now
    ),
    items = listOf(BillItemDto(1, 3, null, null, "Chargebal Bulb", 1, 463.0), BillItemDto(2, 2, null, null, "Data Cable TC", 1, 127.0)),
    url = "https://dokanlyapp.pages.dev/b/test9", upiLink = "upi://pay?pa=shop@upi&am=590", upiAmount = 590.0
)

class ScreenshotTest {
    @get:Rule
    val paparazzi = Paparazzi(deviceConfig = DeviceConfig.NEXUS_5)

    @Test fun login() = paparazzi.snapshot {
        DokanlyTheme {
            LoginScreen(
                initialMobile = "9000000001", busy = false, error = null,
                googleClientId = "test-client.apps.googleusercontent.com",
                onLogin = { _, _ -> }
            )
        }
    }

    @Test fun loginError() = paparazzi.snapshot {
        DokanlyTheme {
            LoginScreen(
                initialMobile = "owner@example.com", busy = false, error = "Wrong email or password",
                googleClientId = "test-client.apps.googleusercontent.com",
                onLogin = { _, _ -> }
            )
        }
    }

    @Test fun signup() = paparazzi.snapshot {
        DokanlyTheme {
            com.bagbulshops.app.ui.screens.SignupScreen(busy = false, error = null, onSignup = {}, onBackToLogin = {})
        }
    }

    @Test fun home() = paparazzi.snapshot {
        DokanlyTheme {
            HomeScreen(
                me = sampleMeGst(), dashboard = sampleDashboard(),
                crowd = CrowdResponse(ok = true, liveCustomers = 4, ordersLastHour = 2, meter = "Busy"),
                newOrderCount = 2, pendingSyncCount = 0, online = true,
                onSwitchBusiness = {}, onOpenOrders = {}, onNewBill = {}, onPurchase = {},
                onAddItem = {}, onOpenKhata = {}, onOpenKhataSuppliers = {}, onOpenLowStock = {}, onOpenItems = {},
                onUsers = {}, onQuotation = {}, onMoney = {}, onReturn = {}, onBcoin = {}, onAiTools = {},
                onCoupons = {}, onCouponCreate = {}, onGstSection = {}, onCaSection = {}, onStockReport = {},
                onOnlineStore = {}, onSettings = {}, onSyncNow = {}
            )
        }
    }

    @Test fun bills() = paparazzi.snapshot {
        DokanlyTheme { BillsScreen(bills = sampleBills(), pendingBills = emptyList(), onBillClick = {}, onRetryPending = {}, onDiscardPending = {}) }
    }

    @Test fun billDetail() = paparazzi.snapshot {
        DokanlyTheme {
            BillDetailScreen(
                detail = BillDetailResponse(
                    ok = true,
                    bill = BillRowDto(id = 2, no = 2, customerName = "Karim", phone = "9876543211", subtotal = 270.0, total = 270.0, payMode = "due", paid = 100.0, due = 170.0, createdAt = now),
                    items = listOf(BillItemDto(1, null, null, null, "3 × 50", 1, 150.0), BillItemDto(2, null, null, null, "Amount ₹120", 1, 120.0)),
                    url = "https://dokanlyapp.pages.dev/b/test", upiLink = "upi://pay?pa=shop@upi&am=170", upiAmount = 170.0
                ),
                loading = false, shopName = "BAGBUL SHOPS", shopPhone = "9000000001",
                printerWidthMm = 58, printerAddress = "", onBack = {}, onVoid = {}, onMessage = {}
            )
        }
    }

    @Test fun newBill() = paparazzi.snapshot {
        DokanlyTheme {
            NewBillScreen(
                items = sampleItems(),
                state = BillingState(cart = listOf(CartLine(2, 1, "Data Cable TC", "Type-C", 149.0, 2, 5, photoId = 102L))),
                variantsOf = { emptyList() },
                onAddItem = { _, _ -> }, onScanCode = { _, _ -> }, onSetQty = { _, _ -> }, onSetPrice = { _, _ -> },
                onRemoveLine = {}, onDiscount = {}, onPayMode = {}, onPaid = {}, onSplitCash = {}, onSplitUpi = {},
                onCustomer = {}, onPhone = {}, onNote = {}, onSave = {}, onBack = {}, scannerPreviewOnly = true,
                photoBitmaps = samplePhotoBitmaps()
            )
        }
    }

    @Test fun newBillCalc() = paparazzi.snapshot {
        DokanlyTheme {
            NewBillScreen(
                items = sampleItems(),
                state = BillingState(
                    cart = listOf(CartLine(3, null, "Chargebal Bulb", null, 463.0, 1, 25, photoId = 103L)),
                    calcLines = listOf(CalcLine("3x50", 150.0), CalcLine("120", 120.0)), calcInput = "2×80"
                ),
                variantsOf = { emptyList() },
                onAddItem = { _, _ -> }, onScanCode = { _, _ -> }, onSetQty = { _, _ -> }, onSetPrice = { _, _ -> },
                onRemoveLine = {}, onDiscount = {}, onPayMode = {}, onPaid = {}, onSplitCash = {}, onSplitUpi = {},
                onCustomer = {}, onPhone = {}, onNote = {}, onSave = {}, onBack = {}, scannerPreviewOnly = true,
                initialCalcMode = true, onCalcKey = {}, onRemoveCalcLine = {},
                photoBitmaps = samplePhotoBitmaps()
            )
        }
    }

    @Test fun calcBill() = paparazzi.snapshot {
        DokanlyTheme {
            CalcBillScreen(
                state = BillingState(calcLines = listOf(CalcLine("3x50", 150.0), CalcLine("120", 120.0)), calcInput = "2×80"),
                onKey = {}, onRemoveLine = {}, onDiscount = {}, onPayMode = {}, onPaid = {}, onSplitCash = {}, onSplitUpi = {},
                onCustomer = {}, onPhone = {}, onNote = {}, onSave = {}, onBack = {}
            )
        }
    }

    @Test fun items() = paparazzi.snapshot {
        DokanlyTheme {
            ItemsScreen(items = sampleItems(), categories = listOf("Cable", "Light", "Saree", "Charger"), onItemClick = {}, onAddItem = {}, onBack = {}, photoBitmaps = samplePhotoBitmaps())
        }
    }

    @Test fun itemEditPhotos() = paparazzi.snapshot {
        DokanlyTheme {
            ItemEditScreen(
                itemId = 3,
                detail = ItemDetailResponse(
                    ok = true,
                    item = ItemDto(
                        id = 3, name = "Chargebal Bulb", category = "Light", photos = listOf(103L, 105L),
                        buyPrice = 300.0, sellPrice = 463.0, mrp = 599.0, stock = 25, effectiveStock = 25,
                        lowStock = 5, barcode = "8901234567892", active = 1
                    )
                ),
                loading = false, saving = false,
                onSave = {}, onDelete = {}, onStockInOut = {}, onBack = {},
                photoUploading = false, onUploadPhoto = { _, _ -> },
                photoBitmaps = samplePhotoBitmaps()
            )
        }
    }

    @Test fun khata() = paparazzi.snapshot {
        DokanlyTheme { KhataScreen(parties = sampleParties(), dues = null, onPartyClick = {}, onAddParty = { _, _, _, _, _ -> }, saving = false) }
    }

    @Test fun orders() = paparazzi.snapshot {
        DokanlyTheme { OrdersScreen(orders = sampleOrders(), onOrderClick = {}, onBack = {}) }
    }

    @Test fun tools() = paparazzi.snapshot {
        DokanlyTheme { ToolsScreen(onLowStock = {}, onStockInOut = {}, onLabels = {}, onItems = {}, onOrders = {}, onOpenWeb = {}) }
    }

    @Test fun more() = paparazzi.snapshot {
        DokanlyTheme {
            MoreScreen(
                me = sampleMe(), pendingSyncCount = 1, onSwitchBusiness = {}, onSettings = {}, onPrinter = {},
                onHelp = {}, onAbout = {}, onSyncNow = {}, onOpenWeb = {}, onLogout = {}
            )
        }
    }

    @Test fun money() = paparazzi.snapshot {
        DokanlyTheme {
            MoneyScreen(
                state = LoadState(data = sampleMoney()), range = "today", onRange = {}, onRetry = {},
                onPaymentIn = {}, onPaymentOut = {}, onExpenses = {}, onCashBook = {}, onDayClose = {}, onBack = {}
            )
        }
    }

    @Test fun cashBook() = paparazzi.snapshot {
        DokanlyTheme {
            CashBookScreen(state = LoadState(data = sampleAccounting()), range = "month", onRange = {}, onRetry = {}, onBack = {})
        }
    }

    @Test fun paymentEntry() = paparazzi.snapshot {
        DokanlyTheme {
            PaymentEntryScreen(outgoing = false, parties = sampleParties(), saving = false, onSave = { _, _, _, _ -> }, onBack = {})
        }
    }

    @Test fun expenses() = paparazzi.snapshot {
        DokanlyTheme {
            ExpensesScreen(
                state = LoadState(data = sampleExpenses()), range = "week", onRange = {}, onRetry = {},
                saving = false, onSaveExpense = { _, _ -> }, onDeleteExpense = {}, onBack = {}
            )
        }
    }

    @Test fun dayClose() = paparazzi.snapshot {
        DokanlyTheme {
            DayCloseScreen(
                state = LoadState(data = sampleDayClose()), day = "2026-12-08", onDayChange = {}, onRetry = {},
                saving = false, onSave = { _, _ -> }, onBack = {}
            )
        }
    }

    @Test fun purchaseNew() = paparazzi.snapshot {
        DokanlyTheme {
            PurchaseNewScreen(
                items = sampleItems(), variantsOf = { emptyList() },
                suppliers = sampleParties().filter { it.type == "supplier" },
                saving = false, onSave = {}, onBack = {}
            )
        }
    }

    @Test fun purchases() = paparazzi.snapshot {
        DokanlyTheme {
            PurchasesScreen(state = LoadState(data = samplePurchases()), onRetry = {}, onNewPurchase = {}, onBack = {})
        }
    }

    @Test fun supplierOrders() = paparazzi.snapshot {
        DokanlyTheme {
            SupplierOrdersScreen(
                state = LoadState(data = sampleSupplierOrders()),
                pendingActions = listOf(samplePendingOrderAction()),
                items = sampleItems(),
                suppliers = sampleParties().filter { it.type == "supplier" },
                saving = false, confirmOrder = null, onDismissConfirm = {},
                onCreateOrder = {}, onRestock = {}, onMarkSent = {}, onRetry = {}, onBack = {}
            )
        }
    }

    @Test fun reports() = paparazzi.snapshot {
        DokanlyTheme {
            ReportsScreen(
                state = LoadState(data = sampleReports()),
                chartsState = LoadState(data = sampleCharts()),
                profitState = LoadState(data = sampleProfit()),
                peakState = LoadState(data = samplePeak()),
                range = "today", chartDays = 7, onRange = { _, _, _ -> }, onChartDays = {}, onRetry = {},
                onDeadStock = {}, onAgeing = {}, onGstReport = {}, onCaReports = {}, onBack = {}
            )
        }
    }

    @Test fun gstReport() = paparazzi.snapshot {
        DokanlyTheme {
            GstReportScreen(state = LoadState(data = sampleGst()), range = "month", onRange = {}, onRetry = {}, onOpenSettings = {}, onBack = {})
        }
    }

    @Test fun caReports() = paparazzi.snapshot {
        DokanlyTheme {
            CaReportsScreen(
                state = LoadState(data = sampleAccounting()),
                caState = LoadState(data = sampleAccounting()),
                ledgerState = LoadState(
                    data = LedgerResponse(
                        ok = true, account = "Cash",
                        rows = listOf(
                            LedgerRowDto(now, "Counter sales", "sale", 5000.0, 0.0, 8500.0),
                            LedgerRowDto(now, "Tea & Food", "expense", 0.0, 200.0, 8300.0)
                        ),
                        balance = 8300.0
                    )
                ),
                range = "month", ledgerAccount = "Cash", onRange = {}, onLoadLedger = {}, onRetry = {}, onBack = {}
            )
        }
    }

    @Test fun deadStock() = paparazzi.snapshot {
        DokanlyTheme {
            DeadStockScreen(state = LoadState(data = sampleDeadStock()), days = 30, onDays = {}, onRetry = {}, onItemClick = {}, onBack = {})
        }
    }

    @Test fun ageing() = paparazzi.snapshot {
        DokanlyTheme {
            AgeingScreen(state = LoadState(data = sampleAgeing()), onRetry = {}, onPartyClick = {}, onBack = {})
        }
    }

    @Test fun returns() = paparazzi.snapshot {
        DokanlyTheme {
            ReturnsScreen(state = LoadState(data = sampleReturns()), returnOn = true, onRetry = {}, onNewReturn = {}, onOpenSettings = {}, onBack = {})
        }
    }

    @Test fun returnNew() = paparazzi.snapshot {
        DokanlyTheme {
            ReturnNewScreen(detail = sampleReturnBillDetail(), loading = false, returnOn = true, returnDays = 7, saving = false, onSave = {}, onBack = {})
        }
    }

    @Test fun emiList() = paparazzi.snapshot {
        DokanlyTheme {
            EmiListScreen(state = LoadState(data = sampleEmi()), saving = false, onRetry = {}, onPay = { _, _ -> }, onBack = {})
        }
    }

    @Test fun emiCreate() = paparazzi.snapshot {
        DokanlyTheme {
            EmiCreateScreen(detail = sampleEmiBillDetail(), loading = false, saving = false, onCreate = {}, onBack = {})
        }
    }

    @Test fun billDetailGst() = paparazzi.snapshot {
        DokanlyTheme {
            BillDetailScreen(
                detail = sampleGstBillDetail(),
                loading = false, shopName = "BAGBUL SHOPS", shopPhone = "9000000001",
                printerWidthMm = 58, printerAddress = "", onBack = {}, onVoid = {}, onMessage = {},
                customerGstin = "19XYZAB5678C1Z9",
                hsnByProductId = mapOf(3L to "8544"),
                returnOn = true,
                shopAddress = "Demo Town, Demo District",
                billNote = "Thank you! Visit again."
            )
        }
    }

    @Test fun settings() = paparazzi.snapshot {
        DokanlyTheme {
            SettingsScreen(
                me = sampleMeGst(), notifyOrders = true, saving = false,
                onSave = {}, onNotifyChange = {}, onOpenWeb = {}, onBack = {},
                notifyEmi = true, onNotifyEmiChange = {}
            )
        }
    }

    @Test fun collectWaiting() = paparazzi.snapshot {
        DokanlyTheme {
            CollectPaymentScreen(
                state = PayViewModel.CollectState(
                    loading = false, attemptId = 42, provider = "freeqr",
                    amountPay = 500.37, amountBase = 500.0,
                    upiLink = "upi://pay?pa=9000000001@upi&pn=BAGBUL%20SHOPS&am=500.37&cu=INR",
                    expiresAt = now + 272_000, status = "waiting", billId = 12
                ),
                title = "Collect payment", subtitle = "Bill #12",
                tickClock = false,
                onBack = {}, onConfirmManual = {}, onCancel = {}, onRetry = {},
                onPrintBill = {}, onDone = {}, onMessage = {}
            )
        }
    }

    @Test fun collectSuccess() = paparazzi.snapshot {
        DokanlyTheme {
            CollectPaymentScreen(
                state = PayViewModel.CollectState(
                    loading = false, attemptId = 42, provider = "freeqr",
                    amountPay = 500.37, amountBase = 500.0,
                    upiLink = "upi://pay?pa=9000000001@upi&am=500.37",
                    status = "paid", utr = "123456789012", billId = 12
                ),
                title = "Collect payment", subtitle = "Bill #12",
                tickClock = false,
                onBack = {}, onConfirmManual = {}, onCancel = {}, onRetry = {},
                onPrintBill = {}, onDone = {}, onMessage = {}
            )
        }
    }

    @Test fun collectExpired() = paparazzi.snapshot {
        DokanlyTheme {
            CollectPaymentScreen(
                state = PayViewModel.CollectState(
                    loading = false, attemptId = 42, provider = "freeqr",
                    amountPay = 500.37, amountBase = 500.0, status = "expired", billId = 12
                ),
                title = "Collect payment", subtitle = "Bill #12",
                tickClock = false,
                onBack = {}, onConfirmManual = {}, onCancel = {}, onRetry = {},
                onPrintBill = {}, onDone = {}, onMessage = {}
            )
        }
    }

    @Test fun paymentsHistory() = paparazzi.snapshot {
        DokanlyTheme {
            PaymentsHistoryScreen(
                state = PayViewModel.AttemptsState(
                    loading = false,
                    attempts = listOf(
                        PayAttemptDto(3, "bill", "Bill #12", "freeqr", 500.0, 500.37, "waiting", null, now, 0),
                        PayAttemptDto(2, "order", "Order BP1005", "paytm", 463.0, 463.0, "paid", "123456789012", now - 3600_000, now - 3540_000),
                        PayAttemptDto(1, "bill", "Bill #9", "freeqr", 270.0, 270.11, "expired", null, now - 86400_000, 0)
                    )
                ),
                onRetry = {}, onConfirm = {}, onCancel = {}, onBack = {}
            )
        }
    }

    @Test fun settingsGateway() = paparazzi.snapshot {
        DokanlyTheme {
            SettingsScreen(
                me = sampleMeGateway(), notifyOrders = true, saving = false,
                onSave = {}, onNotifyChange = {}, onOpenWeb = {}, onBack = {},
                notifyEmi = true, onNotifyEmiChange = {},
                payGmailLastAt = now - 3600_000, payGmailLastStatus = "matched"
            )
        }
    }

    @Test fun pendingSync() = paparazzi.snapshot {
        DokanlyTheme {
            PendingSyncScreen(
                pendingBills = listOf(PendingBillEntity("bill-1", 1, "{}", "Bill #4 — ₹463 (Rahim)", 463.0, "PENDING", null, 1, now)),
                pendingActions = listOf(
                    PendingActionEntity("act-2", 1, "expense_create", "{}", "Expense ₹200 — Tea & Food", "PENDING", null, 0, null, now),
                    PendingActionEntity("act-3", 1, "party_pay", "{}", "Payment in ₹500 — Rahim Uddin", "FAILED", "Payment amount is more than the balance", 2, null, now)
                ),
                onRetryBill = {}, onDiscardBill = {}, onRetryAction = {}, onDiscardAction = {}, onSyncNow = {}, onBack = {}
            )
        }
    }

    @Test fun bcoin() = paparazzi.snapshot {
        DokanlyTheme {
            BcoinScreen(
                state = HomeExtrasViewModel.BcoinState(
                    leaders = LoadState(data = CoinLeaderboardResponse(ok = true, leaders = listOf(
                        CoinLeaderDto("9876543210", 240.0), CoinLeaderDto("9876543211", 180.0), CoinLeaderDto("9876543212", 95.0)
                    ))),
                    lookup = LoadState(data = CoinHistoryResponse(ok = true, balance = 240.0, history = listOf(
                        CoinHistoryRow(2, 25.0, 240.0, "earn", "Bill #3", now, "BAGBUL SHOPS"),
                        CoinHistoryRow(1, -50.0, 215.0, "redeem", "Bill #2 discount", now - 86400_000, "BAGBUL SHOPS")
                    ))),
                    balance = LoadState(data = CoinBalanceResponse(ok = true, balance = 240.0, cfg = CoinCfgDto())),
                    lookupPhone = "9876543210"
                ),
                coinName = "Bcoin", coinsOutstanding = 850, coinValue = 0.5,
                onLookup = {}, onGift = { _, _, _, _, _ -> }, onRetry = {}, onBack = {}, onMessage = {}
            )
        }
    }

    @Test fun coupons() = paparazzi.snapshot {
        DokanlyTheme {
            CouponsScreen(
                state = LoadState(data = CouponsResponse(ok = true, coupons = listOf(
                    CouponDto(id = 1, code = "EID10", kind = "percent", value = 10.0, minOrder = 500.0, active = true, usedCount = 12),
                    CouponDto(id = 2, code = "FREEDEL", kind = "ship", value = 0.0, minOrder = 999.0, active = true, usedCount = 4),
                    CouponDto(id = 3, code = "OLD50", kind = "flat", value = 50.0, minOrder = 300.0, active = false, usedCount = 30)
                ))),
                openCreate = false,
                categories = listOf("Cable", "Light", "Saree"),
                items = sampleItems(),
                onSave = { _, _, _ -> }, onDelete = { _, _ -> }, onRetry = {}, onBack = {}, onMessage = {}
            )
        }
    }

    @Test fun couponsCreate() = paparazzi.snapshot {
        DokanlyTheme {
            CouponsScreen(
                state = LoadState(data = CouponsResponse(ok = true, coupons = emptyList())),
                openCreate = true,
                categories = listOf("Cable", "Light", "Saree"),
                items = sampleItems(),
                onSave = { _, _, _ -> }, onDelete = { _, _ -> }, onRetry = {}, onBack = {}, onMessage = {}
            )
        }
    }

    @Test fun aiTools() = paparazzi.snapshot {
        DokanlyTheme {
            AiToolsScreen(
                state = HomeExtrasViewModel.AiState(
                    prediction = LoadState(data = AiPredictionResponse(
                        ok = true, avgDay = 9700.0,
                        prediction = PredictionDto(ok = true, trend = "up", next7 = 72400.0, note = "Sales are growing — keep fast items in stock."),
                        advice = "Chargebal Bulb is selling fast. Keep 20+ pieces ready."
                    )),
                    shelf = LoadState(data = SmartShelfResponse(ok = true, eyeLevel = listOf(
                        SmartShelfRow("Chargebal Bulb", "Best seller this week"),
                        SmartShelfRow("Data Cable TC", "High margin, sells daily")
                    ), note = "Keep these at eye level near the counter.")),
                    festival = LoadState(data = FestivalPlanResponse(ok = true, plan = listOf(
                        FestivalRow("Cotton Saree", 42.0, 60.0), FestivalRow("Chargebal Bulb", 35.0, 50.0)
                    ), note = "Based on last 60 days sales.")),
                    mood = LoadState(data = MoodOfferResponse(ok = true, title = "Rainy day offer ☔", text = "10% off on all bulbs today!")),
                    crowd = LoadState(data = CrowdResponse(ok = true, liveCustomers = 4, ordersLastHour = 2, meter = "Busy"))
                ),
                items = sampleItems(),
                onDescription = { _, _, _ -> }, onTags = { _, _ -> }, onReply = { _, _, _ -> },
                onBanner = { _, _ -> }, onSocialPost = { _, _ -> },
                onRetry = {}, onBack = {}, onMessage = {}
            )
        }
    }

    @Test fun users() = paparazzi.snapshot {
        DokanlyTheme {
            UsersScreen(
                state = LoadState(data = UsersResponse(
                    ok = true,
                    users = listOf(
                        ShopUserDto(phone = "9876543210", name = "Rahim Uddin", email = "rahim@example.com", partyId = 1, orders = 3, baki = 1250.0, coins = 240.0, normal = true, website = true, khata = true, type = "both", badge = "Both · Khata"),
                        ShopUserDto(phone = "9876543214", name = "Amina Khatun", email = "amina@example.com", orders = 1, coins = 40.0, website = true, type = "website", badge = "Website"),
                        ShopUserDto(phone = "9876543211", name = "Karim Sheikh", partyId = 2, baki = 170.0, coins = 95.0, normal = true, type = "normal", badge = "Normal")
                    ),
                    stats = UsersStatsDto(total = 3, website = 2, normal = 2)
                )),
                onAddWebsiteUser = { _, _ -> }, onAddNormalUser = {}, onUserClick = {},
                onRetry = {}, onBack = {}, onMessage = {}
            )
        }
    }

    @Test fun onlineStore() = paparazzi.snapshot {
        DokanlyTheme {
            OnlineStoreScreen(
                me = sampleMeGateway(), todayOrders = 3, openOrders = 2, todayOrdersAmount = 1250.0,
                crowd = CrowdResponse(ok = true, liveCustomers = 4, ordersLastHour = 2, meter = "Busy"),
                onSaveSettings = { _, _ -> }, onOpenOrders = {}, onOpenItems = {}, onCoupons = {},
                onBcoin = {}, onSettings = {}, onBack = {}, onMessage = {}
            )
        }
    }

    @Test fun quotations() = paparazzi.snapshot {
        DokanlyTheme {
            QuotationsScreen(
                state = LoadState(data = QuotationsResponse(ok = true, quotations = listOf(
                    QuotationDto(id = 2, no = 2, customerName = "Rahim Uddin", phone = "9876543210", subtotal = 926.0, discount = 26.0, total = 900.0, status = "open", validTill = now + 7 * 86400_000, itemsN = 2, createdAt = now),
                    QuotationDto(id = 1, no = 1, customerName = "Karim Sheikh", subtotal = 549.0, total = 549.0, status = "converted", validTill = now + 86400_000, convertedBillId = 3, itemsN = 1, createdAt = now - 86400_000)
                ))),
                onNew = {}, onOpen = {}, onRetry = {}, onBack = {}
            )
        }
    }

    @Test fun quotationNew() = paparazzi.snapshot {
        DokanlyTheme {
            QuotationNewScreen(
                items = sampleItems(),
                onCreate = { _, _ -> }, onCreated = {}, onBack = {}, onMessage = {}
            )
        }
    }

    @Test fun quotationDetail() = paparazzi.snapshot {
        DokanlyTheme {
            QuotationDetailScreen(
                state = LoadState(data = QuotationDetailResponse(
                    ok = true,
                    quotation = QuotationDto(id = 2, no = 2, customerName = "Rahim Uddin", phone = "9876543210", subtotal = 926.0, discount = 26.0, total = 900.0, status = "open", validTill = now + 7 * 86400_000, itemsN = 2, createdAt = now),
                    items = listOf(
                        QuotationItemDto(id = 1, productId = 3, name = "Chargebal Bulb", qty = 2.0, price = 463.0)
                    )
                )),
                shopName = "BAGBUL SHOPS",
                onConvert = { _, _ -> }, onOpenBill = {}, onRetry = {}, onBack = {}, onMessage = {}
            )
        }
    }
}
