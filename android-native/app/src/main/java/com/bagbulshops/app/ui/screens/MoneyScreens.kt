package com.bagbulshops.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountBalanceWallet
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowDownward
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material.icons.filled.MenuBook
import androidx.compose.material.icons.filled.Nightlight
import androidx.compose.material.icons.filled.Receipt
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.bagbulshops.app.data.api.AccountingResponse
import com.bagbulshops.app.data.api.DayCloseRequest
import com.bagbulshops.app.data.api.DayCloseResponse
import com.bagbulshops.app.data.api.ExpenseDto
import com.bagbulshops.app.data.api.ExpenseRequest
import com.bagbulshops.app.data.api.ExpensesResponse
import com.bagbulshops.app.data.api.MoneyResponse
import com.bagbulshops.app.data.local.PartyEntity
import com.bagbulshops.app.data.repo.todayKeyIst
import com.bagbulshops.app.data.repo.yesterdayKeyIst
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.domain.MoneyMath
import com.bagbulshops.app.ui.LoadState
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.AvatarCircle
import com.bagbulshops.app.ui.components.DividerLine
import com.bagbulshops.app.ui.components.EmptyState
import com.bagbulshops.app.ui.components.InfoRow
import com.bagbulshops.app.ui.components.LoadingBox
import com.bagbulshops.app.ui.components.MoneyText
import com.bagbulshops.app.ui.components.OfflineBanner
import com.bagbulshops.app.ui.components.Pill
import com.bagbulshops.app.ui.components.PrimaryButton
import com.bagbulshops.app.ui.components.SecondaryButton
import com.bagbulshops.app.ui.components.SectionTitle
import com.bagbulshops.app.ui.components.SheetHeader
import com.bagbulshops.app.ui.components.TileButton
import com.bagbulshops.app.ui.components.fmtDate
import com.bagbulshops.app.ui.components.fmtDateTime
import com.bagbulshops.app.ui.theme.DokanlyColors
import java.text.SimpleDateFormat
import java.util.Locale
import kotlin.math.abs

// ---------- shared Phase 2 helpers ----------

@Composable
fun RangeChips(options: List<Pair<String, String>>, selected: String, onSelect: (String) -> Unit) {
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        options.forEach { (value, label) ->
            FilterChip(label, selected == value) { onSelect(value) }
        }
    }
}

@Composable
fun LoadErrorCard(message: String, onRetry: () -> Unit) {
    AppCard(Modifier.padding(14.dp)) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
            EmptyState("Could not load", message)
            PrimaryButton(text = "Try again", onClick = onRetry)
        }
    }
}

@Composable
fun OfflineNote() {
    OfflineBanner("No internet — showing last loaded data.")
    Spacer(Modifier.height(10.dp))
}

fun dayLabel(day: String): String {
    return try {
        val ms = SimpleDateFormat("yyyy-MM-dd", Locale.ENGLISH).parse(day)?.time ?: return day
        fmtDate(ms)
    } catch (_: Exception) {
        day
    }
}

fun hourLabel(hour: Int): String {
    fun h12(h: Int): Pair<Int, String> {
        val hh = ((h % 24) + 24) % 24
        val suffix = if (hh < 12) "AM" else "PM"
        val v = when {
            hh == 0 -> 12
            hh > 12 -> hh - 12
            else -> hh
        }
        return v to suffix
    }
    val (a, sa) = h12(hour)
    val (b, sb) = h12(hour + 1)
    return if (sa == sb) "$a–$b $sa" else "$a $sa–$b $sb"
}

@Composable
private fun KpiMini(label: String, amount: Double, accent: Color, modifier: Modifier = Modifier) {
    AppCard(modifier) {
        Column {
            Text(label, color = DokanlyColors.Muted, style = MaterialTheme.typography.labelMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(4.dp))
            MoneyText(amount, color = accent, size = 19)
        }
    }
}

// ---------- Money ----------

@Composable
fun MoneyScreen(
    state: LoadState<MoneyResponse>,
    range: String,
    onRange: (String) -> Unit,
    onRetry: () -> Unit,
    onPaymentIn: () -> Unit,
    onPaymentOut: () -> Unit,
    onExpenses: () -> Unit,
    onCashBook: () -> Unit,
    onDayClose: () -> Unit,
    onBack: () -> Unit,
    onPaymentsHistory: () -> Unit = {}
) {
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Money", "Payment in, payment out and expenses", onBack)
        Column(Modifier.padding(horizontal = 14.dp)) {
            RangeChips(listOf("today" to "Today", "week" to "Week", "month" to "Month"), range, onRange)
            Spacer(Modifier.height(10.dp))
        }
        val data = state.data
        when {
            state.loading && data == null -> LoadingBox("Loading money…")
            data == null -> LoadErrorCard(state.error ?: "Money data could not be loaded. Check your internet and try again.", onRetry)
            else -> {
                LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (state.offline) item { OfflineNote() }
                    item {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            KpiMini("Payment In", data.paymentIn, DokanlyColors.Green, Modifier.weight(1f))
                            KpiMini("Payment Out", data.paymentOut, Color(0xFF1D4ED8), Modifier.weight(1f))
                        }
                        Spacer(Modifier.height(10.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            KpiMini("Expenses", data.expense, DokanlyColors.Orange, Modifier.weight(1f))
                            KpiMini("Net", data.net, if (data.net >= 0) DokanlyColors.Green else DokanlyColors.Red, Modifier.weight(1f))
                        }
                    }
                    item {
                        SectionTitle("Cash + Bank")
                        AppCard {
                            Column {
                                InfoRow("Cash in hand", MoneyFmt.rs(data.cashBank.cash))
                                InfoRow("UPI / Bank", MoneyFmt.rs(data.cashBank.upi))
                                DividerLine()
                                InfoRow("Total", MoneyFmt.rs(data.cashBank.total))
                                InfoRow("To collect (Baki)", MoneyFmt.rs(data.dues.collect), DokanlyColors.Orange)
                                InfoRow("To pay suppliers", MoneyFmt.rs(data.dues.pay), Color(0xFF1D4ED8))
                                if (!data.cashBank.note.isNullOrBlank()) {
                                    Spacer(Modifier.height(6.dp))
                                    Text(data.cashBank.note, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                    item {
                        SectionTitle("Quick actions")
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            TileButton(Icons.Filled.ArrowDownward, "Payment In", DokanlyColors.GreenSoft, DokanlyColors.Green, onPaymentIn, Modifier.weight(1f))
                            TileButton(Icons.Filled.ArrowUpward, "Payment Out", Color(0xFFDBEAFE), Color(0xFF1D4ED8), onPaymentOut, Modifier.weight(1f))
                            TileButton(Icons.Filled.Receipt, "Expense", DokanlyColors.OrangeSoft, DokanlyColors.Orange, onExpenses, Modifier.weight(1f))
                            TileButton(Icons.Filled.MenuBook, "Cash Book", DokanlyColors.MaroonSoft, DokanlyColors.Maroon, onCashBook, Modifier.weight(1f))
                        }
                        Spacer(Modifier.height(10.dp))
                        SecondaryButton(text = "Day Close — count today's cash", onClick = onDayClose, modifier = Modifier.fillMaxWidth())
                        Spacer(Modifier.height(10.dp))
                        SecondaryButton(text = "UPI Payments — collected payments", onClick = onPaymentsHistory, modifier = Modifier.fillMaxWidth())
                    }
                    item { SectionTitle("Recent payments") }
                    if (data.recent.isEmpty()) {
                        item { AppCard { EmptyState("No payments yet", "Payments from customers and to suppliers will appear here.") } }
                    } else {
                        items(data.recent.take(20)) { r ->
                            val isIn = r.kind == "payment"
                            AppCard {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    AvatarCircle(r.pname ?: "?")
                                    Spacer(Modifier.width(10.dp))
                                    Column(Modifier.weight(1f)) {
                                        Text(r.pname?.ifBlank { null } ?: if (isIn) "Customer" else "Supplier", fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Text(
                                            listOfNotNull(fmtDateTime(r.at), r.note?.ifBlank { null }).joinToString(" · "),
                                            color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        MoneyText(abs(r.amount), color = if (isIn) DokanlyColors.Green else Color(0xFF1D4ED8))
                                        Pill(if (isIn) "In" else "Out", if (isIn) DokanlyColors.GreenSoft else Color(0xFFDBEAFE), if (isIn) DokanlyColors.Green else Color(0xFF1D4ED8))
                                    }
                                }
                            }
                        }
                    }
                    item { SectionTitle("Recent expenses") }
                    if (data.expenses.isEmpty()) {
                        item { AppCard { EmptyState("No expenses yet", "Add shop expenses like rent, tea or transport from the Expense button.") } }
                    } else {
                        items(data.expenses.take(20)) { e ->
                            AppCard(onClick = onExpenses) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Filled.Receipt, contentDescription = null, tint = DokanlyColors.Orange)
                                    Spacer(Modifier.width(10.dp))
                                    Column(Modifier.weight(1f)) {
                                        Text(e.category, fontWeight = FontWeight.Bold)
                                        Text(
                                            listOfNotNull(fmtDateTime(e.at), e.note?.ifBlank { null }).joinToString(" · "),
                                            color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                    MoneyText(e.amount, color = DokanlyColors.Orange)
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

// ---------- Cash Book ----------

@Composable
fun CashBookScreen(
    state: LoadState<AccountingResponse>,
    range: String,
    onRange: (String) -> Unit,
    onRetry: () -> Unit,
    onBack: () -> Unit
) {
    var expandedDay by remember { mutableStateOf<String?>(null) }
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Cash Book", "Day-by-day money in and out with balance", onBack)
        Column(Modifier.padding(horizontal = 14.dp)) {
            RangeChips(listOf("week" to "Week", "month" to "Month", "all" to "All"), range, onRange)
            Spacer(Modifier.height(10.dp))
        }
        val data = state.data
        when {
            state.loading && data == null -> LoadingBox("Loading cash book…")
            data == null -> LoadErrorCard(state.error ?: "Cash book could not be loaded. Check your internet and try again.", onRetry)
            else -> {
                val rows = remember(data) { MoneyMath.daybookWithBalance(data.daybook) }
                LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (state.offline) item { OfflineNote() }
                    if (rows.isEmpty()) {
                        item { AppCard { EmptyState("No entries in this range", "Bills, payments and expenses will build your cash book here.") } }
                    }
                    items(rows, key = { it.day.date }) { row ->
                        val d = row.day
                        val expanded = expandedDay == d.date
                        AppCard(onClick = { expandedDay = if (expanded) null else d.date }) {
                            Column {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(dayLabel(d.date), fontWeight = FontWeight.Bold)
                                        Text(
                                            "In ${MoneyFmt.rs(row.moneyIn)} · Due given ${MoneyFmt.rs(d.dueIn)} · Out ${MoneyFmt.rs(d.out)}",
                                            color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                                        )
                                        if (d.onlineIn > 0) {
                                            Text("incl. online ${MoneyFmt.rs(d.onlineIn)}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                        }
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text("Balance", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                        MoneyText(row.balance, color = if (row.balance >= 0) DokanlyColors.Green else DokanlyColors.Red)
                                        Text(
                                            (if (row.net >= 0) "+" else "−") + MoneyFmt.rs(abs(row.net)),
                                            color = if (row.net >= 0) DokanlyColors.Green else DokanlyColors.Red,
                                            style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                                if (expanded) {
                                    Spacer(Modifier.height(8.dp))
                                    DividerLine()
                                    if (d.entries.isEmpty()) {
                                        Spacer(Modifier.height(6.dp))
                                        Text("No entry details for this day.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                    } else {
                                        d.entries.take(30).forEach { e ->
                                            Row(Modifier.fillMaxWidth().padding(vertical = 5.dp), verticalAlignment = Alignment.CenterVertically) {
                                                Column(Modifier.weight(1f)) {
                                                    Text(e.note?.ifBlank { null } ?: e.kind, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                                    Text("${e.debit} ← ${e.credit}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                                }
                                                MoneyText(e.amount, size = 13)
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                    if (data.note.isNotBlank()) {
                        item {
                            Text(data.note, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(vertical = 6.dp))
                        }
                    }
                    item { Spacer(Modifier.height(20.dp)) }
                }
            }
        }
    }
}

// ---------- Payment entry ----------

@Composable
fun PaymentEntryScreen(
    outgoing: Boolean,
    parties: List<PartyEntity>,
    saving: Boolean,
    onSave: (partyId: Long, partyName: String, amount: Double, note: String?) -> Unit,
    onBack: () -> Unit
) {
    var query by remember { mutableStateOf("") }
    var selected by remember { mutableStateOf<PartyEntity?>(null) }
    var amountText by remember { mutableStateOf("") }
    var noteText by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }

    val pool = remember(parties, outgoing, query) {
        val base = parties.filter { if (outgoing) it.type == "supplier" else it.type == "customer" }
        val sorted = base.sortedWith(compareByDescending<PartyEntity> { it.balance > 0 }.thenByDescending { it.balance }.thenBy { it.name.lowercase() })
        val q = query.trim().lowercase()
        if (q.isBlank()) sorted else sorted.filter { it.name.lowercase().contains(q) || it.phone.contains(q) }
    }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar(
            if (outgoing) "Payment Out" else "Payment In",
            if (outgoing) "Pay a supplier from your khata" else "Take payment from a customer",
            onBack
        )
        LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            item {
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    placeholder = { Text(if (outgoing) "Search supplier" else "Search customer") },
                    leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    if (outgoing) "Suppliers with money to pay come first." else "Customers with baki come first.",
                    color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                )
            }
            if (pool.isEmpty()) {
                item {
                    AppCard {
                        EmptyState(
                            if (outgoing) "No suppliers yet" else "No customers yet",
                            if (outgoing) "Add a supplier in Khata, or make a purchase with unpaid amount." else "Customers appear here when you make a due bill, or add one in Khata."
                        )
                    }
                }
            }
            items(pool.take(40), key = { it.id }) { party ->
                val isSelected = selected?.id == party.id
                AppCard(onClick = { selected = party; error = null }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        AvatarCircle(party.name.ifBlank { "?" })
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Text(party.name.ifBlank { "No name" }, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(party.phone.ifBlank { "No mobile" }, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        }
                        if (isSelected) {
                            Pill("Selected", DokanlyColors.Maroon, Color.White)
                            Spacer(Modifier.width(8.dp))
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            MoneyText(party.balance, color = if (party.balance > 0) DokanlyColors.Orange else DokanlyColors.Green)
                            Text(if (party.balance > 0) if (outgoing) "you pay" else "to collect" else "clear", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
            item {
                val party = selected
                AppCard {
                    Column {
                        if (party == null) {
                            Text("Choose a ${if (outgoing) "supplier" else "customer"} above, then enter the amount.", color = DokanlyColors.Muted)
                        } else {
                            InfoRow(party.name.ifBlank { "No name" }, MoneyFmt.rs(party.balance))
                            Spacer(Modifier.height(8.dp))
                            OutlinedTextField(
                                value = amountText,
                                onValueChange = { amountText = it; error = null },
                                label = { Text("Amount ₹") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                modifier = Modifier.fillMaxWidth()
                            )
                            if (party.balance > 0) {
                                Spacer(Modifier.height(8.dp))
                                PayChip("Full ${MoneyFmt.rs(party.balance)}", false) { amountText = trimAmount(party.balance) }
                            }
                            Spacer(Modifier.height(10.dp))
                            OutlinedTextField(
                                value = noteText,
                                onValueChange = { noteText = it },
                                label = { Text("Note (optional)") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            if (error != null) {
                                Spacer(Modifier.height(8.dp))
                                Text(error!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                            }
                            Spacer(Modifier.height(12.dp))
                            PrimaryButton(
                                text = if (saving) "Saving…" else if (outgoing) "Save Payment Out" else "Save Payment In",
                                enabled = !saving,
                                onClick = {
                                    val amount = MoneyFmt.parse(amountText)
                                    error = when {
                                        amount == null || amount <= 0 -> "Enter an amount above ₹0"
                                        amount > party.balance -> "Amount is more than the balance ${MoneyFmt.rs(party.balance)}"
                                        else -> null
                                    }
                                    if (error == null && amount != null) {
                                        onSave(party.id, party.name, amount, noteText.trim().ifBlank { null })
                                    }
                                },
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    }
                }
                Spacer(Modifier.height(20.dp))
            }
        }
    }
}

private fun trimAmount(v: Double): String = if (v % 1.0 == 0.0) v.toLong().toString() else v.toString()

// ---------- Expenses ----------

val FALLBACK_EXPENSE_CATEGORIES = listOf(
    "Rent", "Electricity", "Transport", "Packing", "Tea & Food", "Repair", "Salary Advance", "Marketing", "Other"
)

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun ExpensesScreen(
    state: LoadState<ExpensesResponse>,
    range: String,
    onRange: (String) -> Unit,
    onRetry: () -> Unit,
    saving: Boolean,
    onSaveExpense: (editId: Long?, req: ExpenseRequest) -> Unit,
    onDeleteExpense: (ExpenseDto) -> Unit,
    onBack: () -> Unit
) {
    var editing by remember { mutableStateOf<ExpenseDto?>(null) }
    var showSheet by remember { mutableStateOf(false) }
    val data = state.data

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Expenses", "Shop kharcha — rent, tea, transport and more", onBack)
        Column(Modifier.padding(horizontal = 14.dp)) {
            RangeChips(listOf("today" to "Today", "week" to "Week", "month" to "Month"), range, onRange)
            Spacer(Modifier.height(10.dp))
        }
        when {
            state.loading && data == null -> LoadingBox("Loading expenses…")
            data == null -> LoadErrorCard(state.error ?: "Expenses could not be loaded. Check your internet and try again.", onRetry)
            else -> {
                LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (state.offline) item { OfflineNote() }
                    item {
                        AppCard {
                            Column {
                                Text("Total expenses", color = DokanlyColors.Muted, style = MaterialTheme.typography.labelMedium)
                                MoneyText(data.total, color = DokanlyColors.Orange, size = 22)
                                if (data.byCategory.isNotEmpty()) {
                                    Spacer(Modifier.height(8.dp))
                                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                        data.byCategory.entries.sortedByDescending { it.value }.forEach { (cat, amt) ->
                                            Pill("$cat · ${MoneyFmt.rs(amt)}", DokanlyColors.OrangeSoft, DokanlyColors.Orange)
                                        }
                                    }
                                }
                                Spacer(Modifier.height(12.dp))
                                PrimaryButton(
                                    text = "Add Expense",
                                    onClick = { editing = null; showSheet = true },
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                        }
                    }
                    if (data.expenses.isEmpty()) {
                        item { AppCard { EmptyState("No expenses in this range", "Tap Add Expense to record rent, electricity, tea or any shop kharcha.") } }
                    }
                    items(data.expenses, key = { it.id }) { e ->
                        AppCard(onClick = { editing = e; showSheet = true }) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Filled.Receipt, contentDescription = null, tint = DokanlyColors.Orange)
                                Spacer(Modifier.width(10.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(e.category, fontWeight = FontWeight.Bold)
                                    Text(
                                        listOfNotNull(dayLabel(dayKeyOf(e.at)), e.note?.ifBlank { null }).joinToString(" · "),
                                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis
                                    )
                                }
                                MoneyText(e.amount, color = DokanlyColors.Orange)
                            }
                        }
                    }
                    item { Spacer(Modifier.height(20.dp)) }
                }
            }
        }
    }

    if (showSheet) {
        ExpenseSheet(
            editing = editing,
            categories = data?.categories?.ifEmpty { FALLBACK_EXPENSE_CATEGORIES } ?: FALLBACK_EXPENSE_CATEGORIES,
            saving = saving,
            onClose = { showSheet = false },
            onSave = { editId, req ->
                onSaveExpense(editId, req)
                showSheet = false
            },
            onDelete = { e ->
                onDeleteExpense(e)
                showSheet = false
            }
        )
    }
}

private fun dayKeyOf(epochMs: Long): String = com.bagbulshops.app.data.repo.dayKeyIst(epochMs)

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
private fun ExpenseSheet(
    editing: ExpenseDto?,
    categories: List<String>,
    saving: Boolean,
    onClose: () -> Unit,
    onSave: (editId: Long?, req: ExpenseRequest) -> Unit,
    onDelete: (ExpenseDto) -> Unit
) {
    var amountText by remember(editing?.id) { mutableStateOf(editing?.let { trimAmount(it.amount) } ?: "") }
    var category by remember(editing?.id) { mutableStateOf(editing?.category ?: categories.firstOrNull() ?: "Other") }
    var dayText by remember(editing?.id) { mutableStateOf(editing?.let { dayKeyOf(it.at) } ?: todayKeyIst()) }
    var noteText by remember(editing?.id) { mutableStateOf(editing?.note ?: "") }
    var error by remember { mutableStateOf<String?>(null) }
    var confirmDelete by remember { mutableStateOf(false) }

    ModalBottomSheet(onDismissRequest = onClose) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp).verticalScroll(rememberScrollState())) {
            SheetHeader(if (editing == null) "Add Expense" else "Edit Expense") { onClose() }
            OutlinedTextField(
                value = amountText,
                onValueChange = { amountText = it; error = null },
                label = { Text("Amount ₹ *") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(12.dp))
            Text("Category", color = DokanlyColors.Muted, style = MaterialTheme.typography.labelMedium)
            Spacer(Modifier.height(6.dp))
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                categories.forEach { cat ->
                    PayChip(cat, category == cat) { category = cat }
                }
            }
            Spacer(Modifier.height(12.dp))
            Text("Day", color = DokanlyColors.Muted, style = MaterialTheme.typography.labelMedium)
            Spacer(Modifier.height(6.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PayChip("Today", dayText == todayKeyIst()) { dayText = todayKeyIst() }
                PayChip("Yesterday", dayText == yesterdayKeyIst()) { dayText = yesterdayKeyIst() }
            }
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = dayText,
                onValueChange = { dayText = it.trim() },
                label = { Text("Date (yyyy-mm-dd)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = noteText,
                onValueChange = { noteText = it },
                label = { Text("Note (optional)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            if (error != null) {
                Spacer(Modifier.height(8.dp))
                Text(error!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(14.dp))
            PrimaryButton(
                text = if (saving) "Saving…" else "Save Expense",
                enabled = !saving,
                onClick = {
                    val amount = MoneyFmt.parse(amountText)
                    error = when {
                        amount == null || amount <= 0 -> "Enter an amount above ₹0"
                        !Regex("\\d{4}-\\d{2}-\\d{2}").matches(dayText) -> "Date must look like 2026-12-08"
                        else -> null
                    }
                    if (error == null && amount != null) {
                        onSave(editing?.id, ExpenseRequest(amount, category, noteText.trim().ifBlank { null }, dayText))
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )
            if (editing != null) {
                Spacer(Modifier.height(10.dp))
                SecondaryButton(text = "Delete expense", onClick = { confirmDelete = true }, modifier = Modifier.fillMaxWidth())
            }
            Spacer(Modifier.height(18.dp))
        }
    }
    if (confirmDelete && editing != null) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text("Delete this expense?") },
            text = { Text("${editing.category} · ${MoneyFmt.rs(editing.amount)} will be removed from your expenses.") },
            confirmButton = {
                PrimaryButton(text = "Yes, delete", onClick = { confirmDelete = false; onDelete(editing) })
            },
            dismissButton = {
                SecondaryButton(text = "Keep it", onClick = { confirmDelete = false })
            }
        )
    }
}

// ---------- Day Close ----------

val DENOMINATIONS = listOf(500, 200, 100, 50, 20, 10, 5, 2, 1)

@Composable
fun DayCloseScreen(
    state: LoadState<DayCloseResponse>,
    day: String,
    onDayChange: (String) -> Unit,
    onRetry: () -> Unit,
    saving: Boolean,
    onSave: (req: DayCloseRequest, cashNotes: Map<String, Int>?) -> Unit,
    onBack: () -> Unit
) {
    var dayText by remember(day) { mutableStateOf(day) }
    var countedText by remember { mutableStateOf("") }
    var noteText by remember { mutableStateOf("") }
    var counts by remember { mutableStateOf<Map<Int, Int>>(emptyMap()) }
    var error by remember { mutableStateOf<String?>(null) }

    val data = state.data
    LaunchedEffect(data?.day, data?.countedCash) {
        if (data != null && data.day == day) {
            countedText = data.countedCash?.let { trimAmount(it) } ?: countedText
        }
    }
    val helperTotal = counts.entries.sumOf { it.key * it.value }
    val counted = MoneyFmt.parse(countedText)
    val diff = if (data != null && counted != null) MoneyFmt.r2(counted - data.expectedCash) else null

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Day Close", "Count cash, match the day, close it", onBack)
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PayChip("Today", day == todayKeyIst()) { onDayChange(todayKeyIst()) }
                PayChip("Yesterday", day == yesterdayKeyIst()) { onDayChange(yesterdayKeyIst()) }
            }
            Spacer(Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = dayText,
                    onValueChange = { dayText = it.trim() },
                    label = { Text("Date (yyyy-mm-dd)") },
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                SecondaryButton(text = "Load", onClick = {
                    if (Regex("\\d{4}-\\d{2}-\\d{2}").matches(dayText)) onDayChange(dayText)
                    else error = "Date must look like 2026-12-08"
                })
            }
            Spacer(Modifier.height(10.dp))
            when {
                state.loading && data == null -> LoadingBox("Loading day tally…")
                data == null -> LoadErrorCard(state.error ?: "Day tally could not be loaded. Check your internet and try again.", onRetry)
                else -> {
                    if (state.offline) OfflineNote()
                    AppCard {
                        Column {
                            Text("Day tally · ${dayLabel(data.day)}", style = MaterialTheme.typography.titleMedium)
                            Spacer(Modifier.height(6.dp))
                            InfoRow("Opening cash", MoneyFmt.rs(data.openingCash))
                            InfoRow("Sales", MoneyFmt.rs(data.sales))
                            InfoRow("Cash sales", MoneyFmt.rs(data.cash))
                            InfoRow("UPI sales", MoneyFmt.rs(data.upi))
                            InfoRow("Due given (Baki)", MoneyFmt.rs(data.dueGiven), DokanlyColors.Orange)
                            InfoRow("Dues received", MoneyFmt.rs(data.duesReceived), DokanlyColors.Green)
                            InfoRow("Supplier paid", MoneyFmt.rs(data.supplierPaid))
                            InfoRow("Expenses", MoneyFmt.rs(data.expenses), DokanlyColors.Orange)
                            DividerLine()
                            InfoRow("Expected cash", MoneyFmt.rs(data.expectedCash))
                            InfoRow("Net profit", MoneyFmt.rs(data.netProfit), if (data.netProfit >= 0) DokanlyColors.Green else DokanlyColors.Red)
                            InfoRow("Bills", data.bills.toString())
                            InfoRow("Online orders", data.orders.toString())
                            if (data.countedCash != null) {
                                Spacer(Modifier.height(6.dp))
                                Pill("Day already closed · counted ${MoneyFmt.rs(data.countedCash)}", DokanlyColors.GreenSoft, DokanlyColors.Green)
                            }
                        }
                    }
                    SectionTitle("Cash count helper")
                    AppCard {
                        Column {
                            Text("Count your notes — the total fills in below.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            Spacer(Modifier.height(8.dp))
                            DENOMINATIONS.forEach { denom ->
                                val count = counts[denom] ?: 0
                                Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Text("₹$denom", fontWeight = FontWeight.Bold, modifier = Modifier.width(64.dp))
                                    IconButton(onClick = { counts = counts + (denom to maxOf(0, count - 1)) }) {
                                        Icon(Icons.Filled.Remove, contentDescription = "Less ₹$denom notes")
                                    }
                                    Text(count.toString(), fontWeight = FontWeight.Bold, modifier = Modifier.width(36.dp))
                                    IconButton(onClick = { counts = counts + (denom to count + 1) }) {
                                        Icon(Icons.Filled.Add, contentDescription = "More ₹$denom notes")
                                    }
                                    Spacer(Modifier.weight(1f))
                                    MoneyText((denom * count).toDouble(), size = 13)
                                }
                            }
                            DividerLine()
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text("Counted total", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                    MoneyText(helperTotal.toDouble(), size = 19)
                                }
                                SecondaryButton(text = "Use as counted cash", onClick = { countedText = helperTotal.toString() })
                            }
                        }
                    }
                    SectionTitle("Close the day")
                    AppCard {
                        Column {
                            OutlinedTextField(
                                value = countedText,
                                onValueChange = { countedText = it; error = null },
                                label = { Text("Counted cash ₹ *") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                modifier = Modifier.fillMaxWidth()
                            )
                            if (diff != null) {
                                Spacer(Modifier.height(8.dp))
                                Text(
                                    when {
                                        diff == 0.0 -> "Perfect match — counted cash equals expected cash."
                                        diff < 0 -> "Short by ${MoneyFmt.rs(abs(diff))}"
                                        else -> "Extra ${MoneyFmt.rs(diff)}"
                                    },
                                    color = when {
                                        diff == 0.0 -> DokanlyColors.Green
                                        diff < 0 -> DokanlyColors.Red
                                        else -> DokanlyColors.Orange
                                    },
                                    fontWeight = FontWeight.Bold
                                )
                            }
                            Spacer(Modifier.height(10.dp))
                            OutlinedTextField(
                                value = noteText,
                                onValueChange = { noteText = it },
                                label = { Text("Note (optional)") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            if (error != null) {
                                Spacer(Modifier.height(8.dp))
                                Text(error!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                            }
                            Spacer(Modifier.height(12.dp))
                            PrimaryButton(
                                text = if (saving) "Saving…" else "Save Day Close",
                                enabled = !saving,
                                onClick = {
                                    val c = MoneyFmt.parse(countedText)
                                    error = when {
                                        c == null || c < 0 -> "Enter the counted cash (₹0 or more)"
                                        else -> null
                                    }
                                    if (error == null && c != null) {
                                        val notes = counts.filterValues { it > 0 }.mapKeys { it.key.toString() }
                                        onSave(
                                            DayCloseRequest(day, c, noteText.trim().ifBlank { null }),
                                            notes.ifEmpty { null }
                                        )
                                    }
                                },
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(Modifier.height(6.dp))
                            Text(
                                "Without internet the day close saves on the phone and syncs later. The note-by-note cash count needs internet.",
                                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                            )
                        }
                    }
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}
