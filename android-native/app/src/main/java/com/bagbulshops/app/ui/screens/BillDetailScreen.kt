package com.bagbulshops.app.ui.screens

import android.graphics.Bitmap
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material.icons.filled.Print
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.bagbulshops.app.data.api.BillDetailResponse
import com.bagbulshops.app.data.api.EmiInfoDto
import com.bagbulshops.app.data.api.TaxDto
import com.bagbulshops.app.data.api.dokanlyJson
import com.bagbulshops.app.domain.AmountWords
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.print.GstInvoiceData
import com.bagbulshops.app.print.GstInvoiceLine
import com.bagbulshops.app.print.GstInvoicePdf
import com.bagbulshops.app.print.PrintResult
import com.bagbulshops.app.print.QrCode
import com.bagbulshops.app.print.ReceiptData
import com.bagbulshops.app.print.ReceiptLine
import com.bagbulshops.app.print.ReceiptPdf
import com.bagbulshops.app.print.ThermalPrinter
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.DividerLine
import com.bagbulshops.app.ui.components.EmptyState
import com.bagbulshops.app.ui.components.InfoRow
import com.bagbulshops.app.ui.components.LoadingBox
import com.bagbulshops.app.ui.components.MoneyText
import com.bagbulshops.app.ui.components.Pill
import com.bagbulshops.app.ui.components.PrimaryButton
import com.bagbulshops.app.ui.components.SecondaryButton
import com.bagbulshops.app.ui.components.SheetHeader
import com.bagbulshops.app.ui.components.StatusPill
import com.bagbulshops.app.ui.components.fmtDateTime
import com.bagbulshops.app.ui.theme.DokanlyColors
import kotlinx.coroutines.launch
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.serialization.decodeFromString

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BillDetailScreen(
    detail: BillDetailResponse?,
    loading: Boolean,
    shopName: String,
    shopPhone: String,
    printerWidthMm: Int,
    printerAddress: String,
    onBack: () -> Unit,
    onVoid: () -> Unit,
    onMessage: (String) -> Unit,
    customerGstin: String? = null,
    hsnByProductId: Map<Long, String> = emptyMap(),
    mrpByProductId: Map<Long, Double> = emptyMap(),
    returnOn: Boolean = false,
    shopAddress: String = "",
    billNote: String = "",
    onOpenEmi: () -> Unit = {},
    onReturnItems: () -> Unit = {},
    onMakeEmi: () -> Unit = {},
    onCollectPayment: () -> Unit = {},
    printOptions: com.bagbulshops.app.domain.PrintOptions = com.bagbulshops.app.domain.PrintOptions()
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var confirmVoid by remember { mutableStateOf(false) }
    var printing by remember { mutableStateOf(false) }
    var showInvoiceSheet by remember { mutableStateOf(false) }
    // Shop stamp for bills: downloaded once, cached on the phone for offline printing.
    var stampBitmap by remember(printOptions.stampImgId) { mutableStateOf<Bitmap?>(null) }
    LaunchedEffect(printOptions.stampImgId) {
        stampBitmap = com.bagbulshops.app.print.StampCache.load(context, printOptions.stampImgId)
    }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) { Icon(Icons.Filled.ArrowBack, contentDescription = "Back") }
            Text("Bill", style = MaterialTheme.typography.titleLarge, color = DokanlyColors.Maroon, modifier = Modifier.weight(1f))
            detail?.bill?.let { StatusPill(it.status) }
        }
        when {
            loading -> LoadingBox("Loading bill…")
            detail?.bill == null -> AppCard(Modifier.padding(14.dp)) { EmptyState("Bill not found", "This bill could not be loaded. Check your internet and try again.") }
            else -> {
                val bill = detail.bill
                val tax = remember(detail) {
                    bill.taxJson?.let { try { dokanlyJson.decodeFromString<TaxDto>(it) } catch (_: Exception) { null } }
                }
                val emiInfo = remember(detail) {
                    bill.emiJson?.let { try { dokanlyJson.decodeFromString<EmiInfoDto>(it) } catch (_: Exception) { null } }
                }
                val receipt = remember(detail, printOptions, stampBitmap, tax) {
                    ReceiptData(
                        shopName = shopName,
                        shopPhone = shopPhone,
                        billNo = bill.no,
                        dateText = fmtDateTime(bill.createdAt),
                        customerName = bill.customerName ?: "",
                        lines = detail.items.map {
                            ReceiptLine(
                                it.name + (it.variantName?.let { v -> " ($v)" } ?: ""), it.qty, it.price,
                                mrp = it.productId?.let { pid -> mrpByProductId[pid] },
                                hsn = it.productId?.let { pid -> hsnByProductId[pid] }
                            )
                        },
                        subtotal = bill.subtotal,
                        discount = bill.discount,
                        total = bill.total,
                        paid = bill.paid,
                        due = bill.due,
                        payMode = bill.payMode,
                        upiLink = detail.upiLink,
                        billUrl = detail.url,
                        footer = "Thank you! Visit again.",
                        printOptions = printOptions,
                        stampBitmap = stampBitmap,
                        shopGstin = bill.gstin ?: "",
                        taxRate = tax?.rate ?: 0.0,
                        cgst = tax?.cgst ?: 0.0,
                        sgst = tax?.sgst ?: 0.0,
                        taxable = tax?.taxable ?: 0.0
                    )
                }
                Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
                    AppCard {
                        Column {
                            Text("Bill #${bill.no}", style = MaterialTheme.typography.titleLarge)
                            Text(fmtDateTime(bill.createdAt), color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            if (!bill.customerName.isNullOrBlank() || !bill.phone.isNullOrBlank()) {
                                Spacer(Modifier.height(6.dp))
                                Text(listOfNotNull(bill.customerName?.ifBlank { null }, bill.phone?.ifBlank { null }).joinToString(" · "), fontWeight = FontWeight.Bold)
                            }
                            Spacer(Modifier.height(10.dp))
                            DividerLine()
                            Spacer(Modifier.height(8.dp))
                            detail.items.forEach { item ->
                                Row(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                                    Column(Modifier.weight(1f)) {
                                        Text(item.name + (item.variantName?.let { " ($it)" } ?: ""), fontWeight = FontWeight.Bold)
                                        Text("${item.qty} × ${MoneyFmt.rs(item.price)}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                        val hsn = item.productId?.let { hsnByProductId[it] }
                                        if (!hsn.isNullOrBlank()) {
                                            Text("HSN $hsn", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                        }
                                    }
                                    MoneyText(MoneyFmt.r2(item.qty * item.price))
                                }
                            }
                            Spacer(Modifier.height(8.dp))
                            DividerLine()
                            Spacer(Modifier.height(8.dp))
                            InfoRow("Subtotal", MoneyFmt.rs(bill.subtotal))
                            if (bill.discount > 0) InfoRow("Discount", "−" + MoneyFmt.rs(bill.discount), DokanlyColors.Green)
                            InfoRow("Total", MoneyFmt.rs(bill.total))
                            Text(AmountWords.inWords(bill.total), color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            InfoRow("Paid (${bill.payMode.uppercase()})", MoneyFmt.rs(bill.paid))
                            if (bill.due > 0) InfoRow("Due (Baki)", MoneyFmt.rs(bill.due), DokanlyColors.Orange)
                            if (!bill.note.isNullOrBlank()) {
                                Spacer(Modifier.height(6.dp))
                                Text("Note: ${bill.note}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                    if (bill.returnStatus.equals("returned", ignoreCase = true)) {
                        Spacer(Modifier.height(10.dp))
                        Pill("Items returned on this bill", DokanlyColors.OrangeSoft, DokanlyColors.Orange)
                    }
                    if (tax != null) {
                        Spacer(Modifier.height(12.dp))
                        AppCard {
                            Column {
                                Text("GST Invoice", style = MaterialTheme.typography.titleMedium)
                                Spacer(Modifier.height(6.dp))
                                InfoRow("Invoice No", bill.invoiceNo?.ifBlank { null } ?: "—")
                                InfoRow("Shop GSTIN", bill.gstin?.ifBlank { null } ?: "—")
                                if (!customerGstin.isNullOrBlank()) InfoRow("Customer GSTIN", customerGstin)
                                InfoRow("Taxable value", MoneyFmt.rs(tax.taxable))
                                InfoRow("CGST @${trimRateText(tax.rate / 2)}%", MoneyFmt.rs(tax.cgst))
                                InfoRow("SGST @${trimRateText(tax.rate / 2)}%", MoneyFmt.rs(tax.sgst))
                                InfoRow("Total (with GST)", MoneyFmt.rs(tax.total))
                                Spacer(Modifier.height(10.dp))
                                SecondaryButton(text = "A4 Invoice", onClick = { showInvoiceSheet = true }, modifier = Modifier.fillMaxWidth())
                            }
                        }
                    }
                    if (emiInfo != null) {
                        Spacer(Modifier.height(12.dp))
                        AppCard {
                            Column {
                                Text("EMI / Kisti", style = MaterialTheme.typography.titleMedium)
                                Spacer(Modifier.height(6.dp))
                                InfoRow("Monthly", MoneyFmt.rs(emiInfo.monthly))
                                InfoRow("Months", emiInfo.months.toString())
                                Spacer(Modifier.height(10.dp))
                                SecondaryButton(text = "Open EMI", onClick = onOpenEmi, modifier = Modifier.fillMaxWidth())
                            }
                        }
                    }
                    if (com.bagbulshops.app.domain.PayFmt.billCollectable(bill.status, bill.payMode, bill.due)) {
                        Spacer(Modifier.height(12.dp))
                        AppCard {
                            Column {
                                Text("Collect UPI payment", style = MaterialTheme.typography.titleMedium)
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    "Make a payment QR for ${MoneyFmt.rs(if (bill.due > 0) bill.due else bill.total)}. With Free QR, PhonePe or Paytm the payment confirms automatically.",
                                    color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                                )
                                Spacer(Modifier.height(10.dp))
                                PrimaryButton(text = "Collect UPI payment", onClick = onCollectPayment, modifier = Modifier.fillMaxWidth())
                            }
                        }
                    }
                    if (bill.due > 0 && detail.upiLink.isNotBlank()) {
                        Spacer(Modifier.height(12.dp))
                        AppCard {
                            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                                Text("Customer can scan to pay due", fontWeight = FontWeight.Bold)
                                Spacer(Modifier.height(8.dp))
                                QrImage(detail.upiLink)
                                Spacer(Modifier.height(6.dp))
                                Text(MoneyFmt.rs(detail.upiAmount), color = DokanlyColors.Muted)
                            }
                        }
                    }
                    Spacer(Modifier.height(14.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        PrimaryButton(
                            text = if (printing) "Printing…" else "Print",
                            onClick = {
                                if (printing) return@PrimaryButton
                                printing = true
                                scope.launch {
                                    val device = ThermalPrinter.pairedPrinters(context).firstOrNull { it.address == printerAddress }
                                        ?: ThermalPrinter.pairedPrinters(context).firstOrNull()
                                    when (val r = ThermalPrinter.print(context, device, printerWidthMm, receipt)) {
                                        is PrintResult.Done -> onMessage("Bill printed")
                                        is PrintResult.Failed -> onMessage(r.message)
                                    }
                                    printing = false
                                }
                            },
                            modifier = Modifier.weight(1f),
                            enabled = !printing
                        )
                        SecondaryButton(
                            text = "WhatsApp",
                            onClick = {
                                val text = buildString {
                                    append("*$shopName*\n")
                                    append("Bill #${bill.no} · ${fmtDateTime(bill.createdAt)}\n")
                                    detail.items.forEach { append("${it.name} ×${it.qty} — ${MoneyFmt.rs(MoneyFmt.r2(it.qty * it.price))}\n") }
                                    append("Total: ${MoneyFmt.rs(bill.total)}\n")
                                    if (bill.due > 0) append("Due (Baki): ${MoneyFmt.rs(bill.due)}\n")
                                    if (detail.url.isNotBlank()) append("View bill: ${detail.url}")
                                }
                                val phone = bill.phone ?: ""
                                if (phone.isNotBlank()) ReceiptPdf.whatsappText(context, phone, text)
                                else ReceiptPdf.shareText(context, text, "Share bill")
                            },
                            modifier = Modifier.weight(1f)
                        )
                    }
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        SecondaryButton(
                            text = "Share PDF",
                            onClick = {
                                scope.launch {
                                    try {
                                        val file = ReceiptPdf.create(context, receipt)
                                        ReceiptPdf.share(context, file, "Bill #${bill.no}")
                                    } catch (e: Exception) {
                                        onMessage("Could not make PDF: ${e.message ?: "try again"}")
                                    }
                                }
                            },
                            modifier = Modifier.weight(1f)
                        )
                        if (bill.status == "ok") {
                            SecondaryButton(text = "Void bill", onClick = { confirmVoid = true }, modifier = Modifier.weight(1f))
                        }
                    }
                    if (bill.status == "ok" && (returnOn || (bill.due > 0 && emiInfo == null))) {
                        Spacer(Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            if (returnOn) {
                                SecondaryButton(text = "Return items", onClick = onReturnItems, modifier = Modifier.weight(1f))
                            }
                            if (bill.due > 0 && emiInfo == null) {
                                SecondaryButton(text = "Make EMI", onClick = onMakeEmi, modifier = Modifier.weight(1f))
                            }
                        }
                    }
                    Spacer(Modifier.height(24.dp))
                }
                if (showInvoiceSheet && tax != null) {
                    ModalBottomSheet(onDismissRequest = { showInvoiceSheet = false }) {
                        Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                            SheetHeader("GST Invoice (A4)") { showInvoiceSheet = false }
                            Text(
                                "Tax invoice ${bill.invoiceNo?.ifBlank { null } ?: "BILL-${bill.no}"} — print on A4 or share the PDF with your customer / CA.",
                                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                            )
                            Spacer(Modifier.height(12.dp))
                            PrimaryButton(
                                text = "Print A4 Invoice",
                                onClick = {
                                    showInvoiceSheet = false
                                    scope.launch {
                                        try {
                                            val file = GstInvoicePdf.create(context, invoiceData(bill, detail, tax, shopName, shopPhone, shopAddress, billNote, customerGstin, hsnByProductId, printOptions, stampBitmap, mrpByProductId))
                                            GstInvoicePdf.print(context, file, "Invoice ${bill.invoiceNo ?: bill.no}")
                                        } catch (e: Exception) {
                                            onMessage("Could not print invoice: ${e.message ?: "try again"}")
                                        }
                                    }
                                },
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(Modifier.height(10.dp))
                            SecondaryButton(
                                text = "Share PDF",
                                onClick = {
                                    showInvoiceSheet = false
                                    scope.launch {
                                        try {
                                            val file = GstInvoicePdf.create(context, invoiceData(bill, detail, tax, shopName, shopPhone, shopAddress, billNote, customerGstin, hsnByProductId, printOptions, stampBitmap, mrpByProductId))
                                            ReceiptPdf.share(context, file, "Invoice ${bill.invoiceNo ?: bill.no}")
                                        } catch (e: Exception) {
                                            onMessage("Could not make invoice PDF: ${e.message ?: "try again"}")
                                        }
                                    }
                                },
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(Modifier.height(18.dp))
                        }
                    }
                }
            }
        }
    }
    if (confirmVoid) {
        AlertDialog(
            onDismissRequest = { confirmVoid = false },
            title = { Text("Void this bill?") },
            text = { Text("Stock will go back and any baki from this bill will be removed. This cannot be undone.") },
            confirmButton = {
                PrimaryButton(text = "Yes, void bill", onClick = { confirmVoid = false; onVoid() })
            },
            dismissButton = {
                SecondaryButton(text = "Keep bill", onClick = { confirmVoid = false })
            }
        )
    }
}

private fun trimRateText(v: Double): String = if (v % 1.0 == 0.0) v.toLong().toString() else v.toString()

private fun invoiceData(
    bill: com.bagbulshops.app.data.api.BillRowDto,
    detail: BillDetailResponse,
    tax: TaxDto,
    shopName: String,
    shopPhone: String,
    shopAddress: String,
    billNote: String,
    customerGstin: String?,
    hsnByProductId: Map<Long, String>,
    printOptions: com.bagbulshops.app.domain.PrintOptions = com.bagbulshops.app.domain.PrintOptions(),
    stampBitmap: Bitmap? = null,
    mrpByProductId: Map<Long, Double> = emptyMap()
): GstInvoiceData {
    val mrpTotal = MoneyFmt.r2(detail.items.sumOf {
        val mrp = it.productId?.let { pid -> mrpByProductId[pid] }
        (if (mrp != null && mrp > it.price) mrp else it.price) * it.qty
    })
    val saved = maxOf(0.0, MoneyFmt.r2(mrpTotal - bill.total))
    return GstInvoiceData(
    shopName = shopName,
    shopAddress = shopAddress,
    shopPhone = shopPhone,
    shopGstin = bill.gstin ?: "",
    invoiceNo = bill.invoiceNo ?: "",
    dateText = fmtDateTime(bill.createdAt),
    billNo = bill.no,
    customerName = bill.customerName ?: "",
    customerPhone = bill.phone ?: "",
    customerGstin = customerGstin,
    lines = detail.items.map {
        GstInvoiceLine(
            name = it.name + (it.variantName?.let { v -> " ($v)" } ?: ""),
            hsn = it.productId?.let { pid -> hsnByProductId[pid] },
            qty = it.qty,
            price = it.price
        )
    },
    subtotal = bill.subtotal,
    discount = bill.discount,
    taxable = tax.taxable,
    cgst = tax.cgst,
    sgst = tax.sgst,
    rate = tax.rate,
    total = bill.total,
    paid = bill.paid,
    due = bill.due,
    upiLink = detail.upiLink,
    billNote = billNote,
    printOptions = printOptions,
    stampBitmap = stampBitmap,
    saved = saved,
    savedPct = if (mrpTotal > 0) (saved / mrpTotal * 100).toInt() else 0
    )
}

@Composable
fun QrImage(content: String, sizeDp: Int = 180) {
    var bitmap by remember(content) { mutableStateOf<Bitmap?>(null) }
    LaunchedEffect(content) { bitmap = QrCode.bitmap(content, 480) }
    bitmap?.let {
        Image(it.asImageBitmap(), contentDescription = "Payment QR code", modifier = Modifier.size(sizeDp.dp))
    }
}
