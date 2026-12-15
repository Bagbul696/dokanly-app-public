package com.bagbulshops.app.pay

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.bagbulshops.app.data.api.ApiClient
import com.bagbulshops.app.data.api.ApiResult
import com.bagbulshops.app.data.api.PayAlertRequest
import com.bagbulshops.app.data.api.SessionStore
import com.bagbulshops.app.data.api.apiCall
import com.bagbulshops.app.data.api.checkOk
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.util.concurrent.TimeUnit

/**
 * Sends credit alerts to /api/app/pay/alert with the saved session cookie.
 * Tries immediately; on a network failure the alert is queued in WorkManager
 * and retried when the phone is back online. Non-network rejections (for
 * example no login) are dropped so the queue never spins forever.
 */
object PayAlertPoster {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    /** Fire-and-forget: post now, queue on network failure. */
    fun postOrQueue(context: Context, source: String, sender: String, text: String) {
        val appContext = context.applicationContext
        scope.launch {
            if (!tryPost(appContext, source, sender, text)) {
                enqueue(appContext, source, sender, text)
            }
        }
    }

    /** Suspend version for broadcast receivers using goAsync(). */
    suspend fun postOrQueueNow(context: Context, source: String, sender: String, text: String) {
        val appContext = context.applicationContext
        if (!tryPost(appContext, source, sender, text)) {
            enqueue(appContext, source, sender, text)
        }
    }

    /**
     * Returns true when the alert reached the server (matched or not) or was
     * permanently rejected; false only on a network failure worth retrying.
     */
    suspend fun tryPost(context: Context, source: String, sender: String, text: String): Boolean {
        val sessionStore = SessionStore(context)
        val cookie = sessionStore.currentCookie()
        if (cookie.isNullOrBlank()) return true // not logged in — nothing to match against
        val client = ApiClient(sessionStore)
        client.setCookie(cookie)
        val result = checkOk(
            apiCall { client.api.payAlert(PayAlertRequest(source, sender, text)) },
            { it.ok }, { it.error }
        )
        return when (result) {
            is ApiResult.Ok -> true
            is ApiResult.Err -> !result.network
        }
    }

    fun enqueue(context: Context, source: String, sender: String, text: String) {
        val request = OneTimeWorkRequestBuilder<PayAlertWorker>()
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .setInputData(
                workDataOf(
                    PayAlertWorker.KEY_SOURCE to source,
                    PayAlertWorker.KEY_SENDER to sender,
                    PayAlertWorker.KEY_TEXT to text
                )
            )
            .addTag(PayAlertWorker.TAG)
            .build()
        WorkManager.getInstance(context.applicationContext).enqueue(request)
    }
}

class PayAlertWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val source = inputData.getString(KEY_SOURCE) ?: "notification"
        val sender = inputData.getString(KEY_SENDER) ?: ""
        val text = inputData.getString(KEY_TEXT) ?: return Result.success()
        val delivered = PayAlertPoster.tryPost(applicationContext, source, sender, text)
        return if (delivered) Result.success() else Result.retry()
    }

    companion object {
        const val TAG = "dokanly-pay-alert"
        const val KEY_SOURCE = "source"
        const val KEY_SENDER = "sender"
        const val KEY_TEXT = "text"
    }
}
