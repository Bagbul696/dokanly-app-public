package com.bagbulshops.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.LocalOffer
import androidx.compose.material.icons.filled.Print
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.bagbulshops.app.data.api.AbandonedCartsResponse
import com.bagbulshops.app.data.api.CatDto
import com.bagbulshops.app.data.api.ComboCreateRequest
import com.bagbulshops.app.data.api.ComboItemDto
import com.bagbulshops.app.data.api.CombosResponse
import com.bagbulshops.app.data.api.ReferralsResponse
import com.bagbulshops.app.data.api.SalesEventCreateRequest
import com.bagbulshops.app.data.api.SalesEventsResponse
import com.bagbulshops.app.data.local.ItemEntity
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.domain.StoreFeatureMath
import com.bagbulshops.app.print.GstInvoicePdf
import com.bagbulshops.app.print.PosterPdf
import com.bagbulshops.app.print.ReceiptPdf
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
import com.bagbulshops.app.ui.components.fmtDate
import com.bagbulshops.app.ui.components.fmtDateTime
import com.bagbulshops.app.ui.theme.DokanlyColors
import kotlinx.coroutines.launch

// ---------------- Counter Poster ----------------

@Composable
fun PosterScreen(
    shopName: String,
    storeUrl: String,
    headline: String,
    dealOn: Boolean,
    defaultSize: String,
    items: List<ItemEntity>,
    onBack: () -> Unit,
    onMessage: (String) -> Unit
) {
    val context = LocalContext.current
    var size by remember(defaultSize) { mutableStateOf(if (defaultSize.lowercase() == "a5") "a5" else "a4") }
    val deal = remember(items) {
        StoreFeatureMath.topDeal(items.filter { it.active == 1 }.map { Triple(it.name, it.sellPrice, it.mrp) })
    }
    val dealLine = if (dealOn) StoreFeatureMath.topDealLine(deal) else ""
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Counter Poster", "Print it, keep it at the counter", onBack)
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
            AppCard {
                Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                    Text(shopName, style = MaterialTheme.typography.titleLarge, color = DokanlyColors.Maroon)
                    Spacer(Modifier.height(6.dp))
                    Text(headline.ifBlank { "Scan & shop online" }, style = MaterialTheme.typography.titleMedium)
                    if (dealLine.isNotBlank()) {
                        Spacer(Modifier.height(6.dp))
                        Text(dealLine, color = DokanlyColors.GoldDark, fontWeight = FontWeight.Bold)
                    }
                    Spacer(Modifier.height(12.dp))
                    if (storeUrl.isNotBlank()) {
                        QrImage(storeUrl, 200)
                        Spacer(Modifier.height(8.dp))
                        Text("Scan with your phone camera", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        Text(storeUrl, color = DokanlyColors.Maroon, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    } else {
                        Text("Your store link is not ready yet. Open the Online Store screen once, then come back.", color = DokanlyColors.Red)
                    }
                }
            }
            Spacer(Modifier.height(12.dp))
            AppCard {
                Column {
                    Text("Poster size", fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        PayChip("A4 (big)", size == "a4") { size = "a4" }
                        PayChip("A5 (small)", size == "a5") { size = "a5" }
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "Headline, deal line and size are set in Settings → Counter poster. The deal line uses your biggest real discount (MRP vs price).",
                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                    )
                }
            }
            Spacer(Modifier.height(14.dp))
            PrimaryButton(
                text = "Print poster",
                enabled = storeUrl.isNotBlank(),
                onClick = {
                    try {
                        val file = PosterPdf.create(context, shopName, headline, dealLine, storeUrl, size)
                        GstInvoicePdf.print(context, file, "Counter poster")
                    } catch (e: Exception) {
                        onMessage("Could not make poster: ${e.message ?: "try again"}")
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))
            SecondaryButton(
                text = "Share poster PDF",
                enabled = storeUrl.isNotBlank(),
                onClick = {
                    try {
                        val file = PosterPdf.create(context, shopName, headline, dealLine, storeUrl, size)
                        ReceiptPdf.share(context, file, "Counter poster — $shopName")
                    } catch (e: Exception) {
                        onMessage("Could not make poster: ${e.message ?: "try again"}")
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(24.dp))
        }
    }
}

// ---------------- Combos ----------------

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CombosScreen(
    state: LoadState<CombosResponse>,
    items: List<ItemEntity>,
    comboOn: Boolean,
    onRetry: () -> Unit,
    onCreate: (ComboCreateRequest, (String?) -> Unit) -> Unit,
    onDelete: (Long, (String?) -> Unit) -> Unit,
    onBack: () -> Unit,
    onMessage: (String) -> Unit
) {
    val data = state.data
    var showCreate by remember { mutableStateOf(false) }
    var confirmStopId by remember { mutableStateOf<Long?>(null) }
    var busy by remember { mutableStateOf(false) }
    val nameById = remember(items) { items.associate { it.id to it.name } }
    val priceById = remember(items) { items.associate { it.id to it.sellPrice } }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Combos", "Bundle offers for your online store", onBack)
        Column(Modifier.padding(horizontal = 14.dp)) {
            if (!comboOn) {
                AppCard {
                    Text("Combos are off in Settings → Store features. Turn Combos on, then combos will show on your store.", color = DokanlyColors.Orange, fontWeight = FontWeight.Bold)
                }
                Spacer(Modifier.height(10.dp))
            }
            PrimaryButton(text = "New combo", onClick = { showCreate = true }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(10.dp))
        }
        when {
            state.loading && data == null -> LoadingBox("Loading combos…")
            data == null -> LoadErrorCard(state.error ?: "Combos could not be loaded. Check your internet and try again.", onRetry)
            else -> {
                val active = data.combos.filter { it.isActive }
                LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (state.offline) item { OfflineNote() }
                    if (active.isEmpty()) {
                        item { AppCard { EmptyState("No combos yet", "Make a combo like \"Saree + Blouse together ₹899\". Customers see it on your store.") } }
                    }
                    items(active, key = { it.id }) { combo ->
                        AppCard {
                            Column {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Filled.LocalOffer, contentDescription = null, tint = DokanlyColors.Maroon)
                                    Spacer(Modifier.width(10.dp))
                                    Column(Modifier.weight(1f)) {
                                        Text(combo.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        val lines = combo.items().map { ci ->
                                            val n = nameById[ci.productId] ?: "Item ${ci.productId}"
                                            if (ci.qty > 1) "$n ×${ci.qty}" else n
                                        }
                                        Text(lines.joinToString(" + "), color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                        val separate = combo.items().sumOf { (priceById[it.productId] ?: 0.0) * it.qty }
                                        if (separate > combo.price) {
                                            Text("Separately ${MoneyFmt.rs(separate)} — customer saves ${MoneyFmt.rs(separate - combo.price)}", color = DokanlyColors.Green, style = MaterialTheme.typography.bodySmall)
                                        }
                                    }
                                    MoneyText(combo.price)
                                }
                                Spacer(Modifier.height(10.dp))
                                SecondaryButton(text = "Stop combo", enabled = !busy, onClick = { confirmStopId = combo.id }, modifier = Modifier.fillMaxWidth())
                            }
                        }
                    }
                    item { Spacer(Modifier.height(20.dp)) }
                }
            }
        }
    }
    if (showCreate) {
        ComboCreateDialog(
            items = items.filter { it.active == 1 },
            busy = busy,
            onDismiss = { showCreate = false },
            onCreate = { req ->
                busy = true
                onCreate(req) { err ->
                    busy = false
                    if (err == null) { showCreate = false; onMessage("Combo created — it is live on your store") }
                    else onMessage(err)
                }
            }
        )
    }
    confirmStopId?.let { id ->
        AlertDialog(
            onDismissRequest = { confirmStopId = null },
            title = { Text("Stop this combo?") },
            text = { Text("Customers will no longer see this combo on your store.") },
            confirmButton = {
                PrimaryButton(text = "Yes, stop combo", onClick = {
                    confirmStopId = null
                    busy = true
                    onDelete(id) { err ->
                        busy = false
                        onMessage(err ?: "Combo stopped")
                    }
                })
            },
            dismissButton = { SecondaryButton(text = "Keep combo", onClick = { confirmStopId = null }) }
        )
    }
}

@Composable
private fun ComboCreateDialog(
    items: List<ItemEntity>,
    busy: Boolean,
    onDismiss: () -> Unit,
    onCreate: (ComboCreateRequest) -> Unit
) {
    var name by remember { mutableStateOf("") }
    var priceText by remember { mutableStateOf("") }
    var picked by remember { mutableStateOf<Map<Long, Int>>(emptyMap()) }
    var error by remember { mutableStateOf<String?>(null) }
    val separateTotal = picked.entries.sumOf { (id, qty) -> (items.firstOrNull { it.id == id }?.sellPrice ?: 0.0) * qty }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("New combo") },
        text = {
            Column(Modifier.heightIn(max = 460.dp).verticalScroll(rememberScrollState())) {
                OutlinedTextField(value = name, onValueChange = { name = it.take(80) }, label = { Text("Combo name") }, placeholder = { Text("Combo offer") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(10.dp))
                Text("Pick at least 2 items", fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(6.dp))
                items.take(60).forEach { item ->
                    val qty = picked[item.id] ?: 0
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
                        Column(Modifier.weight(1f)) {
                            Text(item.name, maxLines = 1, overflow = TextOverflow.Ellipsis, fontWeight = if (qty > 0) FontWeight.Bold else FontWeight.Normal)
                            Text(MoneyFmt.rs(item.sellPrice), color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        }
                        if (qty == 0) {
                            SecondaryButton(text = "Add", onClick = { picked = picked + (item.id to 1); error = null })
                        } else {
                            IconButton(onClick = { picked = if (qty <= 1) picked - item.id else picked + (item.id to qty - 1) }) {
                                Icon(Icons.Filled.Remove, contentDescription = "Less")
                            }
                            Text(qty.toString(), fontWeight = FontWeight.Bold)
                            IconButton(onClick = { picked = picked + (item.id to qty + 1) }) {
                                Icon(Icons.Filled.Add, contentDescription = "More")
                            }
                        }
                    }
                }
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = priceText,
                    onValueChange = { priceText = it.filter { c -> c.isDigit() || c == '.' }.take(10); error = null },
                    label = { Text("Combo price ₹") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                if (separateTotal > 0) {
                    Spacer(Modifier.height(6.dp))
                    Text("Items separately: ${MoneyFmt.rs(separateTotal)}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                }
                if (error != null) {
                    Spacer(Modifier.height(8.dp))
                    Text(error!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                }
            }
        },
        confirmButton = {
            PrimaryButton(
                text = if (busy) "Creating…" else "Create combo",
                enabled = !busy,
                onClick = {
                    val price = priceText.toDoubleOrNull()
                    error = when {
                        picked.size < 2 -> "Pick at least 2 items for a combo"
                        price == null || price <= 0 -> "Write the combo price"
                        else -> null
                    }
                    if (error == null) {
                        onCreate(
                            ComboCreateRequest(
                                name = name.trim().ifBlank { "Combo offer" },
                                items = picked.entries.map { ComboItemDto(it.key, it.value) },
                                price = price!!
                            )
                        )
                    }
                }
            )
        },
        dismissButton = { SecondaryButton(text = "Cancel", onClick = onDismiss) }
    )
}

// ---------------- Sales ----------------

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SalesScreen(
    state: LoadState<SalesEventsResponse>,
    cats: List<CatDto>,
    items: List<ItemEntity>,
    onRetry: () -> Unit,
    onCreate: (SalesEventCreateRequest, (String?) -> Unit) -> Unit,
    onDelete: (Long, (String?) -> Unit) -> Unit,
    onBack: () -> Unit,
    onMessage: (String) -> Unit
) {
    val data = state.data
    var showCreate by remember { mutableStateOf(false) }
    var confirmStopId by remember { mutableStateOf<Long?>(null) }
    var busy by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Sales", "Sale events for your online store", onBack)
        Column(Modifier.padding(horizontal = 14.dp)) {
            Text("Sales apply on the online store only — counter bills keep normal prices.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
            Spacer(Modifier.height(10.dp))
            PrimaryButton(text = "New sale", onClick = { showCreate = true }, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(10.dp))
        }
        when {
            state.loading && data == null -> LoadingBox("Loading sales…")
            data == null -> LoadErrorCard(state.error ?: "Sales could not be loaded. Check your internet and try again.", onRetry)
            else -> {
                LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (state.offline) item { OfflineNote() }
                    if (data.events.isEmpty()) {
                        item { AppCard { EmptyState("No sales yet", "Make a sale like \"Eid Sale — 20% off\". It shows on your store for the dates you pick.") } }
                    }
                    items(data.events, key = { it.id }) { ev ->
                        AppCard {
                            Column {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(ev.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Text("${ev.discountText()} · ${ev.scopeText()}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                        val dates = listOfNotNull(
                                            ev.startsAt?.let { "from ${fmtDate(it)}" },
                                            ev.endsAt?.let { "to ${fmtDate(it)}" }
                                        ).joinToString(" ")
                                        if (dates.isNotBlank()) Text(dates, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                    }
                                    if (ev.isActive) Pill("Live", DokanlyColors.GreenSoft, DokanlyColors.Green)
                                    else Pill("Stopped", DokanlyColors.RedSoft, DokanlyColors.Red)
                                }
                                if (ev.isActive) {
                                    Spacer(Modifier.height(10.dp))
                                    SecondaryButton(text = "Stop sale", enabled = !busy, onClick = { confirmStopId = ev.id }, modifier = Modifier.fillMaxWidth())
                                }
                            }
                        }
                    }
                    item { Spacer(Modifier.height(20.dp)) }
                }
            }
        }
    }
    if (showCreate) {
        SaleCreateDialog(
            cats = cats,
            items = items.filter { it.active == 1 },
            busy = busy,
            onDismiss = { showCreate = false },
            onCreate = { req ->
                busy = true
                onCreate(req) { err ->
                    busy = false
                    if (err == null) { showCreate = false; onMessage("Sale created — it is live on your store") }
                    else onMessage(err)
                }
            }
        )
    }
    confirmStopId?.let { id ->
        AlertDialog(
            onDismissRequest = { confirmStopId = null },
            title = { Text("Stop this sale?") },
            text = { Text("Prices on your store go back to normal right away.") },
            confirmButton = {
                PrimaryButton(text = "Yes, stop sale", onClick = {
                    confirmStopId = null
                    busy = true
                    onDelete(id) { err ->
                        busy = false
                        onMessage(err ?: "Sale stopped")
                    }
                })
            },
            dismissButton = { SecondaryButton(text = "Keep sale", onClick = { confirmStopId = null }) }
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SaleCreateDialog(
    cats: List<CatDto>,
    items: List<ItemEntity>,
    busy: Boolean,
    onDismiss: () -> Unit,
    onCreate: (SalesEventCreateRequest) -> Unit
) {
    var name by remember { mutableStateOf("") }
    var kind by remember { mutableStateOf("percent") }
    var valueText by remember { mutableStateOf("") }
    var scope by remember { mutableStateOf("all") }
    var scopeRef by remember { mutableStateOf("") }
    var startsText by remember { mutableStateOf("") }
    var endsText by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    val dayOk = { s: String -> s.isBlank() || Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(s) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("New sale") },
        text = {
            Column(Modifier.heightIn(max = 460.dp).verticalScroll(rememberScrollState())) {
                OutlinedTextField(value = name, onValueChange = { name = it.take(80) }, label = { Text("Sale name") }, placeholder = { Text("Sale") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(10.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    PayChip("% off", kind == "percent") { kind = "percent" }
                    PayChip("₹ off", kind == "flat") { kind = "flat" }
                }
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = valueText,
                    onValueChange = { valueText = it.filter { c -> c.isDigit() || c == '.' }.take(8); error = null },
                    label = { Text(if (kind == "flat") "Discount ₹" else "Discount %") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(12.dp))
                Text("Sale on", fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(6.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    PayChip("All items", scope == "all") { scope = "all"; scopeRef = "" }
                    PayChip("One category", scope == "category") { scope = "category" }
                    PayChip("One item", scope == "product") { scope = "product" }
                }
                if (scope == "category") {
                    Spacer(Modifier.height(8.dp))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        cats.forEach { c -> PayChip(c.name, scopeRef == c.slug) { scopeRef = c.slug; error = null } }
                    }
                }
                if (scope == "product") {
                    Spacer(Modifier.height(8.dp))
                    items.take(40).forEach { item ->
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp)
                        ) {
                            Text(item.name, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                            PayChip(if (scopeRef == item.id.toString()) "Picked ✓" else "Pick", scopeRef == item.id.toString()) {
                                scopeRef = item.id.toString(); error = null
                            }
                        }
                    }
                }
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(value = startsText, onValueChange = { startsText = it.trim().take(10); error = null }, label = { Text("Start date yyyy-mm-dd (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(value = endsText, onValueChange = { endsText = it.trim().take(10); error = null }, label = { Text("End date yyyy-mm-dd (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                if (error != null) {
                    Spacer(Modifier.height(8.dp))
                    Text(error!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                }
            }
        },
        confirmButton = {
            PrimaryButton(
                text = if (busy) "Creating…" else "Create sale",
                enabled = !busy,
                onClick = {
                    val value = valueText.toDoubleOrNull()
                    error = when {
                        value == null || value <= 0 -> "Write the discount"
                        kind == "percent" && value > 90 -> "Percent off cannot be more than 90"
                        scope != "all" && scopeRef.isBlank() -> "Pick the category or item for this sale"
                        !dayOk(startsText) || !dayOk(endsText) -> "Dates must look like 2026-12-25"
                        else -> null
                    }
                    if (error == null) {
                        onCreate(
                            SalesEventCreateRequest(
                                name = name.trim().ifBlank { "Sale" },
                                kind = kind,
                                value = value!!,
                                scope = scope,
                                scopeRef = scopeRef.ifBlank { null },
                                starts = startsText.ifBlank { null },
                                ends = endsText.ifBlank { null }
                            )
                        )
                    }
                }
            )
        },
        dismissButton = { SecondaryButton(text = "Cancel", onClick = onDismiss) }
    )
}

// ---------------- Abandoned carts ----------------

@Composable
fun AbandonedCartsScreen(
    state: LoadState<AbandonedCartsResponse>,
    shopName: String,
    storeUrl: String,
    onRetry: () -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val data = state.data
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Abandoned Carts", "Customers who left items in the cart", onBack)
        when {
            state.loading && data == null -> LoadingBox("Loading carts…")
            data == null -> LoadErrorCard(state.error ?: "Carts could not be loaded. Check your internet and try again.", onRetry)
            else -> {
                LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (state.offline) item { OfflineNote() }
                    item {
                        Text(
                            "Tap WhatsApp to message the customer yourself — nothing is sent automatically.",
                            color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                        )
                    }
                    if (data.carts.isEmpty()) {
                        item { AppCard { EmptyState("No abandoned carts", "When a customer adds items but does not order, their cart appears here.") } }
                    }
                    items(data.carts, key = { it.id }) { cart ->
                        AppCard {
                            Column {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(cart.phone.ifBlank { "No phone number" }, fontWeight = FontWeight.Bold)
                                        Text(fmtDateTime(cart.updatedAt), color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        MoneyText(cart.total)
                                        if (cart.reminded) Pill("Reminded", DokanlyColors.GoldSoft, Color(0xFF92400E))
                                    }
                                }
                                Spacer(Modifier.height(6.dp))
                                cart.items.forEach { line ->
                                    Text("• $line", style = MaterialTheme.typography.bodyMedium)
                                }
                                if (cart.phone.isNotBlank()) {
                                    Spacer(Modifier.height(10.dp))
                                    PrimaryButton(
                                        text = "WhatsApp customer",
                                        onClick = {
                                            val text = buildString {
                                                append("Namaste! You left some items in your cart at $shopName:\n")
                                                cart.items.forEach { append("• $it\n") }
                                                append("Total: ${MoneyFmt.rs(cart.total)}\n")
                                                if (storeUrl.isNotBlank()) append("Finish your order here: $storeUrl")
                                            }
                                            ReceiptPdf.whatsappText(context, cart.phone, text)
                                        },
                                        modifier = Modifier.fillMaxWidth()
                                    )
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

// ---------------- Referrals ----------------

@Composable
fun ReferralsScreen(
    state: LoadState<ReferralsResponse>,
    shopName: String,
    storeUrl: String,
    referCoinsText: String,
    onRetry: () -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val data = state.data
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Referrals", "Refer-a-friend rewards", onBack)
        when {
            state.loading && data == null -> LoadingBox("Loading referrals…")
            data == null -> LoadErrorCard(state.error ?: "Referrals could not be loaded. Check your internet and try again.", onRetry)
            else -> {
                val rewarded = data.referrals.filter { it.status == "rewarded" }
                val coinsGiven = rewarded.sumOf { it.rewardCoins }
                LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (state.offline) item { OfflineNote() }
                    item {
                        AppCard {
                            Column {
                                InfoRow("Total referrals", data.referrals.size.toString())
                                InfoRow("Rewarded", rewarded.size.toString())
                                InfoRow("Waiting for first order", (data.referrals.size - rewarded.size).toString())
                                InfoRow("Bcoin given", coinsGiven.toString())
                                if (referCoinsText.isNotBlank()) {
                                    Text("Reward per referral: $referCoinsText Bcoin (Settings → Store features)", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                    item { SectionTitle("Referral history") }
                    if (data.referrals.isEmpty()) {
                        item { AppCard { EmptyState("No referrals yet", "When a customer shares their link and a friend orders, it appears here.") } }
                    }
                    items(data.referrals, key = { it.id }) { ref ->
                        AppCard {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text("${ref.referrerPhone ?: "—"} → ${ref.refereePhone ?: "—"}", fontWeight = FontWeight.Bold)
                                    Text(fmtDate(ref.createdAt), color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                }
                                Column(horizontalAlignment = Alignment.End) {
                                    if (ref.status == "rewarded") {
                                        Pill("Rewarded", DokanlyColors.GreenSoft, DokanlyColors.Green)
                                        Text("${ref.rewardCoins} Bcoin", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                    } else {
                                        Pill("Waiting", DokanlyColors.GoldSoft, Color(0xFF92400E))
                                    }
                                }
                            }
                        }
                    }
                    item { SectionTitle("Customer referral codes") }
                    if (data.codes.isEmpty()) {
                        item { AppCard { EmptyState("No customer codes yet", "Customer codes appear after customers order from your store.") } }
                    }
                    items(data.codes, key = { it.id }) { code ->
                        AppCard {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(code.name?.ifBlank { null } ?: code.phone ?: "Customer", fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(
                                        listOfNotNull(code.phone?.ifBlank { null }, code.referralCode?.let { "Code: $it" }).joinToString(" · "),
                                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                                    )
                                }
                                if (!code.referralCode.isNullOrBlank() && storeUrl.isNotBlank()) {
                                    SecondaryButton(
                                        text = "Share",
                                        onClick = {
                                            val link = storeUrl + (if (storeUrl.contains("?")) "&" else "?") + "ref=" + code.referralCode
                                            ReceiptPdf.shareText(
                                                context,
                                                "Shop at $shopName with my referral link and earn rewards: $link",
                                                "Referral link"
                                            )
                                        }
                                    )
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
