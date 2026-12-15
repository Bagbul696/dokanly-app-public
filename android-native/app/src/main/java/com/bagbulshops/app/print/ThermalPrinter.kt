package com.bagbulshops.app.print

import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.graphics.Bitmap
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.domain.PrintOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.OutputStream
import java.util.UUID

data class ReceiptLine(
    val name: String,
    val qty: Int,
    val price: Double,
    val mrp: Double? = null,
    val hsn: String? = null
) {
    val amount: Double get() = MoneyFmt.r2(price * qty)
}

data class ReceiptData(
    val shopName: String,
    val shopPhone: String,
    val billNo: Long,
    val dateText: String,
    val customerName: String,
    val lines: List<ReceiptLine>,
    val subtotal: Double,
    val discount: Double,
    val total: Double,
    val paid: Double,
    val due: Double,
    val payMode: String,
    val upiLink: String,
    val billUrl: String,
    val footer: String,
    // v3.5.0 print parity: chosen designs, stamp + review QR, GST lines for the gst80 design.
    val printOptions: PrintOptions = PrintOptions(),
    val stampBitmap: Bitmap? = null,
    val shopGstin: String = "",
    val taxRate: Double = 0.0,
    val cgst: Double = 0.0,
    val sgst: Double = 0.0,
    val taxable: Double = 0.0
) {
    /** MRP total the way the web bill counts it: MRP when it is above the sold price. */
    val mrpTotal: Double
        get() = MoneyFmt.r2(lines.sumOf { (if (it.mrp != null && it.mrp > it.price) it.mrp else it.price) * it.qty })

    val saved: Double get() = maxOf(0.0, MoneyFmt.r2(mrpTotal - total))

    val savedPct: Int get() = if (mrpTotal > 0) (saved / mrpTotal * 100).toInt() else 0
}

sealed class PrintResult {
    data object Done : PrintResult()
    data class Failed(val message: String) : PrintResult()
}

object ThermalPrinter {
    private val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")

    fun pairedPrinters(context: Context): List<BluetoothDevice> {
        val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager ?: return emptyList()
        val adapter = manager.adapter ?: return emptyList()
        return try {
            adapter.bondedDevices?.toList() ?: emptyList()
        } catch (_: SecurityException) {
            emptyList()
        }
    }

    fun isBluetoothOn(context: Context): Boolean {
        val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager ?: return false
        return manager.adapter?.isEnabled == true
    }

    suspend fun print(context: Context, device: BluetoothDevice?, widthMm: Int, receipt: ReceiptData): PrintResult =
        withContext(Dispatchers.IO) {
            if (device == null) return@withContext PrintResult.Failed("No printer selected. Pair your printer in Android Bluetooth settings, then choose it in More → Printer.")
            if (!isBluetoothOn(context)) return@withContext PrintResult.Failed("Bluetooth is off. Turn Bluetooth on and try again.")
            var socket: BluetoothSocket? = null
            try {
                socket = device.createRfcommSocketToServiceRecord(SPP_UUID)
                socket.connect()
                val out = socket.outputStream
                writeReceipt(out, widthMm, receipt)
                out.flush()
                Thread.sleep(400)
                PrintResult.Done
            } catch (e: SecurityException) {
                PrintResult.Failed("Bluetooth permission needed. Allow Bluetooth for Dokanly in Android settings.")
            } catch (e: Exception) {
                PrintResult.Failed("Could not print: ${e.message ?: "printer not reachable"}. Check the printer is on and nearby.")
            } finally {
                try { socket?.close() } catch (_: Exception) { }
            }
        }

    suspend fun testPrint(context: Context, device: BluetoothDevice?, widthMm: Int, shopName: String): PrintResult =
        print(
            context, device, widthMm,
            ReceiptData(
                shopName = shopName.ifBlank { "Dokanly" },
                shopPhone = "",
                billNo = 0,
                dateText = "Test print",
                customerName = "",
                lines = listOf(ReceiptLine("Test item", 1, 1.0)),
                subtotal = 1.0, discount = 0.0, total = 1.0, paid = 1.0, due = 0.0,
                payMode = "cash", upiLink = "", billUrl = "",
                footer = "Printer is working."
            )
        )

    private fun writeReceipt(out: OutputStream, widthMm: Int, r: ReceiptData) {
        val design = r.printOptions.thermalDesign
        // mini58 always prints in the compact 58mm layout.
        val cols = if (design == "mini58" || widthMm < 80) 32 else 48
        val compact = design == "mini58"
        val qrSize = if (cols >= 48) 8 else 6
        fun esc(vararg bytes: Int) = out.write(bytes.map { it.toByte() }.toByteArray())
        fun text(s: String) = out.write(s.toByteArray(Charsets.UTF_8))
        fun line(s: String = "") { text(s.take(cols) + "\n") }
        fun center(s: String) {
            val t = s.take(cols)
            val pad = ((cols - t.length) / 2).coerceAtLeast(0)
            line(" ".repeat(pad) + t)
        }
        fun pair(left: String, right: String) {
            val space = (cols - left.length - right.length).coerceAtLeast(1)
            line(left.take(cols - right.length - 1) + " ".repeat(space) + right)
        }
        esc(0x1B, 0x40) // init
        esc(0x1B, 0x61, 1) // center
        esc(0x1B, 0x45, 1) // bold on
        if (!compact) esc(0x1D, 0x21, 0x11) // double size (skipped on savings/mini to save paper)
        center(r.shopName.uppercase())
        esc(0x1D, 0x21, 0x00)
        esc(0x1B, 0x45, 0)
        if (design == "gst80") center("TAX INVOICE")
        if (r.shopPhone.isNotBlank()) center(r.shopPhone)
        if (design == "gst80" && r.shopGstin.isNotBlank()) center("GSTIN: ${r.shopGstin}")
        line("-".repeat(cols))
        esc(0x1B, 0x61, 0) // left
        if (r.billNo > 0) pair("Bill #${r.billNo}", r.dateText) else center(r.dateText)
        if (r.customerName.isNotBlank()) line("Customer: ${r.customerName}")
        line("-".repeat(cols))
        for (l in r.lines) {
            when (design) {
                "mini58" -> pair("${l.name.take(22)} x${l.qty}", MoneyFmt.indian(l.amount))
                "savings" -> {
                    val mrpNote = if (l.mrp != null && l.mrp > l.price) " (MRP ${MoneyFmt.indian(l.mrp)})" else ""
                    line(l.name + mrpNote)
                    pair("  ${l.qty} x ${MoneyFmt.indian(l.price)}", MoneyFmt.indian(l.amount))
                }
                "gst80" -> {
                    line(l.name)
                    if (!l.hsn.isNullOrBlank()) line("  HSN ${l.hsn}")
                    pair("  ${l.qty} x ${MoneyFmt.indian(l.price)}", MoneyFmt.indian(l.amount))
                }
                else -> {
                    line(l.name)
                    pair("  ${l.qty} x ${MoneyFmt.indian(l.price)}", MoneyFmt.indian(l.amount))
                }
            }
        }
        line("-".repeat(cols))
        if (design == "savings" && r.saved > 0) pair("MRP Total", MoneyFmt.indian(r.mrpTotal))
        pair("Subtotal", MoneyFmt.indian(r.subtotal))
        if (r.discount > 0) pair("Discount", "-" + MoneyFmt.indian(r.discount))
        if (design == "gst80" && r.taxRate > 0) {
            if (r.taxable > 0) pair("Taxable value", MoneyFmt.indian(r.taxable))
            pair("CGST @${trimRate(r.taxRate / 2)}%", MoneyFmt.indian(r.cgst))
            pair("SGST @${trimRate(r.taxRate / 2)}%", MoneyFmt.indian(r.sgst))
        }
        esc(0x1B, 0x45, 1)
        pair("TOTAL", MoneyFmt.indian(r.total))
        esc(0x1B, 0x45, 0)
        pair("Paid (${r.payMode.uppercase()})", MoneyFmt.indian(r.paid))
        if (r.due > 0) {
            esc(0x1B, 0x45, 1)
            pair("DUE (Baki)", MoneyFmt.indian(r.due))
            esc(0x1B, 0x45, 0)
        }
        if (design == "savings" && r.saved > 0) {
            esc(0x1B, 0x45, 1)
            center("YOU SAVED ${MoneyFmt.indian(r.saved)}" + if (r.savedPct > 0) " (${r.savedPct}% OFF)" else "")
            esc(0x1B, 0x45, 0)
        }
        if (design == "gst80" && r.taxRate > 0) center("This is a computer-generated invoice.")
        line("-".repeat(cols))
        // qrpay puts the payment QR first and bigger; other designs keep the usual order.
        val payQrFirst = design == "qrpay"
        fun payQr() {
            if (r.upiLink.isNotBlank() && r.due > 0) {
                esc(0x1B, 0x61, 1)
                center("Scan to pay due")
                printQr(out, r.upiLink, if (payQrFirst) qrSize + 2 else qrSize)
                esc(0x1B, 0x61, 0)
            }
        }
        fun billQr() {
            if (r.billUrl.isNotBlank() && design != "mini58") {
                esc(0x1B, 0x61, 1)
                center("View bill online")
                printQr(out, r.billUrl, qrSize)
                esc(0x1B, 0x61, 0)
            }
        }
        if (payQrFirst) { payQr(); billQr() } else { payQr(); billQr() }
        if (r.printOptions.showReviewQr) {
            esc(0x1B, 0x61, 1)
            center("Rate us on Google")
            printQr(out, r.printOptions.googleReviewLink, qrSize)
            esc(0x1B, 0x61, 0)
        }
        if (r.printOptions.stampOn) {
            esc(0x1B, 0x61, 1)
            printStampRaster(out, r.stampBitmap, cols)
            center("For ${r.shopName}")
            esc(0x1B, 0x61, 0)
        }
        if (r.footer.isNotBlank()) {
            esc(0x1B, 0x61, 1)
            center(r.footer)
            esc(0x1B, 0x61, 0)
        }
        line()
        line()
        esc(0x1D, 0x56, 0x42, 0x00) // partial cut (ignored by printers without cutter)
    }

    private fun trimRate(v: Double): String = if (v % 1.0 == 0.0) v.toLong().toString() else v.toString()

    /**
     * Print the shop stamp as a 1-bit ESC/POS raster (GS v 0). Any problem
     * (no bitmap, odd size, printer rejects it) silently skips the stamp —
     * the bill itself must always print.
     */
    private fun printStampRaster(out: OutputStream, bitmap: Bitmap?, cols: Int) {
        if (bitmap == null) return
        try {
            val maxDots = if (cols >= 48) 576 else 384
            val targetW = minOf(220, maxDots)
            val scale = targetW.toFloat() / bitmap.width.coerceAtLeast(1)
            val targetH = (bitmap.height * scale).toInt().coerceIn(1, 300)
            val scaled = Bitmap.createScaledBitmap(bitmap, targetW, targetH, true)
            val widthBytes = (targetW + 7) / 8
            fun esc(vararg bytes: Int) = out.write(bytes.map { it.toByte() }.toByteArray())
            // GS v 0: raster bit image, normal mode
            esc(0x1D, 0x76, 0x30, 0x00, widthBytes % 256, widthBytes / 256, targetH % 256, targetH / 256)
            val row = ByteArray(widthBytes)
            for (y in 0 until targetH) {
                row.fill(0)
                for (x in 0 until targetW) {
                    val px = scaled.getPixel(x, y)
                    val alpha = (px ushr 24) and 0xFF
                    val rC = (px ushr 16) and 0xFF
                    val gC = (px ushr 8) and 0xFF
                    val bC = px and 0xFF
                    val lum = (rC * 299 + gC * 587 + bC * 114) / 1000
                    if (alpha > 40 && lum < 170) {
                        row[x / 8] = (row[x / 8].toInt() or (0x80 shr (x % 8))).toByte()
                    }
                }
                out.write(row)
            }
            if (scaled !== bitmap) scaled.recycle()
            out.write("\n".toByteArray())
        } catch (_: Exception) {
            // Stamp is optional; never fail the bill for it.
        }
    }

    private fun printQr(out: OutputStream, content: String, moduleSize: Int) {
        val data = content.toByteArray(Charsets.UTF_8)
        fun esc(vararg bytes: Int) = out.write(bytes.map { it.toByte() }.toByteArray())
        // GS ( k : select model, size, error correction, store, print
        esc(0x1D, 0x28, 0x6B, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00)
        esc(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x43, moduleSize)
        esc(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x45, 0x31)
        val len = data.size + 3
        esc(0x1D, 0x28, 0x6B, len % 256, len / 256, 0x31, 0x50, 0x30)
        out.write(data)
        esc(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x51, 0x30)
        out.write("\n".toByteArray())
    }
}
