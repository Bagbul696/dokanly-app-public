package com.bagbulshops.app.print

import android.content.Context
import android.graphics.Paint
import android.graphics.pdf.PdfDocument
import java.io.File
import java.io.FileOutputStream

/**
 * Counter poster (v3.5.0): print it and keep it at the counter — customers
 * scan the QR to open the online store. A4 (595×842) or A5 (420×595).
 */
object PosterPdf {

    fun create(
        context: Context,
        shopName: String,
        headline: String,
        dealLine: String,
        storeUrl: String,
        size: String
    ): File {
        val isA5 = size.lowercase() == "a5"
        val pageWidth = if (isA5) 420 else 595
        val pageHeight = if (isA5) 595 else 842
        val doc = PdfDocument()
        val page = doc.startPage(PdfDocument.PageInfo.Builder(pageWidth, pageHeight, 1).create())
        val canvas = page.canvas

        val maroon = Paint().apply { color = 0xFF7F1D2D.toInt() }
        val gold = Paint().apply { color = 0xFFF59E0B.toInt() }
        val shopPaint = Paint().apply {
            textSize = if (isA5) 30f else 42f; isFakeBoldText = true; color = 0xFFFFFFFF.toInt(); textAlign = Paint.Align.CENTER
        }
        val headlinePaint = Paint().apply {
            textSize = if (isA5) 24f else 34f; isFakeBoldText = true; color = 0xFF7F1D2D.toInt(); textAlign = Paint.Align.CENTER
        }
        val dealPaint = Paint().apply {
            textSize = if (isA5) 16f else 22f; isFakeBoldText = true; color = 0xFF92400E.toInt(); textAlign = Paint.Align.CENTER
        }
        val smallPaint = Paint().apply {
            textSize = if (isA5) 12f else 15f; color = 0xFF5B6B82.toInt(); textAlign = Paint.Align.CENTER
        }

        val cx = pageWidth / 2f
        // Maroon top band with the shop name.
        val bandH = if (isA5) 110f else 150f
        canvas.drawRect(0f, 0f, pageWidth.toFloat(), bandH, maroon)
        canvas.drawRect(0f, bandH, pageWidth.toFloat(), bandH + 8f, gold)
        canvas.drawText(shopName.take(28), cx, bandH / 2 + (if (isA5) 10f else 14f), shopPaint)

        var y = bandH + (if (isA5) 64f else 92f)
        val head = headline.ifBlank { "Scan & shop online" }
        wrapText(head, if (isA5) 22 else 30).forEach { line ->
            canvas.drawText(line, cx, y, headlinePaint)
            y += if (isA5) 30f else 42f
        }
        y += 6f
        if (dealLine.isNotBlank()) {
            wrapText(dealLine, if (isA5) 34 else 44).forEach { line ->
                canvas.drawText(line, cx, y, dealPaint)
                y += if (isA5) 22f else 30f
            }
            y += 10f
        }

        val qrSize = if (isA5) 220 else 320
        if (storeUrl.isNotBlank()) {
            QrCode.bitmap(storeUrl, qrSize)?.let { bmp ->
                canvas.drawBitmap(bmp, cx - qrSize / 2f, y, null)
            }
            y += qrSize + (if (isA5) 30f else 42f)
        }
        canvas.drawText("Scan with your phone camera", cx, y, smallPaint); y += if (isA5) 22f else 28f
        canvas.drawText("Order online · Home delivery available", cx, y, smallPaint); y += if (isA5) 26f else 34f
        if (storeUrl.isNotBlank()) canvas.drawText(storeUrl.take(60), cx, y, smallPaint)

        doc.finishPage(page)
        val dir = File(context.cacheDir, "shared").apply { mkdirs() }
        val file = File(dir, "Dokanly-Poster-${if (isA5) "A5" else "A4"}.pdf")
        FileOutputStream(file).use { doc.writeTo(it) }
        doc.close()
        return file
    }

    private fun wrapText(text: String, maxChars: Int): List<String> {
        if (text.length <= maxChars) return listOf(text)
        val lines = mutableListOf<String>()
        var current = ""
        for (word in text.split(" ")) {
            if (current.isEmpty()) current = word
            else if (current.length + 1 + word.length <= maxChars) current += " $word"
            else { lines += current; current = word }
        }
        if (current.isNotEmpty()) lines += current
        return lines.take(3)
    }
}
