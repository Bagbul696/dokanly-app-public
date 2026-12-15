package com.bagbulshops.app.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Assessment
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.HourglassEmpty
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import com.bagbulshops.app.data.api.AccountingResponse
import com.bagbulshops.app.data.api.AgeingResponse
import com.bagbulshops.app.data.api.BucketsDto
import com.bagbulshops.app.data.api.ChartsResponse
import com.bagbulshops.app.data.api.DeadStockResponse
import com.bagbulshops.app.data.api.GstResponse
import com.bagbulshops.app.data.api.LedgerResponse
import com.bagbulshops.app.data.api.PeakResponse
import com.bagbulshops.app.data.api.ProductProfitResponse
import com.bagbulshops.app.data.api.ReportsResponse
import com.bagbulshops.app.domain.AgeingMath
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.domain.StockRules
import com.bagbulshops.app.print.ReceiptPdf
import com.bagbulshops.app.ui.LoadState
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.AvatarCircle
import com.bagbulshops.app.ui.components.DividerLine
import com.bagbulshops.app.ui.components.EmptyState
import com.bagbulshops.app.ui.components.InfoRow
import com.bagbulshops.app.ui.components.LoadingBox
import com.bagbulshops.app.ui.components.MoneyText
import com.bagbulshops.app.ui.components.Pill
import com.bagbulshops.app.ui.components.PrimaryButton
import com.bagbulshops.app.ui.components.SecondaryButton
import com.bagbulshops.app.ui.components.SectionTitle
import com.bagbulshops.app.ui.components.fmtDate
import com.bagbulshops.app.ui.theme.DokanlyColors
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import java.io.File

@Composable
private fun KpiCard2(label: String, amount: Double, accent: Color, modifier: Modifier = Modifier) {
    AppCard(modifier) {
        Column {
            Text(label, color = DokanlyColors.Muted, style = MaterialTheme.typography.labelMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(4.dp))
            MoneyText(amount, color = accent, size = 19)
        }
    }
}

// ---------- Reports ----------

@Composable
fun ReportsScreen(
    state: LoadState<ReportsResponse>,
    chartsState: LoadState<ChartsResponse>,
    profitState: LoadState<ProductProfitResponse>,
    peakState: LoadState<PeakResponse>,
    range: String,
    chartDays: Int,
    onRange: (range: String, from: String?, to: String?) -> Unit,
    onChartDays: (Int) -> Unit,
    onRetry: () -> Unit,
    onDeadStock: () -> Unit,
    onAgeing: () -> Unit,
    onGstReport: () -> Unit,
    onCaReports: () -> Unit,
    onBack: () -> Unit,
    section: String = ""
) {
    val context = LocalContext.current
    val listState = rememberLazyListState()
    LaunchedEffect(section, state.data) {
        val idx = com.bagbulshops.app.domain.reportsSectionIndex(section, state.offline)
        if (idx >= 0 && state.data != null) listState.scrollToItem(idx)
    }
    var customFrom by remember { mutableStateOf("") }
    var customTo by remember { mutableStateOf("") }
    val data = state.data

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Reports", if (section.isBlank()) "Sales, profit and stock — in one place" else "Showing: ${com.bagbulshops.app.domain.gstSectionLabel(section)}", onBack)
        Column(Modifier.padding(horizontal = 14.dp)) {
            RangeChips(
                listOf("today" to "Today", "yesterday" to "Yesterday", "month" to "Month", "all" to "All", "custom" to "Custom"),
                range
            ) { r -> if (r != "custom") onRange(r, null, null) else onRange("custom", customFrom.ifBlank { null }, customTo.ifBlank { null }) }
            if (range == "custom") {
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    OutlinedTextField(
                        value = customFrom,
                        onValueChange = { customFrom = it.trim() },
                        label = { Text("From yyyy-mm-dd") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = customTo,
                        onValueChange = { customTo = it.trim() },
                        label = { Text("To yyyy-mm-dd") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                }
                Spacer(Modifier.height(8.dp))
                PrimaryButton(
                    text = "Apply dates",
                    onClick = { onRange("custom", customFrom.ifBlank { null }, customTo.ifBlank { null }) },
                    modifier = Modifier.fillMaxWidth()
                )
            }
            Spacer(Modifier.height(10.dp))
        }
        when {
            state.loading && data == null -> LoadingBox("Loading report…")
            data == null -> LoadErrorCard(state.error ?: "Report could not be loaded. Check your internet and try again.", onRetry)
            else -> {
                val report = data.report
                LazyColumn(state = listState, modifier = Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (state.offline) item { OfflineNote() }
                    item {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            KpiCard2("Sales", report.sales, DokanlyColors.Maroon, Modifier.weight(1f))
                            KpiCard2("Profit", report.profit, DokanlyColors.Green, Modifier.weight(1f))
                        }
                        Spacer(Modifier.height(10.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            KpiCard2("Expenses", report.expenses, DokanlyColors.Orange, Modifier.weight(1f))
                            KpiCard2("Net Profit", report.netProfit, if (report.netProfit >= 0) DokanlyColors.Green else DokanlyColors.Red, Modifier.weight(1f))
                        }
                    }
                    item {
                        SectionTitle("Counter vs Online")
                        AppCard {
                            Column {
                                Text("Counter (shop bills)", fontWeight = FontWeight.Bold)
                                InfoRow("Bills", report.counter.bills.toString())
                                InfoRow("Sales", MoneyFmt.rs(report.counter.sales))
                                InfoRow("Cash", MoneyFmt.rs(report.counter.cash))
                                InfoRow("UPI", MoneyFmt.rs(report.counter.upi))
                                InfoRow("Due given", MoneyFmt.rs(report.counter.due), DokanlyColors.Orange)
                                InfoRow("Profit", MoneyFmt.rs(report.counter.profit), DokanlyColors.Green)
                                DividerLine()
                                Spacer(Modifier.height(6.dp))
                                Text("Online store", fontWeight = FontWeight.Bold)
                                InfoRow("Orders", report.online.orders.toString())
                                InfoRow("Sales", MoneyFmt.rs(report.online.sales))
                                InfoRow("Profit", MoneyFmt.rs(report.online.profit), DokanlyColors.Green)
                            }
                        }
                    }
                    item {
                        SectionTitle("Sales chart")
                        AppCard {
                            Column {
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    PayChip("7 days", chartDays == 7) { onChartDays(7) }
                                    PayChip("30 days", chartDays == 30) { onChartDays(30) }
                                }
                                Spacer(Modifier.height(10.dp))
                                val daily = chartsState.data?.daily ?: emptyList()
                                if (daily.isEmpty()) {
                                    Text("Chart will appear when sales are recorded.", color = DokanlyColors.Muted)
                                } else {
                                    SalesBars(daily.map { it.sales }, daily.map { it.profit })
                                    Spacer(Modifier.height(6.dp))
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text(dayLabel(daily.first().day), color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                        Text("Sales (maroon) · Profit (gold)", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                        Text(dayLabel(daily.last().day), color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                    }
                                }
                            }
                        }
                    }
                    item {
                        SectionTitle("Product profit")
                        val profitItems = profitState.data?.items ?: emptyList()
                        if (profitItems.isNotEmpty()) {
                            val notSet = com.bagbulshops.app.domain.ProfitMath.costNotSetCount(profitItems)
                            AppCard {
                                Column {
                                    InfoRow("Total sales", MoneyFmt.rs(com.bagbulshops.app.domain.ProfitMath.totalSales(profitItems)))
                                    InfoRow(
                                        "Profit (cost known)",
                                        MoneyFmt.rs(com.bagbulshops.app.domain.ProfitMath.totalKnownProfit(profitItems)),
                                        DokanlyColors.Green
                                    )
                                    if (notSet > 0) {
                                        Text(
                                            "$notSet item(s) have no buy price — profit is not counted for them. Add the buy price in Items to see true profit.",
                                            color = DokanlyColors.Orange, style = MaterialTheme.typography.bodySmall
                                        )
                                    }
                                    Spacer(Modifier.height(10.dp))
                                    SecondaryButton(
                                        text = "Share profit CSV",
                                        onClick = {
                                            try {
                                                val dir = File(context.cacheDir, "shared").apply { mkdirs() }
                                                val file = File(dir, "Dokanly-Product-Profit.csv")
                                                file.writeText(com.bagbulshops.app.domain.ProfitMath.csv(profitItems))
                                                shareCsv(context, file, "Product profit")
                                            } catch (e: Exception) {
                                                ReceiptPdf.shareText(context, com.bagbulshops.app.domain.ProfitMath.csv(profitItems), "Product profit")
                                            }
                                        },
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                }
                            }
                        }
                    }
                    run {
                        val profitItems = profitState.data?.items ?: emptyList()
                        if (profitItems.isNotEmpty()) {
                            items(profitItems, key = { it.name }) { p ->
                                AppCard {
                                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                        Column(Modifier.weight(1f)) {
                                            Text(p.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            Text(
                                                "${trimQty(p.qty)} sold · sales ${MoneyFmt.rs(p.sales)}",
                                                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                                            )
                                        }
                                        val known = com.bagbulshops.app.domain.ProfitMath.knownProfit(p)
                                        if (known != null) {
                                            Column(horizontalAlignment = Alignment.End) {
                                                MoneyText(known, color = if (known >= 0) DokanlyColors.Green else DokanlyColors.Red)
                                                p.marginPct?.let { Pill("${trimQty(it)}% margin", DokanlyColors.GoldSoft, Color(0xFF92400E)) }
                                            }
                                        } else {
                                            Column(horizontalAlignment = Alignment.End) {
                                                Pill("Cost not set", DokanlyColors.OrangeSoft, DokanlyColors.Orange)
                                                Text("add buy price", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                    item {
                        val profitItems = profitState.data?.items ?: emptyList()
                        if (profitItems.isEmpty() && report.top.isEmpty()) {
                            AppCard { EmptyState("No product sales in this range", "Sold products with profit will appear here.") }
                        } else if (profitItems.isNotEmpty()) {
                            // Full list is rendered above as lazy rows.
                        } else {
                            AppCard {
                                Column {
                                    report.top.take(10).forEachIndexed { index, t ->
                                        if (index > 0) DividerLine()
                                        Row(Modifier.fillMaxWidth().padding(vertical = 7.dp), verticalAlignment = Alignment.CenterVertically) {
                                            Column(Modifier.weight(1f)) {
                                                Text(t.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                                Text("${trimQty(t.qty)} sold", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                            }
                                            MoneyText(t.amount)
                                        }
                                    }
                                }
                            }
                        }
                    }
                    item {
                        SectionTitle("Stock value")
                        AppCard {
                            Column {
                                InfoRow("Items", data.stock.items.toString())
                                InfoRow("Pieces in stock", trimQty(data.stock.pieces))
                                InfoRow("Buy value", MoneyFmt.rs(data.stock.buyValue))
                                InfoRow("Sell value", MoneyFmt.rs(data.stock.sellValue))
                                Spacer(Modifier.height(6.dp))
                                Text(
                                    StockRules.summaryText(data.lowTotal, data.outOfStockTotal),
                                    color = DokanlyColors.Orange, fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                    item {
                        SectionTitle("Busy hours")
                        val peak = peakState.data
                        AppCard {
                            Column {
                                if (peak == null || peak.hours.isEmpty()) {
                                    Text("Busy-hour chart will appear after bills are made.", color = DokanlyColors.Muted)
                                } else {
                                    Text(
                                        "Busiest: ${hourLabel(peak.peakHour)} · ${peak.peakBills} bills",
                                        fontWeight = FontWeight.Bold, color = DokanlyColors.Maroon
                                    )
                                    Spacer(Modifier.height(10.dp))
                                    val byHour = (0..23).map { h -> peak.hours.firstOrNull { it.hour == h }?.bills ?: 0 }
                                    val maxBills = maxOf(1, byHour.max())
                                    Row(Modifier.fillMaxWidth().height(56.dp), horizontalArrangement = Arrangement.spacedBy(2.dp), verticalAlignment = Alignment.Bottom) {
                                        byHour.forEachIndexed { hour, bills ->
                                            Box(
                                                Modifier.weight(1f)
                                                    .height(maxOf(3, (bills * 52 / maxBills)).dp)
                                                    .clip(RoundedCornerShape(3.dp))
                                                    .background(if (hour == peak.peakHour) DokanlyColors.Maroon else DokanlyColors.Gold)
                                            )
                                        }
                                    }
                                    Spacer(Modifier.height(4.dp))
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("12 AM", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                        Text("12 PM", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                        Text("11 PM", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                    }
                                }
                            }
                        }
                    }
                    item {
                        SectionTitle("More reports")
                        AppCard {
                            Column {
                                MenuRow(Icons.Filled.Inventory2, "Dead Stock", "Items not selling — money stuck in stock") { onDeadStock() }
                                DividerLine()
                                MenuRow(Icons.Filled.HourglassEmpty, "Party Ageing", "How old is each baki?") { onAgeing() }
                                DividerLine()
                                MenuRow(Icons.Filled.Description, "GST Report", "GSTR-1, GSTR-3B, HSN summary") { onGstReport() }
                                DividerLine()
                                MenuRow(Icons.Filled.Assessment, "CA Reports", "P&L, balance sheet, trial balance, CSV export") { onCaReports() }
                            }
                        }
                    }
                    item {
                        Spacer(Modifier.height(6.dp))
                        SecondaryButton(
                            text = "Share report",
                            onClick = {
                                val text = data.text.ifBlank {
                                    "Shop report\nSales: ${MoneyFmt.rs(report.sales)}\nProfit: ${MoneyFmt.rs(report.profit)}\nExpenses: ${MoneyFmt.rs(report.expenses)}\nNet profit: ${MoneyFmt.rs(report.netProfit)}"
                                }
                                ReceiptPdf.shareText(context, text, "Shop report")
                            },
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(Modifier.height(20.dp))
                    }
                }
            }
        }
    }
}

private fun trimQty(v: Double): String = if (v % 1.0 == 0.0) v.toLong().toString() else MoneyFmt.r2(v).toString()

@Composable
private fun SalesBars(sales: List<Double>, profits: List<Double>) {
    val maxSales = maxOf(1.0, sales.maxOrNull() ?: 1.0)
    val maroon = DokanlyColors.Maroon
    val gold = DokanlyColors.Gold
    Canvas(Modifier.fillMaxWidth().height(150.dp)) {
        val n = sales.size.coerceAtLeast(1)
        val slot = size.width / n
        val barW = slot * 0.62f
        sales.forEachIndexed { i, s ->
            val h = (s / maxSales).toFloat() * (size.height - 8f)
            val x = i * slot + (slot - barW) / 2
            drawRect(color = maroon, topLeft = Offset(x, size.height - h), size = Size(barW, h))
            val p = profits.getOrElse(i) { 0.0 }
            if (p > 0) {
                val ph = (p / maxSales).toFloat() * (size.height - 8f)
                drawRect(color = gold, topLeft = Offset(x + barW * 0.22f, size.height - ph), size = Size(barW * 0.56f, ph))
            }
        }
    }
}

// ---------- GST Report ----------

@Composable
fun GstReportScreen(
    state: LoadState<GstResponse>,
    range: String,
    onRange: (String) -> Unit,
    onRetry: () -> Unit,
    onOpenSettings: () -> Unit,
    onBack: () -> Unit,
    section: String = ""
) {
    val context = LocalContext.current
    val data = state.data
    val listState = rememberLazyListState()
    LaunchedEffect(section, data) {
        val idx = com.bagbulshops.app.domain.gstSectionIndex(section, state.offline)
        if (idx >= 0 && data != null && data.gstOn) listState.scrollToItem(idx)
    }
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("GST Report", if (section.isBlank()) "GSTR-1, GSTR-3B and HSN summary" else "Showing: ${com.bagbulshops.app.domain.gstSectionLabel(section)}", onBack)
        Column(Modifier.padding(horizontal = 14.dp)) {
            RangeChips(listOf("month" to "Month", "week" to "Week", "all" to "All"), range, onRange)
            Spacer(Modifier.height(10.dp))
        }
        when {
            state.loading && data == null -> LoadingBox("Loading GST report…")
            data == null -> LoadErrorCard(state.error ?: "GST report could not be loaded. Check your internet and try again.", onRetry)
            else -> {
                LazyColumn(state = listState, modifier = Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (state.offline) item { OfflineNote() }
                    if (!data.gstOn) {
                        item {
                            AppCard {
                                Column {
                                    Text("GST is off", style = MaterialTheme.typography.titleMedium)
                                    Spacer(Modifier.height(6.dp))
                                    Text(
                                        "Turn GST on in Settings → GST Setup with your GSTIN and rate. Then bills get GST invoice numbers, and this report fills up for your CA.",
                                        color = DokanlyColors.Muted
                                    )
                                    Spacer(Modifier.height(12.dp))
                                    PrimaryButton(text = "Open GST Setup", onClick = onOpenSettings, modifier = Modifier.fillMaxWidth())
                                }
                            }
                        }
                    } else {
                        item {
                            AppCard {
                                Column {
                                    InfoRow("Your GSTIN", data.gstin.ifBlank { "—" })
                                    InfoRow("GST rate", "${trimQty(data.rate)}%")
                                    InfoRow("Prices", if (data.inclusive) "Include GST" else "GST added on top")
                                }
                            }
                        }
                        item {
                            SectionTitle("GSTR-1 (sales)")
                            AppCard {
                                Column {
                                    InfoRow("Invoices", data.gstr1.invoices.toString())
                                    InfoRow("Taxable value", MoneyFmt.rs(data.gstr1.taxable))
                                    InfoRow("Total GST", MoneyFmt.rs(data.gstr1.tax))
                                    InfoRow("CGST", MoneyFmt.rs(data.gstr1.cgst))
                                    InfoRow("SGST", MoneyFmt.rs(data.gstr1.sgst))
                                    DividerLine()
                                    Spacer(Modifier.height(6.dp))
                                    Text("B2B (customers with GSTIN)", fontWeight = FontWeight.Bold)
                                    InfoRow("Invoices", data.gstr1.b2b.n.toString())
                                    InfoRow("Taxable", MoneyFmt.rs(data.gstr1.b2b.taxable))
                                    InfoRow("GST", MoneyFmt.rs(data.gstr1.b2b.tax))
                                    Spacer(Modifier.height(4.dp))
                                    Text("B2C (customers without GSTIN)", fontWeight = FontWeight.Bold)
                                    InfoRow("Invoices", data.gstr1.b2c.n.toString())
                                    InfoRow("Taxable", MoneyFmt.rs(data.gstr1.b2c.taxable))
                                    InfoRow("GST", MoneyFmt.rs(data.gstr1.b2c.tax))
                                }
                            }
                        }
                        item {
                            SectionTitle("GSTR-3B (payable)")
                            AppCard {
                                Column {
                                    InfoRow("Output GST (on sales)", MoneyFmt.rs(data.gstr3b.outputTax))
                                    InfoRow("Taxable value", MoneyFmt.rs(data.gstr3b.taxable))
                                    InfoRow("ITC estimate (on purchases)", MoneyFmt.rs(data.gstr3b.itcEstimate), DokanlyColors.Green)
                                    InfoRow("Purchases", MoneyFmt.rs(data.gstr3b.purchases))
                                    DividerLine()
                                    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("Net GST payable", fontWeight = FontWeight.Bold)
                                        MoneyText(data.gstr3b.netPayable, color = DokanlyColors.Maroon, size = 17)
                                    }
                                }
                            }
                        }
                        item {
                            SectionTitle("HSN summary")
                            if (data.hsn.isEmpty()) {
                                AppCard { EmptyState("No HSN rows yet", "Add HSN codes to items and make GST bills — the HSN summary builds here.") }
                            } else {
                                AppCard {
                                    Column {
                                        Row(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                                            Text("HSN", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1.1f))
                                            Text("Qty", fontWeight = FontWeight.Bold, modifier = Modifier.weight(0.7f))
                                            Text("Taxable", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1.1f))
                                            Text("GST", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                                        }
                                        DividerLine()
                                        data.hsn.forEach { h ->
                                            Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                                                Column(Modifier.weight(1.1f)) {
                                                    Text(h.hsn.ifBlank { "—" }, fontWeight = FontWeight.Bold)
                                                    Text("${trimQty(h.rate)}%", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                                }
                                                Text(trimQty(h.qty), modifier = Modifier.weight(0.7f))
                                                Text(MoneyFmt.rs(h.taxable), modifier = Modifier.weight(1.1f))
                                                Column(Modifier.weight(1f)) {
                                                    Text(MoneyFmt.rs(h.tax), fontWeight = FontWeight.Bold)
                                                    Text("C ${MoneyFmt.rs(h.cgst)} · S ${MoneyFmt.rs(h.sgst)}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                                }
                                            }
                                            DividerLine()
                                        }
                                        Spacer(Modifier.height(6.dp))
                                        Text(
                                            "HSN values come from bill lines, before bill-level discount — same as your CA's working.",
                                            color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                                        )
                                    }
                                }
                            }
                        }
                        item {
                            SectionTitle("E-Invoice & E-Way")
                            AppCard {
                                Column {
                                    Text("E-Invoice", fontWeight = FontWeight.Bold)
                                    Text(data.einvoice.status, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                    val payload = data.einvoice.payload as? JsonObject
                                    if (payload != null) {
                                        val docNo = ((payload["DocDtls"] as? JsonObject)?.get("No") as? JsonPrimitive)?.content
                                        val total = ((payload["ValDtls"] as? JsonObject)?.get("TotInvVal") as? JsonPrimitive)?.content
                                        val buyer = ((payload["BuyerDtls"] as? JsonObject)?.get("Gstin") as? JsonPrimitive)?.content
                                        Spacer(Modifier.height(6.dp))
                                        if (docNo != null) InfoRow("Doc No", docNo)
                                        if (total != null) InfoRow("Invoice total", "₹$total")
                                        if (buyer != null) InfoRow("Buyer GSTIN", buyer)
                                        Text("Preview only — portal submission needs your GST portal login.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                    }
                                    Spacer(Modifier.height(10.dp))
                                    DividerLine()
                                    Spacer(Modifier.height(8.dp))
                                    Text("E-Way Bill", fontWeight = FontWeight.Bold)
                                    Text(data.eway.status, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                        item {
                            Spacer(Modifier.height(6.dp))
                            SecondaryButton(
                                text = "Share GST summary",
                                onClick = {
                                    val text = buildString {
                                        append("GST Summary (${data.range})\n")
                                        append("GSTIN: ${data.gstin}\n")
                                        append("GSTR-1: ${data.gstr1.invoices} invoices · Taxable ${MoneyFmt.rs(data.gstr1.taxable)} · GST ${MoneyFmt.rs(data.gstr1.tax)}\n")
                                        append("B2B: ${data.gstr1.b2b.n} · B2C: ${data.gstr1.b2c.n}\n")
                                        append("GSTR-3B net payable: ${MoneyFmt.rs(data.gstr3b.netPayable)} (ITC est. ${MoneyFmt.rs(data.gstr3b.itcEstimate)})")
                                    }
                                    ReceiptPdf.shareText(context, text, "GST summary")
                                },
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(Modifier.height(20.dp))
                        }
                    }
                }
            }
        }
    }
}

// ---------- CA Reports ----------

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CaReportsScreen(
    state: LoadState<AccountingResponse>,
    caState: LoadState<AccountingResponse>,
    ledgerState: LoadState<LedgerResponse>,
    range: String,
    ledgerAccount: String?,
    onRange: (String) -> Unit,
    onLoadLedger: (String) -> Unit,
    onRetry: () -> Unit,
    onBack: () -> Unit,
    section: String = ""
) {
    val context = LocalContext.current
    val data = state.data
    val listState = rememberLazyListState()
    LaunchedEffect(section, data) {
        val idx = com.bagbulshops.app.domain.caSectionIndex(section, state.offline)
        if (idx >= 0 && data != null) listState.scrollToItem(idx)
    }
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("CA Reports", if (section.isBlank()) "Accounts your CA will ask for" else "Showing: ${com.bagbulshops.app.domain.gstSectionLabel(section)}", onBack)
        Column(Modifier.padding(horizontal = 14.dp)) {
            RangeChips(listOf("month" to "Month", "week" to "Week", "all" to "All"), range, onRange)
            Spacer(Modifier.height(10.dp))
        }
        when {
            state.loading && data == null -> LoadingBox("Loading CA reports…")
            data == null -> LoadErrorCard(state.error ?: "CA reports could not be loaded. Check your internet and try again.", onRetry)
            else -> {
                LazyColumn(state = listState, modifier = Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (state.offline) item { OfflineNote() }
                    item {
                        SectionTitle("Profit & Loss")
                        AppCard {
                            Column {
                                InfoRow("Sales", MoneyFmt.rs(data.pl.sales))
                                InfoRow("Online sales", MoneyFmt.rs(data.pl.onlineSales))
                                InfoRow("COGS (cost of goods)", MoneyFmt.rs(data.pl.cogs))
                                InfoRow("Gross profit", MoneyFmt.rs(data.pl.grossProfit), DokanlyColors.Green)
                                InfoRow("Expenses", MoneyFmt.rs(data.pl.expenses), DokanlyColors.Orange)
                                DividerLine()
                                Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("Net profit", fontWeight = FontWeight.Bold)
                                    MoneyText(data.pl.netProfit, color = if (data.pl.netProfit >= 0) DokanlyColors.Green else DokanlyColors.Red, size = 17)
                                }
                            }
                        }
                    }
                    item {
                        SectionTitle("Trial Balance")
                        AppCard {
                            Column {
                                Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("Account", fontWeight = FontWeight.Bold)
                                    Text("Balance", fontWeight = FontWeight.Bold)
                                }
                                DividerLine()
                                if (data.tb.rows.isEmpty()) {
                                    Text("No account entries in this range.", color = DokanlyColors.Muted)
                                }
                                data.tb.rows.forEach { r ->
                                    Column(Modifier.fillMaxWidth().padding(vertical = 5.dp)) {
                                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                            Text(r.account, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            Spacer(Modifier.width(8.dp))
                                            Text(MoneyFmt.rs(r.balance), fontWeight = FontWeight.Bold, maxLines = 1)
                                        }
                                        Text("Debit ${MoneyFmt.rs(r.debit)} · Credit ${MoneyFmt.rs(r.credit)}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                    }
                                    DividerLine()
                                }
                                Row(Modifier.fillMaxWidth().padding(vertical = 5.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("Total debit", fontWeight = FontWeight.Bold)
                                    Text(MoneyFmt.rs(data.tb.totalDebit), fontWeight = FontWeight.Bold)
                                }
                                Row(Modifier.fillMaxWidth().padding(vertical = 5.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("Total credit", fontWeight = FontWeight.Bold)
                                    Text(MoneyFmt.rs(data.tb.totalCredit), fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                    item {
                        SectionTitle("Balance Sheet")
                        AppCard {
                            Column {
                                Text("Assets", fontWeight = FontWeight.Bold)
                                InfoRow("Cash + Bank", MoneyFmt.rs(data.bs.assets.cashBank))
                                InfoRow("Receivables (Baki)", MoneyFmt.rs(data.bs.assets.receivables))
                                InfoRow("Stock", MoneyFmt.rs(data.bs.assets.stock))
                                InfoRow("Total assets", MoneyFmt.rs(data.bs.totalAssets))
                                DividerLine()
                                Spacer(Modifier.height(6.dp))
                                Text("Liabilities", fontWeight = FontWeight.Bold)
                                InfoRow("Payables (suppliers)", MoneyFmt.rs(data.bs.liabilities.payables))
                                InfoRow("GST payable", MoneyFmt.rs(data.bs.liabilities.gstPayable))
                                InfoRow("Bcoin", MoneyFmt.rs(data.bs.liabilities.bcoin))
                                InfoRow("Wallet", MoneyFmt.rs(data.bs.liabilities.wallet))
                                InfoRow("Gift cards", MoneyFmt.rs(data.bs.liabilities.giftCards))
                                InfoRow("Total liabilities", MoneyFmt.rs(data.bs.totalLiabilities))
                                DividerLine()
                                InfoRow("Equity (balancing)", MoneyFmt.rs(data.bs.equity))
                            }
                        }
                    }
                    item {
                        SectionTitle("Cash Flow")
                        AppCard {
                            Column {
                                InfoRow("Money in", MoneyFmt.rs(data.cashflow.moneyIn), DokanlyColors.Green)
                                InfoRow("Money out", MoneyFmt.rs(data.cashflow.moneyOut), DokanlyColors.Red)
                                InfoRow("Cash in", MoneyFmt.rs(data.cashflow.cashIn))
                                InfoRow("UPI in", MoneyFmt.rs(data.cashflow.upiIn))
                                InfoRow("Online in", MoneyFmt.rs(data.cashflow.onlineIn))
                                InfoRow("Net", MoneyFmt.rs(data.cashflow.net), if (data.cashflow.net >= 0) DokanlyColors.Green else DokanlyColors.Red)
                            }
                        }
                    }
                    item {
                        SectionTitle("Ageing summary")
                        val ageing = data.ageing
                        AppCard {
                            Column {
                                if (ageing == null) {
                                    Text("Ageing summary is in Tools → Party Ageing.", color = DokanlyColors.Muted)
                                } else {
                                    Text("Receivables (to collect)", fontWeight = FontWeight.Bold)
                                    BucketRows(ageing.receivables)
                                    Spacer(Modifier.height(6.dp))
                                    Text("Payables (to pay)", fontWeight = FontWeight.Bold)
                                    BucketRows(ageing.payables)
                                }
                            }
                        }
                    }
                    item {
                        SectionTitle("Day Book")
                        AppCard {
                            Column {
                                if (data.daybook.isEmpty()) {
                                    Text("No day book entries in this range.", color = DokanlyColors.Muted)
                                }
                                data.daybook.sortedByDescending { it.date }.take(31).forEach { d ->
                                    Row(Modifier.fillMaxWidth().padding(vertical = 5.dp)) {
                                        Text(dayLabel(d.date), fontWeight = FontWeight.Bold, modifier = Modifier.weight(1.2f))
                                        Text("In ${MoneyFmt.rs(d.cashIn + d.upiIn)}", modifier = Modifier.weight(1f))
                                        Text("Due ${MoneyFmt.rs(d.dueIn)}", modifier = Modifier.weight(1f))
                                        Text("Out ${MoneyFmt.rs(d.out)}", modifier = Modifier.weight(1f))
                                    }
                                    DividerLine()
                                }
                            }
                        }
                    }
                    item {
                        SectionTitle("Account Ledger")
                        AppCard {
                            Column {
                                if (data.accounts.isEmpty()) {
                                    Text("Accounts will appear after entries are recorded.", color = DokanlyColors.Muted)
                                } else {
                                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        data.accounts.forEach { account ->
                                            PayChip(account, ledgerAccount == account) { onLoadLedger(account) }
                                        }
                                    }
                                    Spacer(Modifier.height(10.dp))
                                    val ledger = ledgerState.data
                                    when {
                                        ledgerAccount == null -> Text("Tap an account to see its ledger.", color = DokanlyColors.Muted)
                                        ledgerState.loading && ledger == null -> LoadingBox("Loading ledger…")
                                        ledger == null -> Text(ledgerState.error ?: "Ledger could not be loaded.", color = DokanlyColors.Red)
                                        ledger.rows.isEmpty() -> Text("No entries for ${ledger.account} yet.", color = DokanlyColors.Muted)
                                        else -> {
                                            ledger.rows.take(50).forEach { r ->
                                                Row(Modifier.fillMaxWidth().padding(vertical = 5.dp)) {
                                                    Column(Modifier.weight(1.4f)) {
                                                        Text(r.note?.ifBlank { null } ?: r.kind, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                                        Text(fmtDate(r.at), color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                                    }
                                                    Text(if (r.debit > 0) MoneyFmt.rs(r.debit) else "—", modifier = Modifier.weight(1f))
                                                    Text(if (r.credit > 0) MoneyFmt.rs(r.credit) else "—", modifier = Modifier.weight(1f))
                                                    Text(MoneyFmt.rs(r.balance), fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                                                }
                                                DividerLine()
                                            }
                                            InfoRow("Balance", MoneyFmt.rs(ledger.balance))
                                        }
                                    }
                                }
                            }
                        }
                    }
                    item {
                        Spacer(Modifier.height(6.dp))
                        PrimaryButton(
                            text = "Export CSV for CA",
                            onClick = {
                                val source = caState.data ?: data
                                try {
                                    val file = writeCaCsv(context, source)
                                    shareCsv(context, file)
                                } catch (e: Exception) {
                                    ReceiptPdf.shareText(context, buildCaCsv(source), "CA Export")
                                }
                            },
                            modifier = Modifier.fillMaxWidth()
                        )
                        if (data.note.isNotBlank()) {
                            Spacer(Modifier.height(8.dp))
                            Text(data.note, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        }
                        Spacer(Modifier.height(20.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun BucketRows(buckets: BucketsDto) {
    InfoRow("Total", MoneyFmt.rs(buckets.total))
    InfoRow(AgeingMath.bucketLabel("0-30"), MoneyFmt.rs(buckets.b0_30))
    InfoRow(AgeingMath.bucketLabel("31-60"), MoneyFmt.rs(buckets.b31_60))
    InfoRow(AgeingMath.bucketLabel("61-90"), MoneyFmt.rs(buckets.b61_90))
    InfoRow(AgeingMath.bucketLabel("90+"), MoneyFmt.rs(buckets.b90plus), DokanlyColors.Red)
}

fun buildCaCsv(a: AccountingResponse): String {
    fun esc(v: Any?): String {
        val s = v?.toString() ?: ""
        return if (s.contains(",") || s.contains("\"") || s.contains("\n")) "\"" + s.replace("\"", "\"\"") + "\"" else s
    }
    fun row(vararg cells: Any?): String = cells.joinToString(",") { esc(it) }
    val lines = mutableListOf<String>()
    lines += row("Dokanly CA Export", a.range)
    lines += ""
    lines += row("Profit & Loss")
    lines += row("Sales", a.pl.sales)
    lines += row("Online sales", a.pl.onlineSales)
    lines += row("COGS (approx)", a.pl.cogs)
    lines += row("Gross profit", a.pl.grossProfit)
    lines += row("Expenses", a.pl.expenses)
    lines += row("Net profit", a.pl.netProfit)
    lines += ""
    lines += row("Trial Balance", "Debit", "Credit", "Balance")
    a.tb.rows.forEach { lines += row(it.account, it.debit, it.credit, it.balance) }
    lines += row("Total", a.tb.totalDebit, a.tb.totalCredit)
    lines += ""
    lines += row("Balance Sheet")
    lines += row("Cash/Bank", a.bs.assets.cashBank)
    lines += row("Receivables", a.bs.assets.receivables)
    lines += row("Stock", a.bs.assets.stock)
    lines += row("Total assets", a.bs.totalAssets)
    lines += row("Payables", a.bs.liabilities.payables)
    lines += row("GST payable", a.bs.liabilities.gstPayable)
    lines += row("Bcoin liability", a.bs.liabilities.bcoin)
    lines += row("Wallet", a.bs.liabilities.wallet)
    lines += row("Gift cards", a.bs.liabilities.giftCards)
    lines += row("Total liabilities", a.bs.totalLiabilities)
    lines += row("Equity (balancing)", a.bs.equity)
    lines += ""
    val gst = a.gst
    if (gst != null) {
        lines += row("GST Summary")
        lines += row("Taxable", gst.gstr1.taxable)
        lines += row("Output tax", gst.gstr1.tax)
        lines += row("ITC estimate", gst.gstr3b.itcEstimate)
        lines += row("Net payable", gst.gstr3b.netPayable)
        lines += ""
        lines += row("HSN", "Qty", "Taxable", "Tax")
        gst.hsn.forEach { lines += row(it.hsn, it.qty, it.taxable, it.tax) }
        lines += ""
    }
    val ageing = a.ageing
    if (ageing != null) {
        lines += row("Ageing Receivables", ageing.receivables.total)
        lines += row("Ageing Payables", ageing.payables.total)
        lines += ""
    }
    lines += row("Day Book", "Cash in", "UPI in", "Online", "Due given", "Out")
    a.daybook.forEach { lines += row(it.date, it.cashIn, it.upiIn, it.onlineIn, it.dueIn, it.out) }
    return lines.joinToString("\n")
}

private fun writeCaCsv(context: android.content.Context, a: AccountingResponse): File {
    val dir = File(context.cacheDir, "shared").apply { mkdirs() }
    val file = File(dir, "Dokanly-CA-Export.csv")
    file.writeText(buildCaCsv(a))
    return file
}

private fun shareCsv(context: android.content.Context, file: File, subject: String = "Dokanly CA Export") {
    val uri = FileProvider.getUriForFile(context, "com.bagbulshops.app.fileprovider", file)
    val intent = android.content.Intent(android.content.Intent.ACTION_SEND).apply {
        type = "text/csv"
        putExtra(android.content.Intent.EXTRA_STREAM, uri)
        putExtra(android.content.Intent.EXTRA_SUBJECT, subject)
        addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    context.startActivity(android.content.Intent.createChooser(intent, "Share $subject"))
}

// ---------- Dead Stock ----------

@Composable
fun DeadStockScreen(
    state: LoadState<DeadStockResponse>,
    days: Int,
    onDays: (Int) -> Unit,
    onRetry: () -> Unit,
    onItemClick: (Long) -> Unit,
    onBack: () -> Unit,
    offPct: Int = 15,
    discountingId: Long? = null,
    onDiscount: (Long) -> Unit = {}
) {
    val data = state.data
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Dead Stock", "Items not selling — money stuck in stock", onBack)
        Column(Modifier.padding(horizontal = 14.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(30, 60, 90).forEach { d ->
                    FilterChip("$d days", days == d) { onDays(d) }
                }
            }
            Spacer(Modifier.height(10.dp))
        }
        when {
            state.loading && data == null -> LoadingBox("Checking dead stock…")
            data == null -> LoadErrorCard(state.error ?: "Dead stock could not be loaded. Check your internet and try again.", onRetry)
            else -> {
                LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (state.offline) item { OfflineNote() }
                    item {
                        AppCard {
                            Column {
                                Text("Money stuck in dead stock", color = DokanlyColors.Muted, style = MaterialTheme.typography.labelMedium)
                                MoneyText(data.totalStuck, color = DokanlyColors.Red, size = 22)
                                Text(
                                    "${data.count} items not sold in ${data.days} days",
                                    color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                                )
                            }
                        }
                    }
                    if (data.items.isEmpty()) {
                        item { AppCard { EmptyState("No dead stock", "Everything is selling. Items idle for ${data.days} days would appear here.") } }
                    }
                    items(data.items, key = { it.id }) { item ->
                        AppCard {
                            Column {
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                                Icon(Icons.Filled.HourglassEmpty, contentDescription = null, tint = DokanlyColors.Red)
                                Spacer(Modifier.width(10.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(item.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(
                                        listOfNotNull(
                                            item.category.ifBlank { null },
                                            "Stock ${item.stock}",
                                            "buy ${MoneyFmt.rs(item.buyPrice)}"
                                        ).joinToString(" · "),
                                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        "Idle ${item.daysIdle} days · ${item.lastSoldAt?.let { "last sold ${fmtDate(it)}" } ?: "never sold"}",
                                        color = DokanlyColors.Red, style = MaterialTheme.typography.bodySmall
                                    )
                                }
                                Column(horizontalAlignment = Alignment.End) {
                                    MoneyText(item.stuck, color = DokanlyColors.Red)
                                    Text("stuck", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                }
                            }
                            Spacer(Modifier.height(10.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                PrimaryButton(
                                    text = if (discountingId == item.id) "Putting on sale…" else "Put on $offPct% sale (14 days)",
                                    enabled = discountingId == null,
                                    onClick = { onDiscount(item.id) },
                                    modifier = Modifier.weight(1f)
                                )
                                SecondaryButton(
                                    text = "Open item",
                                    onClick = { onItemClick(item.id) },
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            Text(
                                "Sale shows on your online store. Item price itself does not change.",
                                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                            )
                            }
                        }
                    }
                    item { Spacer(Modifier.height(20.dp)) }
                }
            }
        }
    }
}

// ---------- Ageing ----------

@Composable
fun AgeingScreen(
    state: LoadState<AgeingResponse>,
    onRetry: () -> Unit,
    onPartyClick: (Long) -> Unit,
    onBack: () -> Unit
) {
    val data = state.data
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Party Ageing", "How old is each baki?", onBack)
        when {
            state.loading && data == null -> LoadingBox("Loading ageing…")
            data == null -> LoadErrorCard(state.error ?: "Ageing could not be loaded. Check your internet and try again.", onRetry)
            else -> {
                LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (state.offline) item { OfflineNote() }
                    item {
                        AppCard {
                            Column {
                                Text("Receivables — customers owe you", style = MaterialTheme.typography.titleMedium)
                                Spacer(Modifier.height(4.dp))
                                BucketRows(data.receivables)
                            }
                        }
                    }
                    item {
                        AppCard {
                            Column {
                                Text("Payables — you owe suppliers", style = MaterialTheme.typography.titleMedium)
                                Spacer(Modifier.height(4.dp))
                                BucketRows(data.payables)
                            }
                        }
                    }
                    item { SectionTitle("Parties") }
                    if (data.parties.isEmpty()) {
                        item { AppCard { EmptyState("No open baki", "Nobody owes money right now, and you owe nobody. Good!") } }
                    }
                    items(data.parties, key = { it.partyId }) { party ->
                        AppCard(onClick = { onPartyClick(party.partyId) }) {
                            Column {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    AvatarCircle(party.name ?: "?")
                                    Spacer(Modifier.width(10.dp))
                                    Column(Modifier.weight(1f)) {
                                        Text(party.name?.ifBlank { null } ?: "No name", fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            Pill(
                                                if (party.type == "supplier") "Supplier" else "Customer",
                                                if (party.type == "supplier") Color(0xFFDBEAFE) else DokanlyColors.GreenSoft,
                                                if (party.type == "supplier") Color(0xFF1D4ED8) else DokanlyColors.Green
                                            )
                                            Spacer(Modifier.width(6.dp))
                                            Text(
                                                "Oldest ${party.oldestDays} days",
                                                color = if (party.oldestDays > 90) DokanlyColors.Red else DokanlyColors.Muted,
                                                style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold
                                            )
                                        }
                                    }
                                    MoneyText(party.balance, color = DokanlyColors.Orange)
                                }
                                val nonzero = listOf(
                                    "0-30" to party.buckets.b0_30,
                                    "31-60" to party.buckets.b31_60,
                                    "61-90" to party.buckets.b61_90,
                                    "90+" to party.buckets.b90plus
                                ).filter { it.second > 0 }
                                if (nonzero.isNotEmpty()) {
                                    Spacer(Modifier.height(8.dp))
                                    nonzero.forEach { (bucket, amount) ->
                                        Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                            Text(AgeingMath.bucketLabel(bucket), color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                            Text(MoneyFmt.rs(amount), style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold)
                                        }
                                    }
                                }
                            }
                        }
                    }
                    item { Spacer(Modifier.height(20.dp)) }
                }
            }
        }
    }
}
