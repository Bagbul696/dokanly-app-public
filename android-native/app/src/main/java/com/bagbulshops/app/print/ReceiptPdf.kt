package com.bagbulshops.app.print

import android.content.Context
import android.content.Intent
import android.graphics.Paint
import android.graphics.pdf.PdfDocument
import android.net.Uri
import androidx.core.content.FileProvider
import com.bagbulshops.app.domain.MoneyFmt
import java.io.File
import java.io.FileOutputStream

object ReceiptPdf {
    fun create(context: Context, r: ReceiptData): File {
        val doc = PdfDocument()
        val design = r.printOptions.a4Design
        val pageWidth = 595
        // "half" design prints on a half-A4 page; the rest use full A4.
        val pageHeight = if (design == "half") 421 else 842
        val page = doc.startPage(PdfDocument.PageInfo.Builder(pageWidth, pageHeight, 1).create())
        val canvas = page.canvas
        val maroon = 0xFF7F1D2D.toInt()
        val gold = 0xFFF59E0B.toInt()
        val title = Paint().apply {
            textSize = when (design) { "bold" -> 32f; "minimal" -> 20f; "half" -> 22f; else -> 26f }
            isFakeBoldText = true
            color = when (design) { "minimal" -> 0xFF111827.toInt(); "maroon" -> 0xFFFFFFFF.toInt(); else -> maroon }
        }
        val normal = Paint().apply { textSize = 14f; color = 0xFF111827.toInt() }
        val small = Paint().apply { textSize = 12f; color = 0xFF5B6B82.toInt() }
        val bold = Paint().apply { textSize = 15f; isFakeBoldText = true; color = 0xFF111827.toInt() }
        val bandPaint = Paint().apply { color = maroon }
        val goldPaint = Paint().apply { color = gold; strokeWidth = 3f }
        var y = 60f
        if (design == "maroon") {
            canvas.drawRect(0f, 0f, pageWidth.toFloat(), 96f, bandPaint)
            y = 58f
            canvas.drawText(r.shopName, 40f, y, title); y += 22f
            if (r.shopPhone.isNotBlank()) {
                val bandSmall = Paint().apply { textSize = 12f; color = 0xFFF7E8EB.toInt() }
                canvas.drawText(r.shopPhone, 40f, y, bandSmall); y += 20f
            }
            y += 22f
        } else {
            canvas.drawText(r.shopName, 40f, y, title); y += 22f
            if (design == "bold") { canvas.drawLine(40f, y - 8f, pageWidth - 40f, y - 8f, goldPaint); y += 6f }
            if (r.shopPhone.isNotBlank()) { canvas.drawText(r.shopPhone, 40f, y, small); y += 20f }
            y += 6f
        }
        canvas.drawText("Bill #${r.billNo}   ${r.dateText}", 40f, y, bold); y += 20f
        if (r.customerName.isNotBlank()) { canvas.drawText("Customer: ${r.customerName}", 40f, y, normal); y += 20f }
        y += 8f
        canvas.drawLine(40f, y, pageWidth - 40f, y, small); y += 22f
        for (l in r.lines) {
            canvas.drawText(l.name.take(38), 40f, y, normal)
            canvas.drawText("${l.qty} × ${MoneyFmt.rs(l.price)}", 330f, y, normal)
            canvas.drawText(MoneyFmt.rs(l.amount), 460f, y, normal)
            y += 20f
            if (y > pageHeight - 160) break
        }
        canvas.drawLine(40f, y, pageWidth - 40f, y, small); y += 24f
        fun row(label: String, value: String, paint: Paint = normal) {
            canvas.drawText(label, 40f, y, paint)
            canvas.drawText(value, 460f, y, paint)
            y += 20f
        }
        row("Subtotal", MoneyFmt.rs(r.subtotal))
        if (r.discount > 0) row("Discount", "−" + MoneyFmt.rs(r.discount))
        row("Total", MoneyFmt.rs(r.total), bold)
        row("Paid (${r.payMode.uppercase()})", MoneyFmt.rs(r.paid))
        if (r.due > 0) row("Due (Baki)", MoneyFmt.rs(r.due), bold)
        if (design == "bold" && r.saved > 0) {
            y += 6f
            val savePaint = Paint().apply { textSize = 17f; isFakeBoldText = true; color = 0xFF92400E.toInt() }
            canvas.drawText(
                "YOU SAVED ${MoneyFmt.rs(r.saved)}" + if (r.savedPct > 0) " (${r.savedPct}% OFF)" else "",
                40f, y, savePaint
            )
            y += 22f
        }
        y += 14f
        val qrContent = when {
            r.due > 0 && r.upiLink.isNotBlank() -> r.upiLink
            r.billUrl.isNotBlank() -> r.billUrl
            else -> ""
        }
        val qrSize = if (design == "half") 150 else 300
        var qrDrawn = false
        if (qrContent.isNotBlank() && y + qrSize + 30 < pageHeight) {
            QrCode.bitmap(qrContent, qrSize)?.let { bmp ->
                canvas.drawBitmap(bmp, 40f, y, null)
                canvas.drawText(if (r.due > 0) "Scan to pay due" else "View bill online", 40f, y + qrSize + 20f, small)
                qrDrawn = true
            }
        }
        if (r.printOptions.showReviewQr) {
            val reviewSize = if (design == "half") 110 else 180
            val reviewX = if (qrDrawn) 40f + qrSize + 30f else 40f
            if (y + reviewSize + 30 < pageHeight) {
                QrCode.bitmap(r.printOptions.googleReviewLink, reviewSize)?.let { bmp ->
                    canvas.drawBitmap(bmp, reviewX, y, null)
                    canvas.drawText("Rate us on Google", reviewX, y + reviewSize + 20f, bold)
                    canvas.drawText("Scan & give your review", reviewX, y + reviewSize + 38f, small)
                }
            }
        }
        if (qrDrawn || r.printOptions.showReviewQr) y += qrSize + 50f
        // Shop stamp (round/rect image chosen in Settings), bottom-right. Silent-skip if absent.
        if (r.printOptions.stampOn && r.stampBitmap != null) {
            try {
                val stampW = if (r.printOptions.stamp == "rect") 190f else 140f
                val bmp = r.stampBitmap
                val stampH = stampW * bmp.height / bmp.width.coerceAtLeast(1)
                val sx = pageWidth - 40f - stampW
                val sy = (pageHeight - 60f - stampH).coerceAtLeast(y)
                val dest = android.graphics.RectF(sx, sy, sx + stampW, sy + stampH)
                canvas.drawBitmap(bmp, null, dest, null)
                canvas.drawText("For ${r.shopName}", sx, sy + stampH + 18f, small)
            } catch (_: Exception) {
                // Stamp must never break the bill PDF.
            }
        }
        if (r.footer.isNotBlank() && y < pageHeight - 30) canvas.drawText(r.footer, 40f, y, small)
        doc.finishPage(page)
        val dir = File(context.cacheDir, "shared").apply { mkdirs() }
        val file = File(dir, "Dokanly-Bill-${r.billNo}.pdf")
        FileOutputStream(file).use { doc.writeTo(it) }
        doc.close()
        return file
    }

    fun share(context: Context, file: File, title: String) {
        val uri: Uri = FileProvider.getUriForFile(context, "com.bagbulshops.app.fileprovider", file)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "application/pdf"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, title)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(intent, title))
    }

    fun shareText(context: Context, text: String, title: String) {
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, text)
        }
        context.startActivity(Intent.createChooser(intent, title))
    }

    fun whatsappText(context: Context, phone: String, text: String) {
        val digits = phone.filter { it.isDigit() }
        val intl = if (digits.length == 10) "91$digits" else digits
        val uri = Uri.parse("https://wa.me/$intl?text=" + Uri.encode(text))
        try {
            context.startActivity(Intent(Intent.ACTION_VIEW, uri))
        } catch (_: Exception) {
            shareText(context, text, "Share bill")
        }
    }
}
