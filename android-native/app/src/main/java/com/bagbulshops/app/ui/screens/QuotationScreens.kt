package com.bagbulshops.app.ui.screens

import android.content.Intent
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bagbulshops.app.data.api.QuotationCreateRequest
import com.bagbulshops.app.data.api.QuotationDetailResponse
import com.bagbulshops.app.data.api.QuotationDto
import com.bagbulshops.app.data.api.QuotationLineRequest
import com.bagbulshops.app.data.api.QuotationsResponse
import com.bagbulshops.app.data.local.ItemEntity
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.domain.quotationTotals
import com.bagbulshops.app.ui.LoadState
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.DividerLine
import com.bagbulshops.app.ui.components.EmptyState
import com.bagbulshops.app.ui.components.InfoRow
import com.bagbulshops.app.ui.components.LoadingBox
import com.bagbulshops.app.ui.components.MoneyText
import com.bagbulshops.app.ui.components.Pill
import com.bagbulshops.app.ui.components.PrimaryButton
import com.bagbulshops.app.ui.components.ProductPhoto
import com.bagbulshops.app.ui.components.SecondaryButton
import com.bagbulshops.app.ui.components.SectionTitle
import com.bagbulshops.app.ui.components.fmtDate
import com.bagbulshops.app.ui.components.fmtDateTime
import com.bagbulshops.app.ui.theme.DokanlyColors

private fun quotationStatusPill(status: String): Triple<String, Color, Color> = when (status.lowercase()) {
    "converted" -> Triple("Converted", DokanlyColors.GreenSoft, DokanlyColors.Green)
    "expired" -> Triple("Expired", DokanlyColors.RedSoft, DokanlyColors.Red)
    else -> Triple("Open", DokanlyColors.GoldSoft, DokanlyColors.GoldDark)
}

@Composable
fun QuotationsScreen(
    state: LoadState<QuotationsResponse>,
    onNew: () -> Unit,
    onOpen: (Long) -> Unit,
    onRetry: () -> Unit,
    onBack: () -> Unit
) {
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Quotations", "Price estimates — convert to a bill when ready", onBack)
        Column(Modifier.padding(horizontal = 14.dp)) {
            PrimaryButton(text = "+ New quotation", onClick = onNew, modifier = Modifier.fillMaxWidth())
        }
        LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            when {
                state.loading && state.data == null -> item { LoadingBox("Loading quotations…") }
                state.error != null && state.data == null -> item {
                    AppCard {
                        Column {
                            Text(state.error, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                            Spacer(Modifier.height(8.dp))
                            SecondaryButton(text = "Try again", onClick = onRetry, modifier = Modifier.fillMaxWidth())
                        }
                    }
                }
                state.data?.quotations.isNullOrEmpty() -> item {
                    AppCard { EmptyState("No quotations yet", "Make a quotation for a customer, then convert it to a bill when they say yes.") }
                }
                else -> items(state.data!!.quotations, key = { it.id }) { q ->
                    val (label, bg, fg) = quotationStatusPill(q.status)
                    AppCard(onClick = { onOpen(q.id) }) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text("Q-${q.no}", fontWeight = FontWeight.Bold, fontSize = 16.sp)
                                    Spacer(Modifier.width(8.dp))
                                    Pill(label, bg, fg)
                                }
                                Text(
                                    listOfNotNull(
                                        q.customerName?.ifBlank { null },
                                        "${q.itemsN} items",
                                        fmtDateTime(q.createdAt)
                                    ).joinToString(" · "),
                                    color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall,
                                    maxLines = 1, overflow = TextOverflow.Ellipsis
                                )
                            }
                            MoneyText(q.total)
                        }
                    }
                }
            }
            item { Spacer(Modifier.height(24.dp)) }
        }
    }
}

private data class QuoteLine(
    val productId: Long,
    val name: String,
    val photoId: Long?,
    val qty: Int,
    val priceText: String
) {
    val price: Double get() = MoneyFmt.parse(priceText) ?: 0.0
    val amount: Double get() = MoneyFmt.r2(qty * price)
}

@Composable
fun QuotationNewScreen(
    items: List<ItemEntity>,
    onCreate: (QuotationCreateRequest, (Long, String?) -> Unit) -> Unit,
    onCreated: (Long) -> Unit,
    onBack: () -> Unit,
    onMessage: (String) -> Unit
) {
    var query by remember { mutableStateOf("") }
    var lines by remember { mutableStateOf<List<QuoteLine>>(emptyList()) }
    var customerName by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var discountText by remember { mutableStateOf("") }
    var validDays by remember { mutableStateOf("7") }
    var note by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }
    val totals = quotationTotals(lines.map { it.qty.toDouble() to it.price }, MoneyFmt.parse(discountText) ?: 0.0)
    val shown = remember(items, query) {
        val q = query.trim().lowercase()
        items.filter { it.active == 1 && (q.isBlank() || it.name.lowercase().contains(q)) }.take(30)
    }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("New Quotation", "Add items, set prices, share the estimate", onBack)
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
            OutlinedTextField(value = query, onValueChange = { query = it }, placeholder = { Text("Search item to add") }, leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(8.dp))
            if (shown.isEmpty()) {
                AppCard { EmptyState("No items", "Add items first from Items, then make quotations.") }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    shown.forEach { item ->
                        AppCard(onClick = {
                            val existing = lines.firstOrNull { it.productId == item.id }
                            lines = if (existing != null) {
                                lines.map { if (it.productId == item.id) it.copy(qty = it.qty + 1) else it }
                            } else {
                                lines + QuoteLine(item.id, item.name, item.photoId, 1, if (item.sellPrice % 1.0 == 0.0) item.sellPrice.toLong().toString() else item.sellPrice.toString())
                            }
                        }) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                ProductPhoto(photoId = item.photoId, name = item.name, size = 40.dp)
                                Spacer(Modifier.width(8.dp))
                                Text(item.name, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                                MoneyText(item.sellPrice)
                                Spacer(Modifier.width(6.dp))
                                Icon(Icons.Filled.Add, contentDescription = "Add", tint = DokanlyColors.Maroon)
                            }
                        }
                    }
                }
            }
            SectionTitle("Quotation items")
            if (lines.isEmpty()) {
                AppCard { EmptyState("No items added", "Tap an item above to add it to the quotation.") }
            } else {
                AppCard {
                    Column {
                        lines.forEach { line ->
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                ProductPhoto(photoId = line.photoId, name = line.name, size = 36.dp)
                                Spacer(Modifier.width(8.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(line.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    OutlinedTextField(
                                        value = line.priceText,
                                        onValueChange = { t -> lines = lines.map { if (it.productId == line.productId) it.copy(priceText = t) else it } },
                                        prefix = { Text("₹") },
                                        singleLine = true,
                                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                        modifier = Modifier.width(110.dp).height(52.dp)
                                    )
                                }
                                IconButton(onClick = {
                                    lines = lines.mapNotNull {
                                        if (it.productId != line.productId) it
                                        else if (it.qty <= 1) null
                                        else it.copy(qty = it.qty - 1)
                                    }
                                }) { Icon(Icons.Filled.Remove, contentDescription = "Less") }
                                Text(line.qty.toString(), fontWeight = FontWeight.Bold)
                                IconButton(onClick = { lines = lines.map { if (it.productId == line.productId) it.copy(qty = it.qty + 1) else it } }) {
                                    Icon(Icons.Filled.Add, contentDescription = "More")
                                }
                                Column(horizontalAlignment = Alignment.End) {
                                    MoneyText(line.amount)
                                    IconButton(onClick = { lines = lines.filterNot { it.productId == line.productId } }, modifier = Modifier.size(28.dp)) {
                                        Icon(Icons.Filled.Close, contentDescription = "Remove", tint = DokanlyColors.Red, modifier = Modifier.size(18.dp))
                                    }
                                }
                            }
                            Spacer(Modifier.height(6.dp))
                        }
                        DividerLine()
                        Spacer(Modifier.height(6.dp))
                        InfoRow("Subtotal", MoneyFmt.rs(totals.subtotal))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("Discount ₹", color = DokanlyColors.Muted, modifier = Modifier.weight(1f))
                            OutlinedTextField(value = discountText, onValueChange = { discountText = it }, placeholder = { Text("0") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.width(130.dp))
                        }
                        InfoRow("Total", MoneyFmt.rs(totals.total), DokanlyColors.Maroon)
                    }
                }
            }
            SectionTitle("Customer")
            AppCard {
                Column {
                    OutlinedTextField(value = customerName, onValueChange = { customerName = it }, label = { Text("Customer name (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(value = phone, onValueChange = { phone = it.filter { c -> c.isDigit() }.take(15) }, label = { Text("Customer mobile (optional)") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone), modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedTextField(value = validDays, onValueChange = { validDays = it.filter { c -> c.isDigit() }.take(3) }, label = { Text("Valid for (days)") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                        OutlinedTextField(value = note, onValueChange = { note = it }, label = { Text("Note (optional)") }, singleLine = true, modifier = Modifier.weight(1f))
                    }
                }
            }
            if (error != null) {
                Spacer(Modifier.height(10.dp))
                Text(error!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(14.dp))
            PrimaryButton(
                text = if (saving) "Saving…" else "Save Quotation · ${MoneyFmt.rs(totals.total)}",
                enabled = !saving && lines.isNotEmpty(),
                onClick = {
                    error = when {
                        lines.isEmpty() -> "Add at least one item"
                        lines.any { it.price <= 0 } -> "Every item needs a price above ₹0"
                        else -> null
                    }
                    if (error == null) {
                        saving = true
                        val days = validDays.toIntOrNull()?.coerceIn(1, 365) ?: 7
                        onCreate(
                            QuotationCreateRequest(
                                items = lines.map { QuotationLineRequest(it.productId, null, it.name, it.qty.toDouble(), it.price) },
                                discount = totals.discount,
                                customerName = customerName.trim().ifBlank { null },
                                phone = phone.trim().ifBlank { null },
                                note = note.trim().ifBlank { null },
                                validTill = System.currentTimeMillis() + days * 86400_000L
                            )
                        ) { id, err ->
                            saving = false
                            if (err == null && id > 0) {
                                onMessage("Quotation saved ✓")
                                onCreated(id)
                            } else error = err ?: "Quotation could not be saved"
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(24.dp))
        }
    }
}

@Composable
fun QuotationDetailScreen(
    state: LoadState<QuotationDetailResponse>,
    shopName: String,
    onConvert: (String, (Long, String?) -> Unit) -> Unit,
    onOpenBill: (Long) -> Unit,
    onRetry: () -> Unit,
    onBack: () -> Unit,
    onMessage: (String) -> Unit
) {
    val context = LocalContext.current
    var payMode by remember { mutableStateOf("cash") }
    var converting by remember { mutableStateOf(false) }
    var convertError by remember { mutableStateOf<String?>(null) }
    val q: QuotationDto? = state.data?.quotation
    val qItems = state.data?.items ?: emptyList()

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar(if (q != null) "Quotation Q-${q.no}" else "Quotation", "Estimate details", onBack)
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
            when {
                state.loading && state.data == null -> LoadingBox("Loading quotation…")
                state.error != null && state.data == null -> AppCard {
                    Column {
                        Text(state.error, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(8.dp))
                        SecondaryButton(text = "Try again", onClick = onRetry, modifier = Modifier.fillMaxWidth())
                    }
                }
                q == null -> AppCard { EmptyState("Quotation not found", "Go back and open it again.") }
                else -> {
                    val (label, bg, fg) = quotationStatusPill(q.status)
                    AppCard {
                        Column {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(q.customerName?.ifBlank { "Walk-in customer" } ?: "Walk-in customer", fontWeight = FontWeight.Bold, fontSize = 17.sp)
                                    Text(
                                        listOfNotNull(q.phone?.ifBlank { null }, fmtDateTime(q.createdAt)).joinToString(" · "),
                                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                                    )
                                }
                                Pill(label, bg, fg)
                            }
                            q.validTill?.let {
                                Spacer(Modifier.height(6.dp))
                                Text("Valid till ${fmtDate(it)}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            }
                            if (!q.note.isNullOrBlank()) {
                                Text(q.note, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    AppCard {
                        Column {
                            qItems.forEach { line ->
                                Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(line.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                        Text("${line.qty.toLong()} × ${MoneyFmt.rs(line.price)}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                    }
                                    MoneyText(MoneyFmt.r2(line.qty * line.price))
                                }
                            }
                            Spacer(Modifier.height(6.dp))
                            DividerLine()
                            Spacer(Modifier.height(6.dp))
                            InfoRow("Subtotal", MoneyFmt.rs(q.subtotal))
                            if (q.discount > 0) InfoRow("Discount", "- ${MoneyFmt.rs(q.discount)}", DokanlyColors.Green)
                            InfoRow("Total", MoneyFmt.rs(q.total), DokanlyColors.Maroon)
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    SecondaryButton(
                        text = "Share quotation",
                        onClick = {
                            val text = buildString {
                                appendLine("Quotation Q-${q.no} — $shopName")
                                qItems.forEach { appendLine("${it.name} ×${it.qty.toLong()} = ${MoneyFmt.rs(MoneyFmt.r2(it.qty * it.price))}") }
                                if (q.discount > 0) appendLine("Discount: -${MoneyFmt.rs(q.discount)}")
                                appendLine("Total: ${MoneyFmt.rs(q.total)}")
                                q.validTill?.let { appendLine("Valid till ${fmtDate(it)}") }
                            }
                            try {
                                val intent = Intent(Intent.ACTION_SEND).apply {
                                    type = "text/plain"
                                    putExtra(Intent.EXTRA_TEXT, text)
                                }
                                context.startActivity(Intent.createChooser(intent, "Share quotation"))
                            } catch (_: Exception) {
                                onMessage("Share is not available on this phone")
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(10.dp))
                    if (q.convertedBillId != null && q.convertedBillId > 0) {
                        AppCard {
                            Column {
                                Text("Converted to a bill ✓", fontWeight = FontWeight.Bold, color = DokanlyColors.Green)
                                Spacer(Modifier.height(8.dp))
                                PrimaryButton(text = "Open bill", onClick = { onOpenBill(q.convertedBillId) }, modifier = Modifier.fillMaxWidth())
                            }
                        }
                    } else {
                        AppCard {
                            Column {
                                Text("Convert to bill", style = MaterialTheme.typography.titleMedium)
                                Spacer(Modifier.height(6.dp))
                                Text("Stock will reduce and a bill will be made with these items and prices.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                Spacer(Modifier.height(10.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    FilterChip("Cash", payMode == "cash") { payMode = "cash" }
                                    FilterChip("UPI", payMode == "upi") { payMode = "upi" }
                                    FilterChip("Due (Baki)", payMode == "due") { payMode = "due" }
                                }
                                if (convertError != null) {
                                    Spacer(Modifier.height(8.dp))
                                    Text(convertError!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                                }
                                Spacer(Modifier.height(10.dp))
                                PrimaryButton(
                                    text = if (converting) "Converting…" else "Convert to Bill · ${MoneyFmt.rs(q.total)}",
                                    enabled = !converting,
                                    onClick = {
                                        converting = true
                                        convertError = null
                                        onConvert(payMode) { billId, err ->
                                            converting = false
                                            if (err == null && billId > 0) {
                                                onMessage("Bill created ✓")
                                                onOpenBill(billId)
                                            } else convertError = err ?: "Could not convert. Try again."
                                        }
                                    },
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                        }
                    }
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}
