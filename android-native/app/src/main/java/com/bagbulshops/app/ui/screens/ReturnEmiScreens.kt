package com.bagbulshops.app.ui.screens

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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AssignmentReturn
import androidx.compose.material.icons.filled.CreditCard
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.shape.RoundedCornerShape
import com.bagbulshops.app.data.api.BillDetailResponse
import com.bagbulshops.app.data.api.EmiPlanDto
import com.bagbulshops.app.data.api.EmiResponse
import com.bagbulshops.app.data.api.ReturnItemRequest
import com.bagbulshops.app.data.api.ReturnLineDto
import com.bagbulshops.app.data.api.ReturnsResponse
import com.bagbulshops.app.data.api.dokanlyJson
import com.bagbulshops.app.data.local.BillEntity
import com.bagbulshops.app.data.repo.ReturnPayload
import com.bagbulshops.app.domain.EmiMath
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.domain.ReturnMath
import com.bagbulshops.app.ui.LoadState
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.DividerLine
import com.bagbulshops.app.ui.components.EmptyState
import com.bagbulshops.app.ui.components.InfoRow
import com.bagbulshops.app.ui.components.LoadingBox
import com.bagbulshops.app.ui.components.MoneyText
import com.bagbulshops.app.ui.components.Pill
import com.bagbulshops.app.ui.components.PrimaryButton
import com.bagbulshops.app.ui.components.SecondaryButton
import com.bagbulshops.app.ui.components.SectionTitle
import com.bagbulshops.app.ui.components.SheetHeader
import com.bagbulshops.app.ui.components.fmtDate
import com.bagbulshops.app.ui.components.fmtDateTime
import com.bagbulshops.app.ui.theme.DokanlyColors
import kotlinx.serialization.decodeFromString

fun refundModeLabel(mode: String): String = when (mode.lowercase()) {
    "cash" -> "Cash"
    "wallet" -> "Wallet"
    "coins" -> "Bcoin"
    "exchange" -> "Exchange"
    else -> mode.replaceFirstChar { it.uppercase() }
}

private fun parseReturnLines(itemsJson: String): List<ReturnLineDto> = try {
    dokanlyJson.decodeFromString<List<ReturnLineDto>>(itemsJson)
} catch (_: Exception) {
    emptyList()
}

// ---------- Returns list ----------

@Composable
fun ReturnsScreen(
    state: LoadState<ReturnsResponse>,
    returnOn: Boolean,
    onRetry: () -> Unit,
    onNewReturn: () -> Unit,
    onOpenSettings: () -> Unit,
    onBack: () -> Unit
) {
    val data = state.data
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Returns", "Items customers brought back", onBack)
        LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (!returnOn) {
                item {
                    AppCard {
                        Column {
                            Text("Returns are switched OFF", style = MaterialTheme.typography.titleMedium)
                            Spacer(Modifier.height(6.dp))
                            Text(
                                "Turn returns on in Settings → Returns to accept returned items. Past returns stay visible below.",
                                color = DokanlyColors.Muted
                            )
                            Spacer(Modifier.height(12.dp))
                            PrimaryButton(text = "Open Settings", onClick = onOpenSettings, modifier = Modifier.fillMaxWidth())
                        }
                    }
                }
            } else {
                item {
                    PrimaryButton(text = "New Return", onClick = onNewReturn, modifier = Modifier.fillMaxWidth())
                }
            }
            when {
                state.loading && data == null -> item { LoadingBox("Loading returns…") }
                data == null -> item { LoadErrorCard(state.error ?: "Returns could not be loaded. Check your internet and try again.", onRetry) }
                else -> {
                    if (state.offline) item { OfflineNote() }
                    if (data.returns.isEmpty()) {
                        item { AppCard { EmptyState("No returns yet", "When a customer returns an item, record it here — stock and refund stay correct.") } }
                    }
                    items(data.returns, key = { it.id }) { ret ->
                        val lines = remember(ret.id, ret.itemsJson) { parseReturnLines(ret.itemsJson) }
                        AppCard {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Filled.AssignmentReturn, contentDescription = null, tint = DokanlyColors.Maroon)
                                Spacer(Modifier.width(10.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(
                                        ret.customerName?.ifBlank { null } ?: "Walk-in customer",
                                        fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        listOfNotNull(
                                            ret.billId?.let { "Bill ref $it" },
                                            ret.orderId?.let { "Order ref $it" },
                                            fmtDate(ret.createdAt)
                                        ).joinToString(" · "),
                                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                                    )
                                    Text(
                                        lines.joinToString(", ") { "${it.name} ×${it.qty}" }.ifBlank { "Returned items" },
                                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 2, overflow = TextOverflow.Ellipsis
                                    )
                                    if (!ret.reason.isNullOrBlank()) {
                                        Text("Reason: ${ret.reason}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    }
                                }
                                Column(horizontalAlignment = Alignment.End) {
                                    MoneyText(ret.amount)
                                    Pill(refundModeLabel(ret.refundMode), DokanlyColors.MaroonSoft, DokanlyColors.Maroon)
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

// ---------- Pick a bill for return ----------

@Composable
fun ReturnPickBillScreen(
    bills: List<BillEntity>,
    onPick: (Long) -> Unit,
    onBack: () -> Unit
) {
    var query by remember { mutableStateOf("") }
    val shown = remember(bills, query) {
        val ok = bills.filter { it.status == "ok" }
        val q = query.trim().lowercase()
        if (q.isBlank()) ok else ok.filter {
            it.no.toString().contains(q) || it.customerName.lowercase().contains(q) || it.phone.contains(q)
        }
    }
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("New Return", "Choose the bill the item came from", onBack)
        Column(Modifier.padding(horizontal = 14.dp)) {
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                placeholder = { Text("Search bill number or customer") },
                leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))
        }
        LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (shown.isEmpty()) {
                item { AppCard { EmptyState("No bill found", "Only saved bills can take a return. Make a bill first, or try a different search.") } }
            }
            items(shown, key = { it.id }) { bill ->
                AppCard(onClick = { onPick(bill.id) }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Bill #${bill.no}", fontWeight = FontWeight.Bold)
                            Text(
                                listOfNotNull(bill.customerName.ifBlank { null }, fmtDateTime(bill.createdAt)).joinToString(" · "),
                                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis
                            )
                        }
                        MoneyText(bill.total)
                    }
                }
            }
            item { Spacer(Modifier.height(20.dp)) }
        }
    }
}

// ---------- New return ----------

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ReturnNewScreen(
    detail: BillDetailResponse?,
    loading: Boolean,
    returnOn: Boolean,
    returnDays: Int,
    saving: Boolean,
    onSave: (ReturnPayload) -> Unit,
    onBack: () -> Unit
) {
    var qtys by remember { mutableStateOf<Map<Long, Int>>(emptyMap()) }
    var reason by remember { mutableStateOf("") }
    var refundMode by remember { mutableStateOf("cash") }
    var acceptAnyway by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Return Items", "Choose what came back", onBack)
        when {
            loading -> LoadingBox("Loading bill…")
            detail?.bill == null -> AppCard(Modifier.padding(14.dp)) {
                EmptyState("Bill not found", "This bill could not be loaded. Check your internet and try again.")
            }
            else -> {
                val bill = detail.bill
                val now = System.currentTimeMillis()
                val daysLeft = ReturnMath.daysLeft(bill.createdAt, returnDays, now)
                val windowOver = daysLeft < 0
                val refundTotal = MoneyFmt.r2(detail.items.sumOf { (qtys[it.id] ?: 0) * it.price })
                val hasPhone = !bill.phone.isNullOrBlank()
                Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
                    AppCard {
                        Column {
                            Text("Bill #${bill.no}", style = MaterialTheme.typography.titleMedium)
                            Text(
                                listOfNotNull(bill.customerName?.ifBlank { null }, bill.phone?.ifBlank { null }, fmtDateTime(bill.createdAt)).joinToString(" · "),
                                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                            )
                            Spacer(Modifier.height(6.dp))
                            if (!returnOn) {
                                Pill("Returns are switched OFF in Settings", DokanlyColors.RedSoft, DokanlyColors.Red)
                            } else if (windowOver) {
                                Pill("Return window is over", DokanlyColors.RedSoft, DokanlyColors.Red)
                            } else {
                                Pill("Return window: $daysLeft day(s) left", DokanlyColors.GreenSoft, DokanlyColors.Green)
                            }
                        }
                    }
                    SectionTitle("Items returned")
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        PayChip("Select all", false) {
                            qtys = detail.items.associate { it.id to it.qty }
                        }
                        PayChip("Clear", false) { qtys = emptyMap() }
                    }
                    Spacer(Modifier.height(8.dp))
                    if (detail.items.isEmpty()) {
                        AppCard { EmptyState("No items on this bill", "Calc bills without items cannot take item returns.") }
                    } else {
                        AppCard {
                            Column {
                                detail.items.forEachIndexed { index, item ->
                                    if (index > 0) DividerLine()
                                    val qty = qtys[item.id] ?: 0
                                    Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                                        Column(Modifier.weight(1f)) {
                                            Text(
                                                item.name + (item.variantName?.let { " ($it)" } ?: ""),
                                                fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis
                                            )
                                            Text("Bought ${item.qty} × ${MoneyFmt.rs(item.price)}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                        }
                                        IconButton(onClick = { qtys = qtys + (item.id to maxOf(0, qty - 1)) }) {
                                            Icon(Icons.Filled.Remove, contentDescription = "Less returned")
                                        }
                                        Text(qty.toString(), fontWeight = FontWeight.Bold)
                                        IconButton(onClick = { qtys = qtys + (item.id to minOf(item.qty, qty + 1)) }) {
                                            Icon(Icons.Filled.Add, contentDescription = "More returned")
                                        }
                                        Spacer(Modifier.width(6.dp))
                                        MoneyText(MoneyFmt.r2(qty * item.price))
                                    }
                                }
                            }
                        }
                    }
                    SectionTitle("Refund")
                    AppCard {
                        Column {
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                PayChip("Cash", refundMode == "cash") { refundMode = "cash" }
                                PayChip("Wallet", refundMode == "wallet") { if (hasPhone) refundMode = "wallet" }
                                PayChip("Bcoin", refundMode == "coins") { if (hasPhone) refundMode = "coins" }
                                PayChip("Exchange", refundMode == "exchange") { refundMode = "exchange" }
                            }
                            if (!hasPhone) {
                                Spacer(Modifier.height(6.dp))
                                Text("Wallet and Bcoin refunds need the customer's mobile on the bill. This bill has none.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            }
                            if (refundMode == "exchange") {
                                Spacer(Modifier.height(6.dp))
                                Text("After saving, make a new bill for the exchanged item.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            }
                            Spacer(Modifier.height(10.dp))
                            OutlinedTextField(
                                value = reason,
                                onValueChange = { reason = it },
                                label = { Text("Reason (optional)") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            if (windowOver && returnOn) {
                                Spacer(Modifier.height(8.dp))
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Checkbox(
                                        checked = acceptAnyway,
                                        onCheckedChange = { acceptAnyway = it },
                                        colors = CheckboxDefaults.colors(checkedColor = DokanlyColors.Maroon)
                                    )
                                    Text("Accept anyway (owner override)", fontWeight = FontWeight.Bold)
                                }
                            }
                            Spacer(Modifier.height(8.dp))
                            InfoRow("Refund total", MoneyFmt.rs(refundTotal))
                            if (error != null) {
                                Spacer(Modifier.height(8.dp))
                                Text(error!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                            }
                            Spacer(Modifier.height(12.dp))
                            PrimaryButton(
                                text = if (saving) "Saving…" else "Save Return · ${MoneyFmt.rs(refundTotal)}",
                                enabled = !saving && returnOn,
                                onClick = {
                                    val chosen = detail.items.filter { (qtys[it.id] ?: 0) > 0 }
                                    error = when {
                                        !returnOn -> "Returns are switched OFF in Settings"
                                        chosen.isEmpty() -> "Choose at least one returned item"
                                        windowOver && !acceptAnyway -> "Return window is over — tick Accept anyway to continue"
                                        (refundMode == "wallet" || refundMode == "coins") && !hasPhone -> "Wallet/Bcoin refund needs the customer's mobile on the bill"
                                        else -> null
                                    }
                                    if (error == null) {
                                        onSave(
                                            ReturnPayload(
                                                billId = bill.id,
                                                items = chosen.map { ReturnItemRequest(it.id, qtys[it.id] ?: 0) },
                                                refundMode = refundMode,
                                                reason = reason.trim().ifBlank { null },
                                                force = if (windowOver && acceptAnyway) true else null,
                                                expectedAmount = refundTotal
                                            )
                                        )
                                    }
                                },
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    }
                    Spacer(Modifier.height(24.dp))
                }
            }
        }
    }
}

// ---------- EMI list ----------

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EmiListScreen(
    state: LoadState<EmiResponse>,
    saving: Boolean,
    onRetry: () -> Unit,
    onPay: (plan: EmiPlanDto, amount: Double?) -> Unit,
    onBack: () -> Unit
) {
    var payPlan by remember { mutableStateOf<EmiPlanDto?>(null) }
    var payAmountText by remember { mutableStateOf("") }
    var payError by remember { mutableStateOf<String?>(null) }
    val data = state.data
    val now = System.currentTimeMillis()
    val startOfToday = remember(now) {
        val cal = java.util.Calendar.getInstance()
        cal.set(java.util.Calendar.HOUR_OF_DAY, 0)
        cal.set(java.util.Calendar.MINUTE, 0)
        cal.set(java.util.Calendar.SECOND, 0)
        cal.set(java.util.Calendar.MILLISECOND, 0)
        cal.timeInMillis
    }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("EMI / Kisti", "Monthly instalments from due bills", onBack)
        when {
            state.loading && data == null -> LoadingBox("Loading EMI plans…")
            data == null -> LoadErrorCard(state.error ?: "EMI plans could not be loaded. Check your internet and try again.", onRetry)
            else -> {
                val active = data.plans.filter { it.status == "active" }
                val overdue = active.filter { it.nextDueAt < startOfToday }
                val dueSoon = active.filter { it.nextDueAt >= startOfToday && it.nextDueAt <= now + 7 * 86400_000L }
                val rest = active.filter { it !in overdue && it !in dueSoon }
                val done = data.plans.filter { it.status != "active" }
                val dueThisWeek = MoneyFmt.r2((overdue + dueSoon).sumOf { EmiMath.monthly(it.total, it.months) })

                LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (state.offline) item { OfflineNote() }
                    item {
                        AppCard {
                            Column {
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Column {
                                        Text("Active plans", color = DokanlyColors.Muted, style = MaterialTheme.typography.labelMedium)
                                        Text(active.size.toString(), style = MaterialTheme.typography.titleLarge, color = DokanlyColors.Maroon)
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text("Due this week", color = DokanlyColors.Muted, style = MaterialTheme.typography.labelMedium)
                                        MoneyText(dueThisWeek, color = DokanlyColors.Orange, size = 19)
                                    }
                                }
                            }
                        }
                    }
                    if (data.plans.isEmpty()) {
                        item {
                            AppCard {
                                EmptyState(
                                    "No EMI plans yet",
                                    "Open a due (baki) bill and tap Make EMI — or choose EMI months while making a due bill. Monthly instalments will be tracked here."
                                )
                            }
                        }
                    }
                    fun section(title: String, plans: List<EmiPlanDto>) {
                        if (plans.isEmpty()) return
                        item { SectionTitle(title) }
                        items(plans, key = { it.id }) { plan ->
                            EmiPlanCard(plan, startOfToday, now) {
                                payPlan = plan
                                payAmountText = trimAmountText(EmiMath.monthly(plan.total, plan.months))
                                payError = null
                            }
                        }
                    }
                    section("Overdue", overdue)
                    section("Due soon", dueSoon)
                    section("Active", rest)
                    section("Completed", done)
                    item { Spacer(Modifier.height(20.dp)) }
                }
            }
        }
    }

    payPlan?.let { plan ->
        val monthly = EmiMath.monthly(plan.total, plan.months)
        ModalBottomSheet(onDismissRequest = { payPlan = null }) {
            Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                SheetHeader("Take EMI payment") { payPlan = null }
                InfoRow(plan.partyName?.ifBlank { null } ?: "Customer", "Monthly ${MoneyFmt.rs(monthly)}")
                InfoRow("Remaining", MoneyFmt.rs(plan.remaining))
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = payAmountText,
                    onValueChange = { payAmountText = it; payError = null },
                    label = { Text("Amount ₹") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.fillMaxWidth()
                )
                if (payError != null) {
                    Spacer(Modifier.height(8.dp))
                    Text(payError!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                }
                Spacer(Modifier.height(14.dp))
                PrimaryButton(
                    text = if (saving) "Saving…" else "Save EMI Payment",
                    enabled = !saving,
                    onClick = {
                        val amount = MoneyFmt.parse(payAmountText)
                        payError = when {
                            amount == null || amount <= 0 -> "Enter an amount above ₹0"
                            amount > plan.remaining + 0.001 -> "Amount is more than the remaining ${MoneyFmt.rs(plan.remaining)}"
                            else -> null
                        }
                        if (payError == null) {
                            onPay(plan, amount)
                            payPlan = null
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(18.dp))
            }
        }
    }
}

private fun trimAmountText(v: Double): String = if (v % 1.0 == 0.0) v.toLong().toString() else v.toString()

@Composable
private fun EmiPlanCard(plan: EmiPlanDto, startOfToday: Long, now: Long, onPayClick: () -> Unit) {
    val monthly = EmiMath.monthly(plan.total, plan.months)
    val overdue = plan.status == "active" && plan.nextDueAt < startOfToday
    val fraction = if (plan.total > 0) (plan.paid / plan.total).toFloat().coerceIn(0f, 1f) else 0f
    AppCard {
        Column {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Filled.CreditCard, contentDescription = null, tint = DokanlyColors.Maroon)
                Spacer(Modifier.width(10.dp))
                Column(Modifier.weight(1f)) {
                    Text(plan.partyName?.ifBlank { null } ?: "Customer", fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(
                        listOfNotNull(plan.partyPhone?.ifBlank { null }, plan.billId?.let { "Bill ref $it" }).joinToString(" · "),
                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                    )
                }
                Pill(
                    if (plan.status == "active") "Active" else "Completed",
                    if (plan.status == "active") DokanlyColors.GoldSoft else DokanlyColors.GreenSoft,
                    if (plan.status == "active") Color(0xFF92400E) else DokanlyColors.Green
                )
            }
            Spacer(Modifier.height(10.dp))
            Box(Modifier.fillMaxWidth().height(10.dp).clip(RoundedCornerShape(50)).background(DokanlyColors.Border)) {
                Box(Modifier.fillMaxWidth(fraction).height(10.dp).clip(RoundedCornerShape(50)).background(DokanlyColors.Green))
            }
            Spacer(Modifier.height(6.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Paid ${MoneyFmt.rs(plan.paid)} of ${MoneyFmt.rs(plan.total)}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                Text("Remaining ${MoneyFmt.rs(plan.remaining)}", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall)
            }
            Spacer(Modifier.height(6.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Monthly ${MoneyFmt.rs(monthly)} × ${plan.months}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                if (plan.status == "active") {
                    Text(
                        when {
                            overdue -> "Overdue · was due ${fmtDate(plan.nextDueAt)}"
                            plan.nextDueAt <= now + 86400_000L -> "Due ${fmtDate(plan.nextDueAt)}"
                            else -> "Next due ${fmtDate(plan.nextDueAt)}"
                        },
                        color = if (overdue) DokanlyColors.Red else DokanlyColors.Muted,
                        style = MaterialTheme.typography.bodySmall,
                        fontWeight = if (overdue) FontWeight.Bold else FontWeight.Normal
                    )
                }
            }
            if (plan.status == "active") {
                Spacer(Modifier.height(10.dp))
                PrimaryButton(text = "Take Payment", onClick = onPayClick, modifier = Modifier.fillMaxWidth())
            }
        }
    }
}

// ---------- EMI create ----------

@Composable
fun EmiCreateScreen(
    detail: BillDetailResponse?,
    loading: Boolean,
    saving: Boolean,
    onCreate: (months: Int) -> Unit,
    onBack: () -> Unit
) {
    var months by remember { mutableStateOf(6) }
    var customText by remember { mutableStateOf("") }
    var useCustom by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Make EMI", "Split this due into monthly instalments", onBack)
        when {
            loading -> LoadingBox("Loading bill…")
            detail?.bill == null -> AppCard(Modifier.padding(14.dp)) {
                EmptyState("Bill not found", "This bill could not be loaded. Check your internet and try again.")
            }
            else -> {
                val bill = detail.bill
                val effectiveMonths = if (useCustom) (customText.toIntOrNull() ?: 0) else months
                val schedule = if (effectiveMonths in 1..36 && bill.due > 0) {
                    EmiMath.schedule(bill.due, effectiveMonths, System.currentTimeMillis())
                } else emptyList()
                Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
                    AppCard {
                        Column {
                            Text("Bill #${bill.no}", style = MaterialTheme.typography.titleMedium)
                            Text(
                                listOfNotNull(bill.customerName?.ifBlank { null }, bill.phone?.ifBlank { null }).joinToString(" · "),
                                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                            )
                            Spacer(Modifier.height(6.dp))
                            InfoRow("Bill total", MoneyFmt.rs(bill.total))
                            InfoRow("Paid", MoneyFmt.rs(bill.paid))
                            Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("Due (EMI amount)", fontWeight = FontWeight.Bold)
                                MoneyText(bill.due, color = DokanlyColors.Orange, size = 17)
                            }
                            if (bill.partyId == null) {
                                Spacer(Modifier.height(6.dp))
                                Text("EMI needs a customer on the bill. This bill has no customer linked.", color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                            }
                            if (bill.due <= 0) {
                                Spacer(Modifier.height(6.dp))
                                Text("This bill has no due amount, so EMI cannot be made.", color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                    SectionTitle("How many months?")
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(3, 6, 9, 12).forEach { m ->
                            PayChip("$m", !useCustom && months == m) { months = m; useCustom = false; error = null }
                        }
                        PayChip("Custom", useCustom) { useCustom = true; error = null }
                    }
                    if (useCustom) {
                        Spacer(Modifier.height(10.dp))
                        OutlinedTextField(
                            value = customText,
                            onValueChange = { customText = it.filter { c -> c.isDigit() }.take(2); error = null },
                            label = { Text("Months (1 to 36)") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                    if (schedule.isNotEmpty()) {
                        SectionTitle("Instalment preview")
                        AppCard {
                            Column {
                                schedule.forEachIndexed { index, inst ->
                                    if (index > 0) DividerLine()
                                    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("Instalment ${inst.n} · ${fmtDate(inst.dueAt)}")
                                        MoneyText(inst.amount)
                                    }
                                }
                                DividerLine()
                                InfoRow("Total", MoneyFmt.rs(bill.due))
                            }
                        }
                    }
                    if (error != null) {
                        Spacer(Modifier.height(10.dp))
                        Text(error!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                    }
                    Spacer(Modifier.height(14.dp))
                    PrimaryButton(
                        text = if (saving) "Saving…" else "Create EMI",
                        enabled = !saving && bill.due > 0 && bill.partyId != null,
                        onClick = {
                            error = when {
                                bill.due <= 0 -> "This bill has no due amount"
                                bill.partyId == null -> "EMI needs a customer on the bill"
                                effectiveMonths !in 1..36 -> "EMI months must be 1 to 36"
                                else -> null
                            }
                            if (error == null) onCreate(effectiveMonths)
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(24.dp))
                }
            }
        }
    }
}
