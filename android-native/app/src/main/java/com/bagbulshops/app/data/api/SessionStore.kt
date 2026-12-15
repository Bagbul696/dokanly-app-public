package com.bagbulshops.app.data.api

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

private val Context.dataStore by preferencesDataStore(name = "dokanly_prefs")

/** Stores the Dokanly session cookie encrypted with an AndroidKeyStore AES-GCM key. */
class SessionStore(private val context: Context) {
    private val cookieKey = stringPreferencesKey("session_cookie_enc")
    private val mobileKey = stringPreferencesKey("last_mobile")
    private val shopIdKey = longPreferencesKey("active_shop_id")
    private val lastOrderIdKey = longPreferencesKey("last_seen_order_id")
    private val printerWidthKey = stringPreferencesKey("printer_width")
    private val printerAddrKey = stringPreferencesKey("printer_address")
    private val notifyKey = stringPreferencesKey("notify_orders")
    private val notifyEmiKey = stringPreferencesKey("notify_emi")
    private val emiNotifiedKey = stringSetPreferencesKey("emi_notified")

    val sessionCookie: Flow<String?> = context.dataStore.data.map { prefs ->
        prefs[cookieKey]?.let { decrypt(it) }
    }
    val lastMobile: Flow<String> = context.dataStore.data.map { it[mobileKey] ?: "" }
    val activeShopId: Flow<Long> = context.dataStore.data.map { it[shopIdKey] ?: 0L }
    val lastSeenOrderId: Flow<Long> = context.dataStore.data.map { it[lastOrderIdKey] ?: 0L }
    val printerWidth: Flow<String> = context.dataStore.data.map { it[printerWidthKey] ?: "58" }
    val printerAddress: Flow<String> = context.dataStore.data.map { it[printerAddrKey] ?: "" }
    val notifyOrders: Flow<Boolean> = context.dataStore.data.map { it[notifyKey] != "0" }
    val notifyEmi: Flow<Boolean> = context.dataStore.data.map { it[notifyEmiKey] != "0" }
    val emiNotified: Flow<Set<String>> = context.dataStore.data.map { it[emiNotifiedKey] ?: emptySet() }

    suspend fun currentCookie(): String? = sessionCookie.first()

    suspend fun saveCookie(cookie: String?) {
        context.dataStore.edit { prefs ->
            if (cookie.isNullOrBlank()) prefs.remove(cookieKey) else prefs[cookieKey] = encrypt(cookie)
        }
    }

    suspend fun saveMobile(mobile: String) = context.dataStore.edit { it[mobileKey] = mobile }
    suspend fun saveShopId(id: Long) = context.dataStore.edit { it[shopIdKey] = id }
    suspend fun saveLastSeenOrderId(id: Long) = context.dataStore.edit { it[lastOrderIdKey] = id }
    suspend fun savePrinterWidth(w: String) = context.dataStore.edit { it[printerWidthKey] = w }
    suspend fun savePrinterAddress(a: String) = context.dataStore.edit { it[printerAddrKey] = a }
    suspend fun saveNotifyOrders(on: Boolean) = context.dataStore.edit { it[notifyKey] = if (on) "1" else "0" }
    suspend fun saveNotifyEmi(on: Boolean) = context.dataStore.edit { it[notifyEmiKey] = if (on) "1" else "0" }
    suspend fun saveEmiNotified(keys: Set<String>) = context.dataStore.edit { it[emiNotifiedKey] = keys }

    private fun secretKey(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getEntry(KEY_ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(
            KeyGenParameterSpec.Builder(KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        )
        return gen.generateKey()
    }

    private fun encrypt(plain: String): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, secretKey())
        val iv = cipher.iv
        val ct = cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
        return Base64.encodeToString(iv, Base64.NO_WRAP) + ":" + Base64.encodeToString(ct, Base64.NO_WRAP)
    }

    private fun decrypt(stored: String): String? = try {
        val parts = stored.split(":")
        if (parts.size != 2) null else {
            val iv = Base64.decode(parts[0], Base64.NO_WRAP)
            val ct = Base64.decode(parts[1], Base64.NO_WRAP)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, secretKey(), GCMParameterSpec(128, iv))
            String(cipher.doFinal(ct), Charsets.UTF_8)
        }
    } catch (_: Exception) {
        null
    }

    companion object { private const val KEY_ALIAS = "dokanly_session_key" }
}
