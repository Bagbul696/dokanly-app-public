package com.bagbulshops.app.print

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import com.bagbulshops.app.data.api.BASE_URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

/**
 * Shop stamp image for bills. Downloads /img/{id} once and keeps it in the
 * app's private files so bills can be printed offline afterwards.
 * Every failure is silent — a missing stamp must never block a bill.
 */
object StampCache {

    suspend fun load(context: Context, imageId: Long?): Bitmap? {
        if (imageId == null || imageId <= 0) return null
        return withContext(Dispatchers.IO) {
            try {
                val dir = File(context.filesDir, "stamps").apply { mkdirs() }
                val file = File(dir, "$imageId.img")
                if (file.exists() && file.length() > 0) {
                    BitmapFactory.decodeFile(file.absolutePath)?.let { return@withContext it }
                }
                val bytes = download(imageId) ?: return@withContext null
                try {
                    file.writeBytes(bytes)
                } catch (_: Exception) {
                    // Cache write is best-effort; the decoded bitmap still prints.
                }
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
            } catch (_: Exception) {
                null
            }
        }
    }

    private fun download(imageId: Long): ByteArray? {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(BASE_URL + "img/" + imageId).openConnection() as HttpURLConnection).apply {
                connectTimeout = 5000
                readTimeout = 5000
                requestMethod = "GET"
            }
            if (conn.responseCode != 200) return null
            conn.inputStream.use { it.readBytes() }
        } catch (_: Exception) {
            null
        } finally {
            try { conn?.disconnect() } catch (_: Exception) { }
        }
    }
}
