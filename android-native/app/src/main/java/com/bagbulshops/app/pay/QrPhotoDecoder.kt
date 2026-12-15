package com.bagbulshops.app.pay

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.MultiFormatReader
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.common.HybridBinarizer
import java.io.File
import java.io.FileOutputStream

/**
 * Decodes a QR code from a shopkeeper's QR photo (gallery or camera) so the
 * UPI ID and name can be filled automatically. Uses ZXing core, already in
 * the app for QR generation.
 */
object QrPhotoDecoder {

    /** Decode the first QR/barcode text in the image at [uri], or null. */
    fun decodeFromUri(context: Context, uri: Uri): String? {
        val bitmap = loadBitmap(context, uri) ?: return null
        return decodeBitmap(bitmap)
    }

    fun decodeBitmap(bitmap: Bitmap): String? {
        val scaled = scaleDown(bitmap, MAX_DIMENSION)
        val pixels = IntArray(scaled.width * scaled.height)
        scaled.getPixels(pixels, 0, scaled.width, 0, 0, scaled.width, scaled.height)
        val source = RGBLuminanceSource(scaled.width, scaled.height, pixels)
        val reader = MultiFormatReader()
        val hints = mapOf(DecodeHintType.TRY_HARDER to true)
        // Normal, then inverted (white-on-black QR prints).
        for (luminance in listOf(source, source.invert())) {
            try {
                val result = reader.decode(BinaryBitmap(HybridBinarizer(luminance)), hints)
                if (!result.text.isNullOrBlank()) return result.text
            } catch (_: Exception) {
                // try next variant
            }
        }
        return null
    }

    private fun loadBitmap(context: Context, uri: Uri): Bitmap? {
        return try {
            val resolver = context.contentResolver
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
            var sample = 1
            while (bounds.outWidth / sample > MAX_DIMENSION * 2 || bounds.outHeight / sample > MAX_DIMENSION * 2) {
                sample *= 2
            }
            val opts = BitmapFactory.Options().apply { inSampleSize = sample }
            resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opts) }
        } catch (_: Exception) {
            null
        }
    }

    private fun scaleDown(bitmap: Bitmap, maxDim: Int): Bitmap {
        val maxSide = maxOf(bitmap.width, bitmap.height)
        if (maxSide <= maxDim) return bitmap
        val ratio = maxDim.toFloat() / maxSide
        val w = (bitmap.width * ratio).toInt().coerceAtLeast(1)
        val h = (bitmap.height * ratio).toInt().coerceAtLeast(1)
        return Bitmap.createScaledBitmap(bitmap, w, h, true)
    }

    /** Temp file for the camera capture, inside the FileProvider cache path. */
    fun newCaptureFile(context: Context): File {
        val dir = File(context.cacheDir, "shared").apply { mkdirs() }
        return File(dir, "qr-capture.jpg").apply {
            FileOutputStream(this).use { /* create empty file for the camera app */ }
        }
    }

    private const val MAX_DIMENSION = 1600
}
