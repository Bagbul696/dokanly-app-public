package com.bagbulshops.app.data.api

import com.jakewharton.retrofit2.converter.kotlinx.serialization.asConverterFactory
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.serialization.json.Json
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import retrofit2.HttpException
import retrofit2.Retrofit
import java.io.IOException
import java.util.concurrent.TimeUnit

const val BASE_URL = "https://dokanlyapp.pages.dev/"
const val SESSION_COOKIE_NAME = "__Host-bps"

sealed class ApiResult<out T> {
    data class Ok<T>(val value: T) : ApiResult<T>()
    data class Err(val message: String, val code: Int = 0, val network: Boolean = false) : ApiResult<Nothing>()
}

val dokanlyJson = Json {
    ignoreUnknownKeys = true
    coerceInputValues = true
    encodeDefaults = false
    explicitNulls = false
}

class ApiClient(private val sessionStore: SessionStore) {
    @Volatile private var cookie: String? = null
    private val scope = CoroutineScope(Dispatchers.IO)

    init {
        scope.launch { cookie = sessionStore.currentCookie() }
    }

    fun setCookie(value: String?) {
        cookie = value
        scope.launch { sessionStore.saveCookie(value) }
    }

    fun currentCookie(): String? = cookie

    private val cookieInterceptor = Interceptor { chain ->
        val builder = chain.request().newBuilder()
            .header("Origin", "https://dokanlyapp.pages.dev")
            .header("X-Dokanly-App", "android-native/3.4.0")
        cookie?.takeIf { it.isNotBlank() }?.let { builder.header("Cookie", it) }
        val response = chain.proceed(builder.build())
        val setCookie = response.header("Set-Cookie")
        if (setCookie != null && setCookie.startsWith("$SESSION_COOKIE_NAME=")) {
            val pair = setCookie.substringBefore(";")
            val value = pair.substringAfter("=", "")
            setCookie(if (value.isBlank()) null else pair)
        }
        response
    }

    val api: DokanlyApi by lazy {
        val client = OkHttpClient.Builder()
            .addInterceptor(cookieInterceptor)
            .connectTimeout(20, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            .writeTimeout(30, TimeUnit.SECONDS)
            .build()
        Retrofit.Builder()
            .baseUrl(BASE_URL)
            .client(client)
            .addConverterFactory(dokanlyJson.asConverterFactory("application/json".toMediaType()))
            .build()
            .create(DokanlyApi::class.java)
    }
}

suspend fun <T> apiCall(block: suspend () -> T): ApiResult<T> = try {
    ApiResult.Ok(block())
} catch (e: HttpException) {
    val body = try { e.response()?.errorBody()?.string() } catch (_: Exception) { null }
    val msg = parseError(body) ?: when (e.code()) {
        401 -> "Please log in"
        403 -> "This account is blocked"
        404 -> "Not found"
        429 -> "Too many tries. Wait a little and try again."
        else -> "Server error (${e.code()}). Try again."
    }
    ApiResult.Err(msg, e.code())
} catch (e: IOException) {
    ApiResult.Err("No internet connection. Check your network and try again.", 0, network = true)
} catch (e: Exception) {
    ApiResult.Err(e.message ?: "Something went wrong. Try again.")
}

private fun parseError(body: String?): String? {
    if (body.isNullOrBlank()) return null
    return try {
        val obj = dokanlyJson.parseToJsonElement(body) as? kotlinx.serialization.json.JsonObject
        (obj?.get("error") as? kotlinx.serialization.json.JsonPrimitive)?.content
    } catch (_: Exception) {
        null
    }
}

/** Server {ok:false,error} bodies arrive with 200 only for OkResponse-style DTOs; normalize here. */
fun <T> checkOk(result: ApiResult<T>, okOf: (T) -> Boolean, errOf: (T) -> String?): ApiResult<T> = when (result) {
    is ApiResult.Err -> result
    is ApiResult.Ok -> if (okOf(result.value)) result else ApiResult.Err(errOf(result.value) ?: "Request failed. Try again.")
}
