package com.bagbulshops.app.ui.screens

import androidx.compose.foundation.background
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.LocalShipping
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Send
import androidx.compose.material.icons.filled.ShoppingCart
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.bagbulshops.app.data.api.PurchasesResponse
import com.bagbulshops.app.data.api.RestockDraftRequest
import com.bagbulshops.app.data.api.SupplierOrderDto
import com.bagbulshops.app.data.api.SupplierOrderItemDto
import com.bagbulshops.app.data.api.SupplierOrderRequest
import com.bagbulshops.app.data.api.SupplierOrdersResponse
import com.bagbulshops.app.data.api.VariantDto
import com.bagbulshops.app.data.api.dokanlyJson
import com.bagbulshops.app.data.local.ItemEntity
import com.bagbulshops.app.data.local.PartyEntity
import com.bagbulshops.app.data.local.PendingActionEntity
import com.bagbulshops.app.data.repo.KIND_SUPPLIER_ORDER_CREATE
import com.bagbulshops.app.data.repo.PurchasePayload
import com.bagbulshops.app.data.repo.SupplierOrderPayload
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
import com.bagbulshops.app.ui.components.SheetHeader
import com.bagbulshops.app.ui.components.fmtDate
import com.bagbulshops.app.ui.components.fmtDateTime
import com.bagbulshops.app.ui.theme.DokanlyColors
import kotlinx.serialization.decodeFromString

private data class PurchaseLine(
    val item: ItemEntity,
    val variant: VariantDto?,
    val qty: Int,
    val buyText: String
) {
    val key: String get() = "${item.id}:${variant?.id ?: 0}"
    val buyPrice: Double? get() = MoneyFmt.parse(buyText)
    val lineTotal: Double get() = MoneyFmt.r2((buyPrice ?: 0.0) * qty)
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PurchaseNewScreen(
    items: List<ItemEntity>,
    variantsOf: (ItemEntity) -> List<VariantDto>,
    suppliers: List<PartyEntity>,
    saving: Boolean,
    onSave: (List<PurchasePayload>) -> Unit,
    onBack: () -> Unit
) {
    var query by remember { mutableStateOf("") }
    var lines by remember { mutableStateOf<List<PurchaseLine>>(emptyList()) }
    var variantItem by remember { mutableStateOf<ItemEntity?>(null) }
    var useNewSupplier by remember { mutableStateOf(suppliers.isEmpty()) }
    var selectedSupplier by remember { mutableStateOf<PartyEntity?>(null) }
    var newSupplierName by remember { mutableStateOf("") }
    var newSupplierPhone by remember { mutableStateOf("") }
    var paidText by remember { mutableStateOf("") }
    var paidTouched by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    val total = MoneyFmt.r2(lines.sumOf { it.lineTotal })
    LaunchedEffect(total) {
        if (!paidTouched) paidText = if (total % 1.0 == 0.0) total.toLong().toString() else total.toString()
    }
    val paid = (MoneyFmt.parse(paidText) ?: 0.0).coerceIn(0.0, total)
    val unpaidTotal = MoneyFmt.r2(total - paid)

    val filtered = remember(items, query) {
        val q = query.trim().lowercase()
        val base = items.filter { it.active == 1 }
        val matched = if (q.isBlank()) base else base.filter { it.name.lowercase().contains(q) || it.category.lowercase().contains(q) }
        StockRules.sortItems(matched, { it.effectiveStock }, { it.preorderOn }, { it.name })
    }

    fun addLine(item: ItemEntity, variant: VariantDto?) {
        val key = "${item.id}:${variant?.id ?: 0}"
        val existing = lines.firstOrNull { it.key == key }
        lines = if (existing != null) {
            lines.map { if (it.key == key) it.copy(qty = it.qty + 1) else it }
        } else {
            val buy = variant?.buyPrice ?: item.buyPrice
            lines + PurchaseLine(item, variant, 1, if (buy % 1.0 == 0.0) buy.toLong().toString() else buy.toString())
        }
        error = null
    }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("New Purchase", "Stock you bought — paid now or supplier baki", onBack)
        LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            item {
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    placeholder = { Text("Search item to add") },
                    leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(6.dp))
                Text("Tap an item to add it. Out-of-stock items sit at the bottom.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
            }
            items(filtered.take(30), key = { "pick-${it.id}" }) { item ->
                val out = StockRules.isOutOfStock(item.effectiveStock, item.preorderOn)
                AppCard(onClick = {
                    val vars = variantsOf(item)
                    if (vars.isEmpty()) addLine(item, null) else variantItem = item
                }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(item.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(
                                if (out) "Out of stock — good time to restock" else "Stock ${item.effectiveStock} · buy ${MoneyFmt.rs(item.buyPrice)}",
                                color = if (out) DokanlyColors.Red else DokanlyColors.Muted,
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                        Icon(Icons.Filled.Add, contentDescription = "Add to purchase", tint = DokanlyColors.Maroon)
                    }
                }
            }
            item { SectionTitle("Purchase lines") }
            if (lines.isEmpty()) {
                item { AppCard { EmptyState("No items added yet", "Tap items above to build this purchase.") } }
            }
            items(lines, key = { "line-${it.key}" }) { line ->
                AppCard {
                    Column {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                line.item.name + (line.variant?.let { " (${it.name})" } ?: ""),
                                fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis
                            )
                            MoneyText(line.lineTotal)
                            IconButton(onClick = { lines = lines.filterNot { it.key == line.key } }, modifier = Modifier.size(32.dp)) {
                                Icon(Icons.Filled.Close, contentDescription = "Remove line", tint = DokanlyColors.Red, modifier = Modifier.size(18.dp))
                            }
                        }
                        Spacer(Modifier.height(6.dp))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("Qty", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            IconButton(onClick = {
                                lines = lines.mapNotNull { l ->
                                    if (l.key != line.key) l else if (l.qty <= 1) null else l.copy(qty = l.qty - 1)
                                }
                            }) { Icon(Icons.Filled.Remove, contentDescription = "Less quantity") }
                            Text(line.qty.toString(), fontWeight = FontWeight.Bold)
                            IconButton(onClick = { lines = lines.map { if (it.key == line.key) it.copy(qty = it.qty + 1) else it } }) {
                                Icon(Icons.Filled.Add, contentDescription = "More quantity")
                            }
                            Spacer(Modifier.width(10.dp))
                            OutlinedTextField(
                                value = line.buyText,
                                onValueChange = { t -> lines = lines.map { if (it.key == line.key) it.copy(buyText = t) else it } },
                                label = { Text("Buy ₹ / pc") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
            }
            item {
                SectionTitle("Supplier")
                AppCard {
                    Column {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            PayChip("From khata", !useNewSupplier) { useNewSupplier = false }
                            PayChip("New supplier", useNewSupplier) { useNewSupplier = true }
                        }
                        Spacer(Modifier.height(10.dp))
                        if (useNewSupplier) {
                            OutlinedTextField(value = newSupplierName, onValueChange = { newSupplierName = it }, label = { Text("Supplier name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                            Spacer(Modifier.height(8.dp))
                            OutlinedTextField(
                                value = newSupplierPhone,
                                onValueChange = { newSupplierPhone = it.filter { c -> c.isDigit() }.take(15) },
                                label = { Text("Supplier mobile (optional)") },
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                                modifier = Modifier.fillMaxWidth()
                            )
                        } else {
                            if (suppliers.isEmpty()) {
                                Text("No suppliers in khata yet. Use New supplier, or add one in Khata.", color = DokanlyColors.Muted)
                            } else {
                                suppliers.take(12).forEach { s ->
                                    Row(
                                        Modifier.fillMaxWidth().padding(vertical = 6.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        AvatarCircle(s.name.ifBlank { "?" }, 36)
                                        Spacer(Modifier.width(10.dp))
                                        Column(Modifier.weight(1f)) {
                                            Text(s.name.ifBlank { "No name" }, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            Text(s.phone.ifBlank { "No mobile" }, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                        }
                                        if (selectedSupplier?.id == s.id) Pill("Selected", DokanlyColors.Maroon, androidx.compose.ui.graphics.Color.White)
                                        else SecondaryButton(text = "Choose", onClick = { selectedSupplier = s })
                                    }
                                    DividerLine()
                                }
                            }
                        }
                    }
                }
            }
            item {
                SectionTitle("Payment")
                AppCard {
                    Column {
                        InfoRow("Purchase total", MoneyFmt.rs(total))
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(
                            value = paidText,
                            onValueChange = { paidText = it; paidTouched = true; error = null },
                            label = { Text("Paid now ₹") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(Modifier.height(6.dp))
                        PayChip("Full ${MoneyFmt.rs(total)}", false) { paidText = if (total % 1.0 == 0.0) total.toLong().toString() else total.toString(); paidTouched = true }
                        Spacer(Modifier.height(8.dp))
                        InfoRow("Supplier baki (unpaid)", MoneyFmt.rs(unpaidTotal), if (unpaidTotal > 0) DokanlyColors.Orange else DokanlyColors.Green)
                        if (error != null) {
                            Spacer(Modifier.height(8.dp))
                            Text(error!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                        }
                        Spacer(Modifier.height(12.dp))
                        PrimaryButton(
                            text = if (saving) "Saving…" else "Save Purchase · ${MoneyFmt.rs(total)}",
                            enabled = !saving,
                            onClick = {
                                val supplierName = if (useNewSupplier) newSupplierName.trim() else (selectedSupplier?.name ?: "")
                                val supplierPhone = if (useNewSupplier) newSupplierPhone.trim().ifBlank { null } else selectedSupplier?.phone?.ifBlank { null }
                                val badLine = lines.firstOrNull { it.buyPrice == null || it.buyPrice!! < 0 }
                                error = when {
                                    lines.isEmpty() -> "Add at least one item"
                                    badLine != null -> "Enter a buy price for ${badLine.item.name}"
                                    unpaidTotal > 0 && supplierName.isBlank() -> "Unpaid amount needs a supplier name"
                                    else -> null
                                }
                                if (error == null) {
                                    var remainingPaid = paid
                                    val payloads = lines.map { line ->
                                        val lineTotal = line.lineTotal
                                        val paidPortion = minOf(remainingPaid, lineTotal)
                                        val unpaidLine = MoneyFmt.r2(lineTotal - paidPortion)
                                        remainingPaid = MoneyFmt.r2(remainingPaid - paidPortion)
                                        PurchasePayload(
                                            itemName = line.item.name,
                                            productId = line.item.id,
                                            variantId = line.variant?.id,
                                            qty = line.qty,
                                            buyPrice = line.buyPrice,
                                            supplierName = supplierName.ifBlank { null },
                                            supplierPhone = supplierPhone,
                                            unpaid = if (unpaidLine > 0) unpaidLine else null,
                                            note = "Purchase"
                                        )
                                    }.toMutableList()
                                    val targetUnpaid = MoneyFmt.r2(total - paid)
                                    val sumUnpaid = MoneyFmt.r2(payloads.sumOf { it.unpaid ?: 0.0 })
                                    val roundingDiff = MoneyFmt.r2(targetUnpaid - sumUnpaid)
                                    if (roundingDiff != 0.0 && payloads.isNotEmpty()) {
                                        val last = payloads.last()
                                        val adjusted = MoneyFmt.r2((last.unpaid ?: 0.0) + roundingDiff)
                                        payloads[payloads.lastIndex] = last.copy(unpaid = if (adjusted > 0) adjusted else null)
                                    }
                                    onSave(payloads)
                                }
                            },
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
                Spacer(Modifier.height(20.dp))
            }
        }
    }

    variantItem?.let { item ->
        ModalBottomSheet(onDismissRequest = { variantItem = null }) {
            Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                SheetHeader(item.name) { variantItem = null }
                Text("Choose a variant to purchase", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                Spacer(Modifier.height(10.dp))
                variantsOf(item).forEach { v ->
                    AppCard(onClick = { addLine(item, v); variantItem = null }) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(v.name, fontWeight = FontWeight.Bold)
                                Text("Stock ${v.stock} · buy ${MoneyFmt.rs(v.buyPrice ?: item.buyPrice)}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            }
                            Icon(Icons.Filled.Add, contentDescription = "Add variant", tint = DokanlyColors.Maroon)
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                }
                Spacer(Modifier.height(12.dp))
            }
        }
    }
}

// ---------- Purchases list ----------

@Composable
fun PurchasesScreen(
    state: LoadState<PurchasesResponse>,
    onRetry: () -> Unit,
    onNewPurchase: () -> Unit,
    onBack: () -> Unit
) {
    val data = state.data
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Purchases", "Stock you bought, newest first", onBack)
        when {
            state.loading && data == null -> LoadingBox("Loading purchases…")
            data == null -> LoadErrorCard(state.error ?: "Purchases could not be loaded. Check your internet and try again.", onRetry)
            else -> {
                val total = MoneyFmt.r2(data.rows.sumOf { it.delta * (it.buyPrice ?: 0.0) })
                LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (state.offline) item { OfflineNote() }
                    item {
                        AppCard {
                            Column {
                                Text("Total purchase value", color = DokanlyColors.Muted, style = MaterialTheme.typography.labelMedium)
                                MoneyText(total, color = DokanlyColors.Maroon, size = 22)
                                Spacer(Modifier.height(10.dp))
                                PrimaryButton(text = "New Purchase", onClick = onNewPurchase, modifier = Modifier.fillMaxWidth())
                            }
                        }
                    }
                    if (data.rows.isEmpty()) {
                        item { AppCard { EmptyState("No purchases yet", "Tap New Purchase when you buy stock from a supplier.") } }
                    }
                    items(data.rows) { row ->
                        AppCard {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Filled.ShoppingCart, contentDescription = null, tint = DokanlyColors.Maroon)
                                Spacer(Modifier.width(10.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(row.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(
                                        "${row.delta} pcs · buy ${row.buyPrice?.let { MoneyFmt.rs(it) } ?: "—"} · ${row.supplier?.ifBlank { null } ?: "—"}",
                                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis
                                    )
                                    Text(fmtDate(row.at), color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                }
                                MoneyText(MoneyFmt.r2(row.delta * (row.buyPrice ?: 0.0)))
                            }
                        }
                    }
                    item { Spacer(Modifier.height(20.dp)) }
                }
            }
        }
    }
}

// ---------- Supplier orders ----------

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SupplierOrdersScreen(
    state: LoadState<SupplierOrdersResponse>,
    pendingActions: List<PendingActionEntity>,
    items: List<ItemEntity>,
    suppliers: List<PartyEntity>,
    saving: Boolean,
    confirmOrder: SupplierOrderDto?,
    onDismissConfirm: () -> Unit,
    onCreateOrder: (SupplierOrderRequest) -> Unit,
    onRestock: (RestockDraftRequest) -> Unit,
    onMarkSent: (Long) -> Unit,
    onRetry: () -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    var showNew by remember { mutableStateOf(false) }
    var showRestock by remember { mutableStateOf(false) }
    var reviewOrder by remember { mutableStateOf<SupplierOrderDto?>(null) }
    var awaitingWhatsapp by remember { mutableStateOf<SupplierOrderDto?>(null) }

    val data = state.data
    val pendingOrders = pendingActions.filter { it.kind == KIND_SUPPLIER_ORDER_CREATE }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Supplier Orders", "Order stock on WhatsApp — you approve every send", onBack)
        LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    PrimaryButton(text = "New Order", onClick = { showNew = true }, modifier = Modifier.weight(1f))
                    SecondaryButton(text = "Restock from low stock", onClick = { showRestock = true }, modifier = Modifier.weight(1f))
                }
                Spacer(Modifier.height(4.dp))
                Text(
                    "Orders are drafts first. Nothing goes to WhatsApp until you tap Send and confirm.",
                    color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                )
            }
            if (pendingOrders.isNotEmpty()) {
                item { SectionTitle("Saved on phone — waiting to sync") }
                items(pendingOrders, key = { it.clientRef }) { action ->
                    val payload = remember(action.clientRef) {
                        try { dokanlyJson.decodeFromString<SupplierOrderPayload>(action.payloadJson) } catch (_: Exception) { null }
                    }
                    AppCard {
                        Column {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(payload?.supplierName ?: action.summary, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                                Pill("Waiting to sync", DokanlyColors.OrangeSoft, DokanlyColors.Orange)
                            }
                            Text(
                                payload?.items?.joinToString(", ") { "${it.name} ×${it.qty}" } ?: "",
                                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                            )
                            Spacer(Modifier.height(4.dp))
                            Text("Send unlocks after this syncs. See Pending Sync in More.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
            when {
                state.loading && data == null -> item { LoadingBox("Loading orders…") }
                data == null -> item { LoadErrorCard(state.error ?: "Orders could not be loaded. Check your internet and try again.", onRetry) }
                else -> {
                    if (state.offline) item { OfflineNote() }
                    item { SectionTitle("Orders") }
                    if (data.orders.isEmpty() && pendingOrders.isEmpty()) {
                        item { AppCard { EmptyState("No supplier orders yet", "Tap New Order to make your first order draft.") } }
                    }
                    items(data.orders, key = { it.id }) { order ->
                        val orderItems = remember(order.id, order.itemsJson) { parseOrderItems(order.itemsJson) }
                        AppCard {
                            Column {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Filled.LocalShipping, contentDescription = null, tint = DokanlyColors.Maroon)
                                    Spacer(Modifier.width(10.dp))
                                    Column(Modifier.weight(1f)) {
                                        Text(order.supplierName?.ifBlank { null } ?: "Supplier", fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Text(fmtDateTime(order.createdAt), color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                    }
                                    Pill(
                                        if (order.status == "sent") "Sent" else "Draft",
                                        if (order.status == "sent") DokanlyColors.GreenSoft else DokanlyColors.OrangeSoft,
                                        if (order.status == "sent") DokanlyColors.Green else DokanlyColors.Orange
                                    )
                                }
                                Spacer(Modifier.height(6.dp))
                                Text(
                                    orderItems.joinToString(", ") { "${it.name} ×${it.qty}" }.ifBlank { "No items" },
                                    color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                                )
                                if (order.text.isNotBlank()) {
                                    Spacer(Modifier.height(6.dp))
                                    Text(order.text, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 3, overflow = TextOverflow.Ellipsis)
                                }
                                if (order.status != "sent") {
                                    Spacer(Modifier.height(10.dp))
                                    PrimaryButton(text = "Review & Send", onClick = { reviewOrder = order }, modifier = Modifier.fillMaxWidth())
                                }
                            }
                        }
                    }
                }
            }
            item { Spacer(Modifier.height(20.dp)) }
        }
    }

    if (showNew) {
        NewSupplierOrderSheet(
            items = items,
            suppliers = suppliers,
            saving = saving,
            onClose = { showNew = false },
            onCreate = { req ->
                showNew = false
                onCreateOrder(req)
            }
        )
    }
    if (showRestock) {
        RestockSheet(
            suppliers = suppliers,
            saving = saving,
            onClose = { showRestock = false },
            onRestock = { req ->
                showRestock = false
                onRestock(req)
            }
        )
    }

    val toConfirm = confirmOrder ?: reviewOrder
    if (toConfirm != null && awaitingWhatsapp == null) {
        ModalBottomSheet(onDismissRequest = { reviewOrder = null; onDismissConfirm() }) {
            Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                SheetHeader("Send this order?") { reviewOrder = null; onDismissConfirm() }
                Text(
                    "${toConfirm.supplierName ?: "Supplier"}${toConfirm.supplierPhone?.let { " · $it" } ?: ""}",
                    fontWeight = FontWeight.Bold
                )
                Spacer(Modifier.height(6.dp))
                Text("This exact message opens in WhatsApp. You press send there.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                Spacer(Modifier.height(10.dp))
                Box(
                    Modifier.fillMaxWidth().height(220.dp).background(DokanlyColors.Bg).verticalScroll(rememberScrollState()).padding(12.dp)
                ) {
                    Text(toConfirm.text.ifBlank { orderTextFallback(toConfirm) }, style = MaterialTheme.typography.bodyMedium)
                }
                Spacer(Modifier.height(12.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    SecondaryButton(text = "Close", onClick = { reviewOrder = null; onDismissConfirm() }, modifier = Modifier.weight(1f))
                    PrimaryButton(
                        text = "Send on WhatsApp",
                        onClick = {
                            val phone = toConfirm.supplierPhone ?: ""
                            val text = toConfirm.text.ifBlank { orderTextFallback(toConfirm) }
                            if (phone.isNotBlank()) ReceiptPdf.whatsappText(context, phone, text)
                            else ReceiptPdf.shareText(context, text, "Supplier order")
                            awaitingWhatsapp = toConfirm
                            reviewOrder = null
                            onDismissConfirm()
                        },
                        modifier = Modifier.weight(1f)
                    )
                }
                Spacer(Modifier.height(18.dp))
            }
        }
    }

    awaitingWhatsapp?.let { order ->
        AlertDialog(
            onDismissRequest = { awaitingWhatsapp = null },
            title = { Text("Did WhatsApp open?") },
            text = { Text("Did WhatsApp open with this order for ${order.supplierName ?: "the supplier"}? Mark it sent only if you sent the message.") },
            confirmButton = {
                PrimaryButton(text = "Yes, mark sent", onClick = {
                    awaitingWhatsapp = null
                    onMarkSent(order.id)
                })
            },
            dismissButton = {
                SecondaryButton(text = "Not yet", onClick = { awaitingWhatsapp = null })
            }
        )
    }
}

private fun parseOrderItems(itemsJson: String): List<SupplierOrderItemDto> = try {
    dokanlyJson.decodeFromString<List<SupplierOrderItemDto>>(itemsJson)
} catch (_: Exception) {
    emptyList()
}

private fun orderTextFallback(order: SupplierOrderDto): String {
    val lines = parseOrderItems(order.itemsJson).joinToString("\n") { "${it.name} ×${it.qty}" }
    return "Namaste, please send these items:\n$lines"
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NewSupplierOrderSheet(
    items: List<ItemEntity>,
    suppliers: List<PartyEntity>,
    saving: Boolean,
    onClose: () -> Unit,
    onCreate: (SupplierOrderRequest) -> Unit
) {
    var useNewSupplier by remember { mutableStateOf(suppliers.isEmpty()) }
    var selectedSupplier by remember { mutableStateOf<PartyEntity?>(null) }
    var newName by remember { mutableStateOf("") }
    var newPhone by remember { mutableStateOf("") }
    var query by remember { mutableStateOf("") }
    var customName by remember { mutableStateOf("") }
    var orderItems by remember { mutableStateOf<List<SupplierOrderItemDto>>(emptyList()) }
    var noteText by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }

    val filtered = remember(items, query) {
        val q = query.trim().lowercase()
        val base = items.filter { it.active == 1 }
        val matched = if (q.isBlank()) base else base.filter { it.name.lowercase().contains(q) }
        StockRules.sortItems(matched, { it.effectiveStock }, { it.preorderOn }, { it.name })
    }

    fun addItem(name: String) {
        val clean = name.trim()
        if (clean.isBlank()) return
        val existing = orderItems.firstOrNull { it.name.equals(clean, ignoreCase = true) }
        orderItems = if (existing != null) {
            orderItems.map { if (it.name.equals(clean, ignoreCase = true)) it.copy(qty = it.qty + 1) else it }
        } else orderItems + SupplierOrderItemDto(clean, 1)
        error = null
    }

    ModalBottomSheet(onDismissRequest = onClose) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp).verticalScroll(rememberScrollState())) {
            SheetHeader("New Supplier Order") { onClose() }
            SupplierPicker(
                suppliers = suppliers,
                useNew = useNewSupplier,
                onUseNew = { useNewSupplier = it },
                selected = selectedSupplier,
                onSelect = { selectedSupplier = it },
                newName = newName,
                onNewName = { newName = it },
                newPhone = newPhone,
                onNewPhone = { newPhone = it }
            )
            Spacer(Modifier.height(12.dp))
            Text("Items to order", color = DokanlyColors.Muted, style = MaterialTheme.typography.labelMedium)
            Spacer(Modifier.height(6.dp))
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                placeholder = { Text("Search your items") },
                leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(6.dp))
            filtered.take(8).forEach { item ->
                Row(Modifier.fillMaxWidth().padding(vertical = 5.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(item.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text("Stock ${item.effectiveStock}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                    }
                    SecondaryButton(text = "Add", onClick = { addItem(item.name) })
                }
                DividerLine()
            }
            Spacer(Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = customName,
                    onValueChange = { customName = it },
                    label = { Text("Or type item name") },
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                SecondaryButton(text = "Add", onClick = { addItem(customName); customName = "" })
            }
            if (orderItems.isNotEmpty()) {
                Spacer(Modifier.height(10.dp))
                Text("In this order", fontWeight = FontWeight.Bold)
                orderItems.forEach { oi ->
                    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(oi.name, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                        IconButton(onClick = {
                            orderItems = orderItems.mapNotNull { x ->
                                if (x.name != oi.name) x else if (x.qty <= 1) null else x.copy(qty = x.qty - 1)
                            }
                        }) { Icon(Icons.Filled.Remove, contentDescription = "Less") }
                        Text(oi.qty.toString(), fontWeight = FontWeight.Bold)
                        IconButton(onClick = { orderItems = orderItems.map { if (it.name == oi.name) it.copy(qty = it.qty + 1) else it } }) {
                            Icon(Icons.Filled.Add, contentDescription = "More")
                        }
                        IconButton(onClick = { orderItems = orderItems.filterNot { it.name == oi.name } }, modifier = Modifier.size(32.dp)) {
                            Icon(Icons.Filled.Close, contentDescription = "Remove item", tint = DokanlyColors.Red, modifier = Modifier.size(18.dp))
                        }
                    }
                }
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
            Spacer(Modifier.height(14.dp))
            PrimaryButton(
                text = if (saving) "Saving…" else "Create Draft",
                enabled = !saving,
                onClick = {
                    val name = if (useNewSupplier) newName.trim() else (selectedSupplier?.name ?: "")
                    val phone = if (useNewSupplier) newPhone.trim().ifBlank { null } else selectedSupplier?.phone?.ifBlank { null }
                    error = when {
                        name.isBlank() -> "Choose or type a supplier"
                        orderItems.isEmpty() -> "Add at least one item"
                        else -> null
                    }
                    if (error == null) {
                        onCreate(SupplierOrderRequest(name, phone, orderItems, noteText.trim().ifBlank { null }))
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(18.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun RestockSheet(
    suppliers: List<PartyEntity>,
    saving: Boolean,
    onClose: () -> Unit,
    onRestock: (RestockDraftRequest) -> Unit
) {
    var useNewSupplier by remember { mutableStateOf(suppliers.isEmpty()) }
    var selectedSupplier by remember { mutableStateOf<PartyEntity?>(null) }
    var newName by remember { mutableStateOf("") }
    var newPhone by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }

    ModalBottomSheet(onDismissRequest = onClose) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp).verticalScroll(rememberScrollState())) {
            SheetHeader("Restock from low stock") { onClose() }
            Text(
                "Dokanly makes an order draft from your low-stock items. You review it before anything is sent.",
                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
            )
            Spacer(Modifier.height(10.dp))
            SupplierPicker(
                suppliers = suppliers,
                useNew = useNewSupplier,
                onUseNew = { useNewSupplier = it },
                selected = selectedSupplier,
                onSelect = { selectedSupplier = it },
                newName = newName,
                onNewName = { newName = it },
                newPhone = newPhone,
                onNewPhone = { newPhone = it }
            )
            if (error != null) {
                Spacer(Modifier.height(8.dp))
                Text(error!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(14.dp))
            PrimaryButton(
                text = if (saving) "Making draft…" else "Make restock draft",
                enabled = !saving,
                onClick = {
                    val name = if (useNewSupplier) newName.trim() else (selectedSupplier?.name ?: "")
                    val phone = if (useNewSupplier) newPhone.trim().ifBlank { null } else selectedSupplier?.phone?.ifBlank { null }
                    error = if (name.isBlank()) "Choose or type a supplier" else null
                    if (error == null) onRestock(RestockDraftRequest(name, phone))
                },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(18.dp))
        }
    }
}

@Composable
private fun SupplierPicker(
    suppliers: List<PartyEntity>,
    useNew: Boolean,
    onUseNew: (Boolean) -> Unit,
    selected: PartyEntity?,
    onSelect: (PartyEntity) -> Unit,
    newName: String,
    onNewName: (String) -> Unit,
    newPhone: String,
    onNewPhone: (String) -> Unit
) {
    Text("Supplier", color = DokanlyColors.Muted, style = MaterialTheme.typography.labelMedium)
    Spacer(Modifier.height(6.dp))
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        PayChip("From khata", !useNew) { onUseNew(false) }
        PayChip("New supplier", useNew) { onUseNew(true) }
    }
    Spacer(Modifier.height(10.dp))
    if (useNew) {
        OutlinedTextField(value = newName, onValueChange = onNewName, label = { Text("Supplier name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(
            value = newPhone,
            onValueChange = { onNewPhone(it.filter { c -> c.isDigit() }.take(15)) },
            label = { Text("Supplier mobile (for WhatsApp)") },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
            modifier = Modifier.fillMaxWidth()
        )
    } else {
        if (suppliers.isEmpty()) {
            Text("No suppliers in khata yet. Use New supplier, or add one in Khata.", color = DokanlyColors.Muted)
        } else {
            suppliers.take(10).forEach { s ->
                Row(Modifier.fillMaxWidth().padding(vertical = 5.dp), verticalAlignment = Alignment.CenterVertically) {
                    AvatarCircle(s.name.ifBlank { "?" }, 36)
                    Spacer(Modifier.width(10.dp))
                    Column(Modifier.weight(1f)) {
                        Text(s.name.ifBlank { "No name" }, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(s.phone.ifBlank { "No mobile" }, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                    }
                    if (selected?.id == s.id) Pill("Selected", DokanlyColors.Maroon, androidx.compose.ui.graphics.Color.White)
                    else SecondaryButton(text = "Choose", onClick = { onSelect(s) })
                }
                DividerLine()
            }
        }
    }
}
