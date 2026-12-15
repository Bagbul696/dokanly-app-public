package com.bagbulshops.app.data.photo

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream

/**
 * Item-photo preparation for upload: decode with bounds, fix rotation,
 * downscale to at most 1200px, put on a white background, and JPEG-compress
 * until the bytes fit the server's 500 KB image limit. Pure sizing helpers
 * are kept separate so unit tests can cover them without Android graphics.
 */
object PhotoUpload {
    const val MAX_DIM = 1200
    const val MAX_BYTES = 450_000 // server cap is 500 KB; stay safely under it
    const val MAX_PHOTOS = 6

    fun sampleSize(width: Int, height: Int, maxDim: Int = MAX_DIM): Int {
        var sample = 1
        var w = width
        var h = height
        while (w / 2 >= maxDim || h / 2 >= maxDim) {
            sample *= 2
            w /= 2
            h /= 2
        }
        return sample
    }

    fun scaledSize(width: Int, height: Int, maxDim: Int = MAX_DIM): Pair<Int, Int> {
        val longest = maxOf(width, height)
        if (longest <= maxDim || longest == 0) return width to height
        val scale = maxDim.toDouble() / longest
        return maxOf(1, (width * scale).toInt()) to maxOf(1, (height * scale).toInt())
    }

    /** Quality steps tried until the JPEG fits [MAX_BYTES]. */
    val QUALITY_STEPS = listOf(82, 72, 62, 52, 42, 32)

    suspend fun compressToDataUrl(context: Context, uri: Uri): String? = withContext(Dispatchers.IO) {
        try {
            val resolver = context.contentResolver
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return@withContext null

            val opts = BitmapFactory.Options().apply {
                inSampleSize = sampleSize(bounds.outWidth, bounds.outHeight)
            }
            var bmp = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opts) }
                ?: return@withContext null

            // Rotation from EXIF (camera photos)
            try {
                val exif = resolver.openInputStream(uri)?.use { ExifInterface(it) }
                val orientation = exif?.getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)
                    ?: ExifInterface.ORIENTATION_NORMAL
                val degrees = when (orientation) {
                    ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                    ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                    ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                    else -> 0f
                }
                if (degrees != 0f) {
                    val m = Matrix().apply { postRotate(degrees) }
                    val rotated = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
                    if (rotated !== bmp) bmp.recycle()
                    bmp = rotated
                }
            } catch (_: Exception) {
                // Rotation is best-effort; an unrotated photo still uploads.
            }

            val (tw, th) = scaledSize(bmp.width, bmp.height)
            if (tw != bmp.width || th != bmp.height) {
                val scaled = Bitmap.createScaledBitmap(bmp, tw, th, true)
                if (scaled !== bmp) bmp.recycle()
                bmp = scaled
            }

            // White background so transparent PNGs do not turn black as JPEG.
            val flat = Bitmap.createBitmap(bmp.width, bmp.height, Bitmap.Config.ARGB_8888)
            Canvas(flat).apply {
                drawColor(Color.WHITE)
                drawBitmap(bmp, 0f, 0f, null)
            }
            if (flat !== bmp) bmp.recycle()

            var bytes: ByteArray? = null
            for (q in QUALITY_STEPS) {
                val out = ByteArrayOutputStream()
                flat.compress(Bitmap.CompressFormat.JPEG, q, out)
                bytes = out.toByteArray()
                if (bytes.size <= MAX_BYTES) break
            }
            flat.recycle()
            val finalBytes = bytes ?: return@withContext null
            if (finalBytes.size > 500_000) return@withContext null
            "data:image/jpeg;base64," + Base64.encodeToString(finalBytes, Base64.NO_WRAP)
        } catch (_: Exception) {
            null
        }
    }
}
