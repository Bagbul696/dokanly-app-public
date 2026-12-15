package com.bagbulshops.app.ui.screens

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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Search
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.bagbulshops.app.data.api.VariantDto
import com.bagbulshops.app.data.local.ItemEntity
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.domain.StockRules
import com.bagbulshops.app.ui.BillingState
import com.bagbulshops.app.ui.CartLine
import com.bagbulshops.app.ui.PayMode
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.BarcodeScanner
import com.bagbulshops.app.ui.components.DividerLine
import com.bagbulshops.app.ui.components.EmptyState
import com.bagbulshops.app.ui.components.InfoRow
import com.bagbulshops.app.ui.components.MoneyText
import com.bagbulshops.app.ui.components.Pill
import com.bagbulshops.app.ui.components.PrimaryButton
import com.bagbulshops.app.ui.components.SecondaryButton
import com.bagbulshops.app.ui.components.SheetHeader
import com.bagbulshops.app.ui.theme.DokanlyColors
import kotlinx.coroutines.delay

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NewBillScreen(
    items: List<ItemEntity>,
    state: BillingState,
    variantsOf: (ItemEntity) -> List<VariantDto>,
    onAddItem: (ItemEntity, VariantDto?) -> Unit,
    onScanCode: (String, (ItemEntity?, VariantDto?) -> Unit) -> Unit,
    onSetQty: (String, Int) -> Unit,
    onSetPrice: (String, Double) -> Unit,
    onRemoveLine: (String) -> Unit,
    onDiscount: (String) -> Unit,
    onPayMode: (PayMode) -> Unit,
    onPaid: (String) -> Unit,
    onSplitCash: (String) -> Unit,
    onSplitUpi: (String) -> Unit,
    onCustomer: (String) -> Unit,
    onPhone: (String) -> Unit,
    onNote: (String) -> Unit,
    onSave: () -> Unit,
    onBack: () -> Unit,
    onEmiMonths: (Int) -> Unit = {},
    scannerPreviewOnly: Boolean = false,
    initialCalcMode: Boolean = false,
    onCalcKey: (String) -> Unit = {},
    onRemoveCalcLine: (Int) -> Unit = {},
    photoBitmaps: Map<Long, android.graphics.Bitmap> = emptyMap()
) {
    var calcMode by remember(initialCalcMode) { mutableStateOf(initialCalcMode) }
    var query by remember { mutableStateOf("") }
    var showScanner by remember { mutableStateOf(false) }
    var variantItem by remember { mutableStateOf<ItemEntity?>(null) }
    var scanMessage by remember { mutableStateOf<String?>(null) }
    var lastScanAt by remember { mutableStateOf(0L) }
    var showPayment by remember { mutableStateOf(false) }

    val filtered = remember(items, query) {
        val q = query.trim().lowercase()
        val base = items.filter { it.active == 1 }
        val matched = if (q.isBlank()) base else base.filter {
            it.name.lowercase().contains(q) || (it.barcode ?: "").lowercase() == q || it.category.lowercase().contains(q)
        }
        StockRules.sortItems(matched, { it.effectiveStock }, { it.preorderOn }, { it.name })
    }

    LaunchedEffect(scanMessage) {
        if (scanMessage != null) {
            delay(2500)
            scanMessage = null
        }
    }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) { Icon(Icons.Filled.ArrowBack, contentDescription = "Back") }
            Column(Modifier.weight(1f)) {
                Text("New Bill", style = MaterialTheme.typography.titleLarge, color = DokanlyColors.Maroon)
                Text(
                    if (calcMode) "Type amounts like 3×50, press + to add each line" else "Tap items to add · scan barcode for fast billing",
                    color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                )
            }
            IconButton(onClick = { showScanner = true }) {
                Icon(Icons.Filled.QrCodeScanner, contentDescription = "Scan barcode", tint = DokanlyColors.Maroon, modifier = Modifier.size(28.dp))
            }
        }
        // Item · Calc · Scan (v3.4.0 — Calc Bill lives inside New Bill)
        Row(
            Modifier.padding(horizontal = 14.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp))
                .background(DokanlyColors.MaroonSoft).padding(4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            ModeSegment("Item", !calcMode, Modifier.weight(1f)) { calcMode = false }
            ModeSegment("Calc", calcMode, Modifier.weight(1f)) { calcMode = true }
            ModeSegment("Scan", false, Modifier.weight(1f)) { calcMode = false; showScanner = true }
        }
        Spacer(Modifier.height(10.dp))
        if (calcMode) {
            CalcBillContent(state, onCalcKey, onRemoveCalcLine, Modifier.weight(1f))
            Column(Modifier.fillMaxWidth().background(DokanlyColors.Card).padding(horizontal = 14.dp, vertical = 10.dp)) {
                if (state.cart.isNotEmpty()) {
                    Text(
                        "Items added: ${state.cart.sumOf { it.qty }} pcs · ${MoneyFmt.rs(state.itemsSubtotal)} — switch to Item to change them.",
                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                    )
                    Spacer(Modifier.height(6.dp))
                }
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Total", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        MoneyText(state.effectiveTotal, size = 20)
                    }
                    PrimaryButton(text = "Payment ›", onClick = { showPayment = true }, enabled = state.hasLines)
                }
            }
        } else {
        Column(Modifier.padding(horizontal = 14.dp)) {
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                placeholder = { Text("Search item name or barcode") },
                leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            if (scanMessage != null) {
                Spacer(Modifier.height(6.dp))
                Text(scanMessage!!, color = DokanlyColors.Green, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall)
            }
        }
        LazyColumn(Modifier.weight(1f).padding(horizontal = 14.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (filtered.isEmpty()) {
                item {
                    AppCard {
                        EmptyState(
                            if (items.isEmpty()) "No items yet" else "No item found",
                            if (items.isEmpty()) "Add your first item from Items, then make bills here." else "Try a different name, or scan the barcode."
                        )
                    }
                }
            }
            items(filtered.take(80), key = { it.id }) { item ->
                val out = StockRules.isOutOfStock(item.effectiveStock, item.preorderOn)
                AppCard(onClick = {
                    if (out) {
                        scanMessage = "${item.name} is out of stock"
                    } else {
                        val vars = variantsOf(item)
                        if (vars.isEmpty()) onAddItem(item, null) else variantItem = item
                    }
                }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        com.bagbulshops.app.ui.components.ProductPhoto(
                            photoId = item.photoId,
                            name = item.name,
                            size = 48.dp,
                            testBitmap = photoBitmaps[item.photoId ?: -1L]
                        )
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Text(item.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    when {
                                        out -> "Out of stock"
                                        item.preorderOn && item.effectiveStock <= 0 -> "Pre-order"
                                        else -> "Stock ${item.effectiveStock}"
                                    },
                                    color = if (out) DokanlyColors.Red else DokanlyColors.Muted,
                                    style = MaterialTheme.typography.bodySmall
                                )
                                if (item.vcount > 0) {
                                    Spacer(Modifier.width(6.dp))
                                    Pill("${item.vcount} variants", DokanlyColors.MaroonSoft, DokanlyColors.Maroon)
                                }
                            }
                        }
                        MoneyText(if (item.vcount > 0) variantsOf(item).minOfOrNull { it.price } ?: item.sellPrice else item.sellPrice)
                        Spacer(Modifier.width(8.dp))
                        Box(Modifier.size(34.dp).clip(RoundedCornerShape(9.dp)).background(if (out) DokanlyColors.Border else DokanlyColors.Maroon), contentAlignment = Alignment.Center) {
                            Icon(Icons.Filled.Add, contentDescription = "Add", tint = androidx.compose.ui.graphics.Color.White)
                        }
                    }
                }
            }
            item { Spacer(Modifier.height(8.dp)) }
        }
        // Cart bar
        Column(Modifier.fillMaxWidth().background(DokanlyColors.Card).padding(horizontal = 14.dp, vertical = 10.dp)) {
            if (state.cart.isEmpty() && state.calcLines.isEmpty()) {
                Text("No items added yet. Tap an item above.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
            } else {
                if (state.calcLines.isNotEmpty()) {
                    Text(
                        "Calc amounts: ${MoneyFmt.rs(state.calcSubtotal)} — switch to Calc to change them.",
                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                    )
                    Spacer(Modifier.height(6.dp))
                }
                if (state.cart.isNotEmpty()) {
                    LazyColumn(Modifier.height(150.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        items(state.cart, key = { it.key }) { line ->
                            CartRow(line, onSetQty, onSetPrice, onRemoveLine, photoBitmaps[line.photoId ?: -1L])
                        }
                    }
                }
            }
            Spacer(Modifier.height(8.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Total", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                    MoneyText(state.effectiveTotal, size = 20)
                }
                PrimaryButton(text = "Payment ›", onClick = { showPayment = true }, enabled = state.hasLines)
            }
        }
        } // item mode
    }

    if (showScanner) {
        ModalBottomSheet(onDismissRequest = { showScanner = false }) {
            Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                SheetHeader("Scan barcode") { showScanner = false }
                Text("Point the camera at the item barcode. The item adds automatically.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                Spacer(Modifier.height(10.dp))
                BarcodeScanner(
                    onCode = { code ->
                        val now = System.currentTimeMillis()
                        if (now - lastScanAt > 1500) {
                            lastScanAt = now
                            onScanCode(code) { item, variant ->
                                if (item != null) {
                                    onAddItem(item, variant)
                                    scanMessage = "Added ${item.name}${variant?.let { " (${it.name})" } ?: ""}"
                                    showScanner = false
                                } else {
                                    scanMessage = "No item with barcode $code"
                                }
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth().height(300.dp).clip(RoundedCornerShape(14.dp)),
                    previewOnly = scannerPreviewOnly
                )
                Spacer(Modifier.height(18.dp))
            }
        }
    }

    variantItem?.let { item ->
        ModalBottomSheet(onDismissRequest = { variantItem = null }) {
            Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                SheetHeader(item.name) { variantItem = null }
                Text("Choose a variant", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                Spacer(Modifier.height(10.dp))
                variantsOf(item).forEach { v ->
                    val out = v.stock <= 0
                    AppCard(onClick = {
                        if (!out) {
                            onAddItem(item, v)
                            variantItem = null
                        }
                    }) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            com.bagbulshops.app.ui.components.ProductPhoto(
                                photoId = item.photoId,
                                name = item.name,
                                size = 40.dp,
                                testBitmap = photoBitmaps[item.photoId ?: -1L]
                            )
                            Spacer(Modifier.width(10.dp))
                            Column(Modifier.weight(1f)) {
                                Text(v.name, fontWeight = FontWeight.Bold)
                                Text(if (out) "Out of stock" else "Stock ${v.stock}", color = if (out) DokanlyColors.Red else DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            }
                            MoneyText(v.price)
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                }
                Spacer(Modifier.height(12.dp))
            }
        }
    }

    if (showPayment) {
        PaymentSheet(
            state = state,
            onClose = { showPayment = false },
            onDiscount = onDiscount,
            onPayMode = onPayMode,
            onPaid = onPaid,
            onSplitCash = onSplitCash,
            onSplitUpi = onSplitUpi,
            onCustomer = onCustomer,
            onPhone = onPhone,
            onNote = onNote,
            onEmiMonths = onEmiMonths,
            onSave = { showPayment = false; onSave() }
        )
    }
}

@Composable
private fun ModeSegment(label: String, selected: Boolean, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Box(
        modifier.clip(RoundedCornerShape(9.dp))
            .background(if (selected) DokanlyColors.Maroon else androidx.compose.ui.graphics.Color.Transparent)
            .clickable { onClick() }
            .padding(vertical = 9.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            label,
            color = if (selected) androidx.compose.ui.graphics.Color.White else DokanlyColors.Maroon,
            fontWeight = FontWeight.Bold
        )
    }
}

@Composable
private fun CartRow(line: CartLine, onSetQty: (String, Int) -> Unit, onSetPrice: (String, Double) -> Unit, onRemove: (String) -> Unit, testBitmap: android.graphics.Bitmap? = null) {
    var priceText by remember(line.key, line.price) { mutableStateOf(if (line.price % 1.0 == 0.0) line.price.toLong().toString() else line.price.toString()) }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        com.bagbulshops.app.ui.components.ProductPhoto(photoId = line.photoId, name = line.name, size = 38.dp, testBitmap = testBitmap)
        Spacer(Modifier.width(8.dp))
        Column(Modifier.weight(1f)) {
            Text(line.name + (line.variantName?.let { " ($it)" } ?: ""), fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            OutlinedTextField(
                value = priceText,
                onValueChange = { t ->
                    priceText = t
                    MoneyFmt.parse(t)?.let { onSetPrice(line.key, it) }
                },
                prefix = { Text("₹") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                modifier = Modifier.width(110.dp).height(52.dp)
            )
        }
        IconButton(onClick = { onSetQty(line.key, line.qty - 1) }) { Icon(Icons.Filled.Remove, contentDescription = "Less") }
        Text(line.qty.toString(), fontWeight = FontWeight.Bold)
        IconButton(onClick = { onSetQty(line.key, line.qty + 1) }) { Icon(Icons.Filled.Add, contentDescription = "More") }
        Column(horizontalAlignment = Alignment.End) {
            MoneyText(line.amount)
            IconButton(onClick = { onRemove(line.key) }, modifier = Modifier.size(28.dp)) {
                Icon(Icons.Filled.Close, contentDescription = "Remove", tint = DokanlyColors.Red, modifier = Modifier.size(18.dp))
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PaymentSheet(
    state: BillingState,
    onClose: () -> Unit,
    onDiscount: (String) -> Unit,
    onPayMode: (PayMode) -> Unit,
    onPaid: (String) -> Unit,
    onSplitCash: (String) -> Unit,
    onSplitUpi: (String) -> Unit,
    onCustomer: (String) -> Unit,
    onPhone: (String) -> Unit,
    onNote: (String) -> Unit,
    onSave: () -> Unit,
    onEmiMonths: (Int) -> Unit = {}
) {
    ModalBottomSheet(onDismissRequest = onClose) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp).fillMaxWidth()) {
            SheetHeader("Payment") { onClose() }
            InfoRow("Subtotal", MoneyFmt.rs(state.subtotal))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Discount ₹", color = DokanlyColors.Muted, modifier = Modifier.weight(1f))
                OutlinedTextField(
                    value = state.discountText,
                    onValueChange = onDiscount,
                    placeholder = { Text("0") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.width(130.dp)
                )
            }
            if (state.gstOn && state.tax.tax > 0) {
                Text(
                    if (state.gstInclusive) {
                        "Includes GST ${MoneyFmt.rs(state.tax.tax)} (CGST ${MoneyFmt.rs(state.tax.cgst)} + SGST ${MoneyFmt.rs(state.tax.sgst)})"
                    } else {
                        "GST ${MoneyFmt.rs(state.tax.tax)} added (CGST ${MoneyFmt.rs(state.tax.cgst)} + SGST ${MoneyFmt.rs(state.tax.sgst)})"
                    },
                    color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                )
            }
            InfoRow("Total", MoneyFmt.rs(state.effectiveTotal))
            Spacer(Modifier.height(8.dp))
            DividerLine()
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PayChip("Cash", state.payMode == PayMode.CASH) { onPayMode(PayMode.CASH) }
                PayChip("UPI", state.payMode == PayMode.UPI) { onPayMode(PayMode.UPI) }
                PayChip("Due", state.payMode == PayMode.DUE) { onPayMode(PayMode.DUE) }
                PayChip("Split", state.payMode == PayMode.SPLIT) { onPayMode(PayMode.SPLIT) }
            }
            Spacer(Modifier.height(10.dp))
            when (state.payMode) {
                PayMode.CASH -> Text("Full payment in cash.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                PayMode.UPI -> Text("Full payment by UPI. After saving, tap “Collect UPI payment” on the bill screen to show the QR.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                PayMode.DUE -> {
                    OutlinedTextField(
                        value = state.paidText,
                        onValueChange = onPaid,
                        label = { Text("Paid now (₹)") },
                        placeholder = { Text("0") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(6.dp))
                    InfoRow("Due (Baki)", MoneyFmt.rs(state.dueAmount), DokanlyColors.Orange)
                }
                PayMode.SPLIT -> {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedTextField(
                            value = state.splitCashText,
                            onValueChange = onSplitCash,
                            label = { Text("Cash ₹") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = state.splitUpiText,
                            onValueChange = onSplitUpi,
                            label = { Text("UPI ₹") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Spacer(Modifier.height(6.dp))
                    InfoRow("Due (Baki)", MoneyFmt.rs(state.dueAmount), DokanlyColors.Orange)
                }
            }
            if (state.dueAmount > 0) {
                Spacer(Modifier.height(12.dp))
                Text("EMI / Kisti for this due", fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(6.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PayChip("No EMI", state.emiMonths == 0) { onEmiMonths(0) }
                    PayChip("3", state.emiMonths == 3) { onEmiMonths(3) }
                    PayChip("6", state.emiMonths == 6) { onEmiMonths(6) }
                    PayChip("9", state.emiMonths == 9) { onEmiMonths(9) }
                    PayChip("12", state.emiMonths == 12) { onEmiMonths(12) }
                }
                if (state.emiMonths >= 1) {
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "${MoneyFmt.rs(com.bagbulshops.app.domain.EmiMath.monthly(state.dueAmount, state.emiMonths))} × ${state.emiMonths} months",
                        color = DokanlyColors.Maroon, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall
                    )
                }
            }
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = state.customerName,
                onValueChange = onCustomer,
                label = { Text("Customer name (optional)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = state.phone,
                onValueChange = { onPhone(it.filter { c -> c.isDigit() }.take(15)) },
                label = { Text(if (state.dueAmount > 0) "Customer mobile (needed for baki)" else "Customer mobile (optional)") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = state.note,
                onValueChange = onNote,
                label = { Text("Note (optional)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            if (state.error != null) {
                Spacer(Modifier.height(8.dp))
                Text(state.error, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(14.dp))
            PrimaryButton(
                text = if (state.saving) "Saving…" else "Save Bill · ${MoneyFmt.rs(state.effectiveTotal)}",
                onClick = onSave,
                enabled = !state.saving,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(18.dp))
        }
    }
}

@Composable
fun PayChip(label: String, selected: Boolean, onClick: () -> Unit) {
    Box(
        Modifier.clip(RoundedCornerShape(10.dp))
            .background(if (selected) DokanlyColors.Maroon else DokanlyColors.MaroonSoft)
            .clickable { onClick() }
            .padding(horizontal = 16.dp, vertical = 10.dp)
    ) {
        Text(label, color = if (selected) androidx.compose.ui.graphics.Color.White else DokanlyColors.Maroon, fontWeight = FontWeight.Bold)
    }
}
