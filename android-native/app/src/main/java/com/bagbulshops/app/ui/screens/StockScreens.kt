package com.bagbulshops.app.ui.screens

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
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
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
import androidx.core.content.FileProvider
import com.bagbulshops.app.data.api.LowStockResponse
import com.bagbulshops.app.data.api.VariantDto
import com.bagbulshops.app.data.local.ItemEntity
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.domain.StockRules
import com.bagbulshops.app.print.ReceiptPdf
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.EmptyState
import com.bagbulshops.app.ui.components.LoadingBox
import com.bagbulshops.app.ui.components.MoneyText
import com.bagbulshops.app.ui.components.Pill
import com.bagbulshops.app.ui.components.PrimaryButton
import com.bagbulshops.app.ui.components.SecondaryButton
import com.bagbulshops.app.ui.components.SectionTitle
import com.bagbulshops.app.ui.components.SheetHeader
import com.bagbulshops.app.ui.theme.DokanlyColors
import com.google.zxing.BarcodeFormat
import com.google.zxing.MultiFormatWriter
import java.io.File
import java.io.FileOutputStream

@Composable
fun ScreenTopBar(title: String, subtitle: String, onBack: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        IconButton(onClick = onBack) { Icon(Icons.Filled.ArrowBack, contentDescription = "Back") }
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleLarge, color = DokanlyColors.Maroon)
            if (subtitle.isNotBlank()) Text(subtitle, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
fun LowStockScreen(
    lowStock: LowStockResponse?,
    loading: Boolean,
    onItemClick: (Long) -> Unit,
    onStockIn: (Long) -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Low Stock", "Items to reorder — out of stock first", onBack)
        when {
            loading -> LoadingBox("Checking stock…")
            lowStock == null -> AppCard(Modifier.padding(14.dp)) { EmptyState("Could not load", "Check your internet and try again.") }
            lowStock.items.isEmpty() -> AppCard(Modifier.padding(14.dp)) { EmptyState("Stock is healthy", "No item is low or out of stock right now.") }
            else -> {
                Column(Modifier.padding(horizontal = 14.dp)) {
                    Text(StockRules.summaryText(lowStock.lowTotal, lowStock.outOfStockTotal), fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(8.dp))
                    if (lowStock.text.isNotBlank()) {
                        SecondaryButton(
                            text = "Share reorder list",
                            onClick = { ReceiptPdf.shareText(context, lowStock.text, "Reorder list") },
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(Modifier.height(10.dp))
                    }
                }
                LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(lowStock.items.sortedBy { it.effectiveStock }, key = { it.id }) { item ->
                        val out = item.effectiveStock <= 0
                        AppCard(onClick = { onItemClick(item.id) }) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Filled.Warning, contentDescription = null, tint = if (out) DokanlyColors.Red else DokanlyColors.Orange)
                                Spacer(Modifier.width(10.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(item.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(
                                        if (out) "Out of stock · reorder ${item.reorderQty}" else "${item.effectiveStock} left · reorder ${item.reorderQty}",
                                        color = if (out) DokanlyColors.Red else DokanlyColors.Orange,
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                }
                                Text("Stock in", color = DokanlyColors.Maroon, fontWeight = FontWeight.Bold, modifier = Modifier.padding(8.dp))
                                IconButton(onClick = { onStockIn(item.id) }) {
                                    Icon(Icons.Filled.ArrowBack, contentDescription = "Stock in", tint = DokanlyColors.Maroon)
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

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StockInOutScreen(
    items: List<ItemEntity>,
    variantsOf: (ItemEntity) -> List<VariantDto>,
    preselectedItemId: Long?,
    saving: Boolean,
    onSave: (itemId: Long, variantId: Long?, qty: Int, buyPrice: Double?, supplierName: String?, unpaid: Double?, note: String?) -> Unit,
    onBack: () -> Unit
) {
    var query by remember { mutableStateOf("") }
    var selected by remember(preselectedItemId) { mutableStateOf(items.firstOrNull { it.id == preselectedItemId }) }
    var variant by remember { mutableStateOf<VariantDto?>(null) }
    var qtyText by remember { mutableStateOf("") }
    var buyText by remember { mutableStateOf("") }
    var supplier by remember { mutableStateOf("") }
    var unpaid by remember { mutableStateOf(false) }
    var note by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    var showPicker by remember { mutableStateOf(false) }

    val qty = qtyText.toIntOrNull() ?: 0
    val currentStock = variant?.stock ?: selected?.effectiveStock ?: 0

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Stock In / Out", "Add purchased stock, or use a negative quantity for stock out", onBack)
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
            AppCard {
                Column {
                    Text("Item", color = DokanlyColors.Muted, style = MaterialTheme.typography.labelMedium)
                    Spacer(Modifier.height(4.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(selected?.name ?: "Choose an item", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                        SecondaryButton(text = "Choose", onClick = { showPicker = true })
                    }
                    selected?.let { item ->
                        val vars = variantsOf(item)
                        if (vars.isNotEmpty()) {
                            Spacer(Modifier.height(10.dp))
                            Text("Variant", color = DokanlyColors.Muted, style = MaterialTheme.typography.labelMedium)
                            Spacer(Modifier.height(6.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                vars.forEach { v ->
                                    PayChip(v.name, variant?.id == v.id) { variant = v }
                                }
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        Text("Current stock: $currentStock", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                    }
                    Spacer(Modifier.height(12.dp))
                    OutlinedTextField(
                        value = qtyText,
                        onValueChange = { qtyText = it.filter { c -> c.isDigit() || c == '-' } },
                        label = { Text("Quantity (+ in, − out)") },
                        placeholder = { Text("10") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (selected != null && qty != 0) {
                        Spacer(Modifier.height(6.dp))
                        Text("New stock will be ${currentStock + qty}", color = DokanlyColors.Green, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall)
                    }
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = buyText,
                        onValueChange = { buyText = it },
                        label = { Text("Buy price per piece ₹ (optional)") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = supplier,
                        onValueChange = { supplier = it },
                        label = { Text("Supplier name (optional)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (qty > 0) {
                        Spacer(Modifier.height(8.dp))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text("Not paid yet (supplier baki)", fontWeight = FontWeight.Bold)
                                Text("Adds this purchase to money you have to pay.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            }
                            Switch(checked = unpaid, onCheckedChange = { unpaid = it }, colors = SwitchDefaults.colors(checkedTrackColor = DokanlyColors.Maroon))
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = note,
                        onValueChange = { note = it },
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
                        text = if (saving) "Saving…" else "Save Stock",
                        enabled = !saving,
                        onClick = {
                            val item = selected
                            val vars = item?.let { variantsOf(it) } ?: emptyList()
                            error = when {
                                item == null -> "Choose an item first"
                                vars.isNotEmpty() && variant == null -> "Choose a variant"
                                qty == 0 -> "Enter a quantity"
                                currentStock + qty < 0 -> "Stock cannot go below zero"
                                unpaid && supplier.isBlank() -> "Add the supplier name for unpaid stock"
                                else -> null
                            }
                            if (error == null && item != null) {
                                val buy = MoneyFmt.parse(buyText)
                                val unpaidAmount = if (unpaid && qty > 0) (buy ?: variant?.buyPrice ?: item.buyPrice) * qty else null
                                onSave(item.id, variant?.id, qty, buy, supplier.trim().ifBlank { null }, unpaidAmount, note.trim().ifBlank { null })
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
            Spacer(Modifier.height(20.dp))
        }
    }
    if (showPicker) {
        ModalBottomSheet(onDismissRequest = { showPicker = false }) {
            Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                SheetHeader("Choose item") { showPicker = false }
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    placeholder = { Text("Search item") },
                    leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(10.dp))
                val filtered = items.filter { it.name.lowercase().contains(query.trim().lowercase()) }
                LazyColumn(Modifier.height(380.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(filtered, key = { it.id }) { item ->
                        AppCard(onClick = {
                            selected = item
                            variant = variantsOf(item).firstOrNull()
                            showPicker = false
                        }) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(item.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text("Stock ${item.effectiveStock}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                }
                                MoneyText(item.sellPrice)
                            }
                        }
                    }
                }
                Spacer(Modifier.height(16.dp))
            }
        }
    }
}

@Composable
fun LabelsScreen(
    items: List<ItemEntity>,
    shopName: String,
    onBack: () -> Unit,
    onMessage: (String) -> Unit,
    shopNameOn: Boolean = true,
    onGenerateBarcode: (Long, (String?) -> Unit) -> Unit = { _, done -> done("Barcode generation is not available here") }
) {
    val context = LocalContext.current
    var selectedIds by remember { mutableStateOf<Set<Long>>(emptySet()) }
    var copies by remember { mutableStateOf(1) }
    var generatingId by remember { mutableStateOf<Long?>(null) }
    val withBarcode = items.filter { !it.barcode.isNullOrBlank() && it.active == 1 }
    val withoutBarcode = items.filter { it.barcode.isNullOrBlank() && it.active == 1 }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Barcode Labels", "Pick items, share a printable label sheet", onBack)
        Column(Modifier.padding(horizontal = 14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Copies of each label", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf(1, 2, 4, 6).forEach { c -> PayChip("$c", copies == c) { copies = c } }
                }
            }
            Spacer(Modifier.height(6.dp))
            Text(
                if (shopNameOn) "Shop name prints on labels (Settings → Store features)." else "Shop name is off for labels (Settings → Store features).",
                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
            )
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("${selectedIds.size} selected", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Text("Select all", color = DokanlyColors.Maroon, fontWeight = FontWeight.Bold, modifier = Modifier.padding(6.dp))
                IconButton(onClick = { selectedIds = withBarcode.map { it.id }.toSet() }) {
                    Icon(Icons.Filled.Share, contentDescription = "Select all", tint = DokanlyColors.Maroon)
                }
            }
            PrimaryButton(
                text = "Share label sheet (PDF)",
                enabled = selectedIds.isNotEmpty(),
                onClick = {
                    try {
                        val chosen = withBarcode.filter { it.id in selectedIds }
                        val file = makeLabelPdf(context, shopName, chosen, copies, shopNameOn)
                        ReceiptPdf.share(context, file, "Barcode labels")
                    } catch (e: Exception) {
                        onMessage("Could not make labels: ${e.message ?: "try again"}")
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))
        }
        LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (withBarcode.isEmpty() && withoutBarcode.isEmpty()) {
                item { AppCard { EmptyState("No items yet", "Add items first, then make barcode labels here.") } }
            }
            if (withBarcode.isNotEmpty()) {
                item { SectionTitle("Items with barcode") }
            }
            items(withBarcode, key = { it.id }) { item ->
                val selected = item.id in selectedIds
                AppCard(onClick = { selectedIds = if (selected) selectedIds - item.id else selectedIds + item.id }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Pill(if (selected) "✓" else "+", if (selected) DokanlyColors.Maroon else DokanlyColors.MaroonSoft, if (selected) androidx.compose.ui.graphics.Color.White else DokanlyColors.Maroon)
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Text(item.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text(item.barcode ?: "", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        }
                        MoneyText(item.sellPrice)
                    }
                }
            }
            if (withoutBarcode.isNotEmpty()) {
                item { SectionTitle("No barcode yet") }
                item {
                    Text(
                        "Generate a barcode and the item joins the label list above. The code is DK + item number, and scanning it finds the item.",
                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                    )
                }
            }
            items(withoutBarcode, key = { it.id }) { item ->
                AppCard {
                    Column {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(item.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text("New code: ${com.bagbulshops.app.domain.StoreFeatureMath.dkBarcode(item.id)}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            }
                            MoneyText(item.sellPrice)
                        }
                        Spacer(Modifier.height(10.dp))
                        PrimaryButton(
                            text = if (generatingId == item.id) "Generating…" else "Generate barcode",
                            enabled = generatingId == null,
                            onClick = {
                                generatingId = item.id
                                onGenerateBarcode(item.id) { err ->
                                    generatingId = null
                                    onMessage(err ?: "Barcode saved for ${item.name}")
                                }
                            },
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }
            item { Spacer(Modifier.height(20.dp)) }
        }
    }
}

private fun makeLabelPdf(
    context: android.content.Context,
    shopName: String,
    items: List<ItemEntity>,
    copies: Int = 1,
    shopNameOn: Boolean = true
): File {
    val expanded = items.flatMap { item -> List(copies.coerceIn(1, 12)) { item } }
    val doc = android.graphics.pdf.PdfDocument()
    val pageWidth = 595
    val pageHeight = 842
    val cols = 3
    val labelW = (pageWidth - 80) / cols
    val labelH = 110
    val rowsPerPage = (pageHeight - 80) / labelH
    val perPage = cols * rowsPerPage
    val namePaint = Paint().apply { textSize = 11f; isFakeBoldText = true; color = Color.BLACK }
    val pricePaint = Paint().apply { textSize = 13f; isFakeBoldText = true; color = Color.BLACK }
    val shopPaint = Paint().apply { textSize = 9f; color = Color.DKGRAY }
    var pageNo = 1
    var index = 0
    while (index < expanded.size) {
        val page = doc.startPage(android.graphics.pdf.PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNo).create())
        val canvas = page.canvas
        val slice = expanded.subList(index, minOf(index + perPage, expanded.size))
        slice.forEachIndexed { i, item ->
            val col = i % cols
            val row = i / cols
            val x = 40 + col * labelW
            val y = 40 + row * labelH
            canvas.drawRect(x.toFloat(), y.toFloat(), (x + labelW - 8).toFloat(), (y + labelH - 8).toFloat(), Paint().apply { style = Paint.Style.STROKE; color = Color.LTGRAY })
            var ty = y + 16f
            if (shopNameOn) {
                canvas.drawText(shopName.take(22), x + 8f, ty, shopPaint)
                ty += 14f
            }
            canvas.drawText(item.name.take(24), x + 8f, ty, namePaint)
            ty += 16f
            canvas.drawText(MoneyFmt.rs(item.sellPrice), x + 8f, ty, pricePaint)
            barcodeBitmap(item.barcode ?: "", labelW - 24, 40)?.let { bmp ->
                canvas.drawBitmap(bmp, x + 8f, y + 52f, null)
            }
            canvas.drawText(item.barcode ?: "", x + 8f, y + 100f, shopPaint)
        }
        doc.finishPage(page)
        index += perPage
        pageNo++
    }
    val dir = File(context.cacheDir, "shared").apply { mkdirs() }
    val file = File(dir, "Dokanly-Labels.pdf")
    FileOutputStream(file).use { doc.writeTo(it) }
    doc.close()
    return file
}

private fun barcodeBitmap(code: String, width: Int, height: Int): Bitmap? {
    if (code.isBlank()) return null
    return try {
        val format = if (code.all { it.isDigit() } && (code.length == 12 || code.length == 13)) BarcodeFormat.EAN_13 else BarcodeFormat.CODE_128
        val matrix = MultiFormatWriter().encode(code, format, width, height)
        val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.RGB_565)
        for (x in 0 until width) for (y in 0 until height) {
            bmp.setPixel(x, y, if (matrix[x, y]) Color.BLACK else Color.WHITE)
        }
        bmp
    } catch (_: Exception) {
        try {
            val matrix = MultiFormatWriter().encode(code, BarcodeFormat.CODE_128, width, height)
            val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.RGB_565)
            for (x in 0 until width) for (y in 0 until height) {
                bmp.setPixel(x, y, if (matrix[x, y]) Color.BLACK else Color.WHITE)
            }
            bmp
        } catch (_: Exception) {
            null
        }
    }
}
