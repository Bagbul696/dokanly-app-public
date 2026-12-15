package com.bagbulshops.app.print

import android.content.Context
import android.graphics.Paint
import android.graphics.pdf.PdfDocument
import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import com.bagbulshops.app.domain.AmountWords
import com.bagbulshops.app.domain.MoneyFmt
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream

data class GstInvoiceLine(
    val name: String,
    val hsn: String?,
    val qty: Int,
    val price: Double
) {
    val amount: Double get() = MoneyFmt.r2(qty * price)
}

data class GstInvoiceData(
    val shopName: String,
    val shopAddress: String,
    val shopPhone: String,
    val shopGstin: String,
    val invoiceNo: String,
    val dateText: String,
    val billNo: Long,
    val customerName: String,
    val customerPhone: String,
    val customerGstin: String?,
    val lines: List<GstInvoiceLine>,
    val subtotal: Double,
    val discount: Double,
    val taxable: Double,
    val cgst: Double,
    val sgst: Double,
    val rate: Double,
    val total: Double,
    val paid: Double,
    val due: Double,
    val upiLink: String,
    val billNote: String,
    // v3.5.0 print parity: chosen A4 design, stamp + review QR.
    val printOptions: com.bagbulshops.app.domain.PrintOptions = com.bagbulshops.app.domain.PrintOptions(),
    val stampBitmap: android.graphics.Bitmap? = null,
    val saved: Double = 0.0,
    val savedPct: Int = 0
)

object GstInvoicePdf {
    private const val PAGE_W = 595
    private const val PAGE_H = 842
    private const val LEFT = 40f
    private const val RIGHT = PAGE_W - 40f

    fun create(context: Context, d: GstInvoiceData): File {
        val doc = PdfDocument()
        val design = d.printOptions.a4Design
        val pageH = if (design == "half") 421 else PAGE_H
        val maroon = Paint().apply {
            textSize = when (design) { "bold" -> 30f; "minimal" -> 19f; "half" -> 20f; else -> 24f }
            isFakeBoldText = true
            color = when (design) { "minimal" -> 0xFF111827.toInt(); "maroon" -> 0xFFFFFFFF.toInt(); else -> 0xFF7F1D2D.toInt() }
        }
        val title = Paint().apply { textSize = 17f; isFakeBoldText = true; color = 0xFF111827.toInt() }
        val normal = Paint().apply { textSize = 12.5f; color = 0xFF111827.toInt() }
        val small = Paint().apply { textSize = 11f; color = 0xFF5B6B82.toInt() }
        val bold = Paint().apply { textSize = 13f; isFakeBoldText = true; color = 0xFF111827.toInt() }
        val linePaint = Paint().apply { color = 0xFFD9E1EC.toInt(); strokeWidth = 1f }
        val bandPaint = Paint().apply { color = 0xFF7F1D2D.toInt() }
        val goldPaint = Paint().apply { color = 0xFFF59E0B.toInt(); strokeWidth = 3f }
        val bandSmall = Paint().apply { textSize = 11f; color = 0xFFF7E8EB.toInt() }

        var pageNo = 1
        var page = doc.startPage(PdfDocument.PageInfo.Builder(PAGE_W, pageH, pageNo).create())
        var canvas = page.canvas
        var y = 56f

        fun header() {
            y = 56f
            if (design == "maroon") {
                canvas.drawRect(0f, 0f, PAGE_W.toFloat(), 118f, bandPaint)
                y = 50f
            }
            canvas.drawText(d.shopName, LEFT, y, maroon); y += 20f
            if (design == "bold") { canvas.drawLine(LEFT, y - 6f, RIGHT, y - 6f, goldPaint); y += 6f }
            val subPaint = if (design == "maroon") bandSmall else small
            if (d.shopAddress.isNotBlank()) { canvas.drawText(d.shopAddress.take(70), LEFT, y, subPaint); y += 16f }
            val contact = listOfNotNull(
                d.shopPhone.ifBlank { null }?.let { "Phone: $it" },
                d.shopGstin.ifBlank { null }?.let { "GSTIN: $it" }
            ).joinToString("  ·  ")
            if (contact.isNotBlank()) { canvas.drawText(contact.take(80), LEFT, y, subPaint); y += 16f }
            y += if (design == "maroon") 22f else 8f
            canvas.drawText("TAX INVOICE", LEFT, y, title); y += 20f
            canvas.drawText("Invoice No: ${d.invoiceNo.ifBlank { "BILL-${d.billNo}" }}    Date: ${d.dateText}    Bill No: ${d.billNo}", LEFT, y, normal); y += 20f
            canvas.drawText("Billed to: ${d.customerName.ifBlank { "Walk-in customer" }}", LEFT, y, bold); y += 17f
            val buyer = listOfNotNull(
                d.customerPhone.ifBlank { null }?.let { "Phone: $it" },
                "GSTIN: ${d.customerGstin?.ifBlank { null } ?: "Unregistered"}"
            ).joinToString("  ·  ")
            canvas.drawText(buyer, LEFT, y, small); y += 12f
            canvas.drawLine(LEFT, y, RIGHT, y, linePaint); y += 18f
            // table header
            canvas.drawText("Item", LEFT, y, bold)
            canvas.drawText("HSN", 300f, y, bold)
            canvas.drawText("Qty", 370f, y, bold)
            canvas.drawText("Rate", 420f, y, bold)
            canvas.drawText("Amount", 490f, y, bold)
            y += 8f
            canvas.drawLine(LEFT, y, RIGHT, y, linePaint); y += 18f
        }

        fun newPage() {
            doc.finishPage(page)
            pageNo++
            page = doc.startPage(PdfDocument.PageInfo.Builder(PAGE_W, pageH, pageNo).create())
            canvas = page.canvas
            header()
        }

        header()
        for (l in d.lines) {
            if (y > pageH - 240) newPage()
            canvas.drawText(l.name.take(34), LEFT, y, normal)
            canvas.drawText(l.hsn?.ifBlank { null } ?: "—", 300f, y, normal)
            canvas.drawText(l.qty.toString(), 370f, y, normal)
            canvas.drawText(MoneyFmt.rs(l.price), 420f, y, normal)
            canvas.drawText(MoneyFmt.rs(l.amount), 490f, y, normal)
            y += 19f
        }
        if (y > pageH - 230) newPage()
        canvas.drawLine(LEFT, y, RIGHT, y, linePaint); y += 22f
        fun row(label: String, value: String, paint: Paint = normal) {
            canvas.drawText(label, 330f, y, paint)
            canvas.drawText(value, 490f, y, paint)
            y += 19f
        }
        row("Subtotal", MoneyFmt.rs(d.subtotal))
        if (d.discount > 0) row("Discount", "−" + MoneyFmt.rs(d.discount))
        row("Taxable value", MoneyFmt.rs(d.taxable))
        row("CGST @${trimRate(d.rate / 2)}%", MoneyFmt.rs(d.cgst))
        row("SGST @${trimRate(d.rate / 2)}%", MoneyFmt.rs(d.sgst))
        row("Grand Total", MoneyFmt.rs(d.total), bold)
        row("Paid", MoneyFmt.rs(d.paid))
        if (d.due > 0) row("Balance due", MoneyFmt.rs(d.due), bold)
        y += 8f
        canvas.drawText("Amount in words: ${AmountWords.inWords(d.total)}", LEFT, y, normal); y += 22f
        if (design == "bold" && d.saved > 0) {
            val savePaint = Paint().apply { textSize = 15f; isFakeBoldText = true; color = 0xFF92400E.toInt() }
            canvas.drawText(
                "YOU SAVED ${MoneyFmt.rs(d.saved)}" + if (d.savedPct > 0) " (${d.savedPct}% OFF)" else "",
                LEFT, y, savePaint
            )
            y += 22f
        }
        if (d.due > 0 && d.upiLink.isNotBlank()) {
            if (y > pageH - 190) newPage()
            QrCode.bitmap(d.upiLink, 150)?.let { bmp ->
                canvas.drawBitmap(bmp, LEFT, y, null)
                canvas.drawText("Scan to pay due ${MoneyFmt.rs(d.due)}", LEFT, y + 170f, small)
            }
            y += 190f
        }
        if (d.billNote.isNotBlank()) {
            canvas.drawText(d.billNote.take(80), LEFT, y, small); y += 18f
        }
        // Google review QR (only when the owner set a review link and left the toggle on).
        if (d.printOptions.showReviewQr) {
            if (y > pageH - 200) newPage()
            QrCode.bitmap(d.printOptions.googleReviewLink, 140)?.let { bmp ->
                canvas.drawBitmap(bmp, LEFT, y, null)
                canvas.drawText("Rate us on Google", LEFT, y + 160f, bold)
                canvas.drawText("Scan & give your review", LEFT, y + 178f, small)
            }
            y += 200f
        }
        // Shop stamp, bottom-right. Silent-skip if the image is unavailable.
        if (d.printOptions.stampOn && d.stampBitmap != null) {
            try {
                val stampW = if (d.printOptions.stamp == "rect") 190f else 140f
                val bmp = d.stampBitmap
                val stampH = stampW * bmp.height / bmp.width.coerceAtLeast(1)
                val sx = RIGHT - stampW
                val sy = (pageH - 70f - stampH).coerceAtLeast(y)
                canvas.drawBitmap(bmp, null, android.graphics.RectF(sx, sy, sx + stampW, sy + stampH), null)
                canvas.drawText("For ${d.shopName}", sx, sy + stampH + 18f, small)
                canvas.drawText("Authorised signatory", sx, sy + stampH + 34f, small)
            } catch (_: Exception) {
                // Stamp must never break the invoice PDF.
            }
        }
        canvas.drawText("This is a computer generated invoice.", LEFT, y, small)
        doc.finishPage(page)

        val dir = File(context.cacheDir, "shared").apply { mkdirs() }
        val file = File(dir, "Dokanly-Invoice-${d.invoiceNo.ifBlank { d.billNo.toString() }}.pdf")
        FileOutputStream(file).use { doc.writeTo(it) }
        doc.close()
        return file
    }

    private fun trimRate(v: Double): String = if (v % 1.0 == 0.0) v.toLong().toString() else v.toString()

    fun print(context: Context, file: File, jobName: String) {
        val manager = context.getSystemService(Context.PRINT_SERVICE) as PrintManager
        val adapter = object : PrintDocumentAdapter() {
            override fun onLayout(
                oldAttributes: PrintAttributes?,
                newAttributes: PrintAttributes,
                cancellationSignal: CancellationSignal?,
                callback: LayoutResultCallback,
                extras: Bundle?
            ) {
                val info = PrintDocumentInfo.Builder(file.name)
                    .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT)
                    .setPageCount(PrintDocumentInfo.PAGE_COUNT_UNKNOWN)
                    .build()
                callback.onLayoutFinished(info, true)
            }

            override fun onWrite(
                pages: Array<out PageRange>?,
                destination: ParcelFileDescriptor,
                cancellationSignal: CancellationSignal?,
                callback: WriteResultCallback
            ) {
                try {
                    FileInputStream(file).use { input ->
                        FileOutputStream(destination.fileDescriptor).use { output -> input.copyTo(output) }
                    }
                    callback.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
                } catch (e: Exception) {
                    callback.onWriteFailed(e.message ?: "Print failed")
                }
            }
        }
        val attributes = PrintAttributes.Builder()
            .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
            .build()
        manager.print(jobName, adapter, attributes)
    }
}
