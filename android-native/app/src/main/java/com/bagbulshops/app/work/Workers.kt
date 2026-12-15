package com.bagbulshops.app.work

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.RingtoneManager
import androidx.core.app.NotificationCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.bagbulshops.app.MainActivity
import com.bagbulshops.app.R
import com.bagbulshops.app.data.api.ApiResult
import com.bagbulshops.app.data.repo.ShopRepository
import com.bagbulshops.app.data.repo.todayKeyIst
import com.bagbulshops.app.domain.EmiMath
import com.bagbulshops.app.domain.MoneyFmt
import kotlinx.coroutines.flow.first
import java.util.concurrent.TimeUnit

object WorkScheduler {
    fun schedule(context: Context) {
        val constraints = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
        val orders = PeriodicWorkRequestBuilder<OrderCheckWorker>(15, TimeUnit.MINUTES)
            .setConstraints(constraints)
            .build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
            "dokanly-order-check", ExistingPeriodicWorkPolicy.KEEP, orders
        )
        val sync = PeriodicWorkRequestBuilder<BillSyncWorker>(30, TimeUnit.MINUTES)
            .setConstraints(constraints)
            .build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
            "dokanly-bill-sync", ExistingPeriodicWorkPolicy.KEEP, sync
        )
        val emi = PeriodicWorkRequestBuilder<EmiReminderWorker>(12, TimeUnit.HOURS)
            .setConstraints(constraints)
            .build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
            "dokanly-emi-reminder", ExistingPeriodicWorkPolicy.KEEP, emi
        )
    }

    fun checkEmiNow(context: Context) {
        val req = OneTimeWorkRequestBuilder<EmiReminderWorker>()
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(context).enqueue(req)
    }

    fun syncNow(context: Context) {
        val req = OneTimeWorkRequestBuilder<BillSyncWorker>()
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(context).enqueue(req)
    }

    fun checkOrdersNow(context: Context) {
        val req = OneTimeWorkRequestBuilder<OrderCheckWorker>()
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(context).enqueue(req)
    }
}

class BillSyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val repo = ShopRepository(applicationContext)
        if (!repo.hasSession()) return Result.success()
        repo.syncPendingBills()
        repo.syncPendingActions()
        return Result.success()
    }
}

class EmiReminderWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val repo = ShopRepository(applicationContext)
        if (!repo.hasSession()) return Result.success()
        if (!repo.sessionStore.notifyEmi.first()) return Result.success()
        val r = repo.emiPlans()
        if (r !is ApiResult.Ok) return Result.success()
        val now = System.currentTimeMillis()
        val today = todayKeyIst()
        val notified = repo.sessionStore.emiNotified.first().toMutableSet()
        var changed = false
        for (plan in r.value.plans) {
            if (plan.status != "active") continue
            if (plan.nextDueAt > now + 24 * 3600_000L) continue
            val key = "${plan.id}:$today"
            if (key in notified) continue
            val monthly = EmiMath.monthly(plan.total, plan.months)
            val daysOverdue = ((startOfTodayMs() - plan.nextDueAt) / 86400_000L).toInt()
            val whenText = when {
                daysOverdue > 0 -> "overdue $daysOverdue day(s)"
                plan.nextDueAt < startOfTodayMs() + 86400_000L -> "due today"
                else -> "due tomorrow"
            }
            notifyEmiDue(applicationContext, plan.id, "${plan.partyName?.ifBlank { null } ?: "Customer"} — ${MoneyFmt.rs(monthly)} $whenText")
            notified += key
            changed = true
        }
        if (changed) {
            // keep only today's keys so the set stays small
            repo.sessionStore.saveEmiNotified(notified.filter { it.endsWith(":$today") }.toSet())
        }
        return Result.success()
    }

    private fun startOfTodayMs(): Long {
        val cal = java.util.Calendar.getInstance()
        cal.set(java.util.Calendar.HOUR_OF_DAY, 0)
        cal.set(java.util.Calendar.MINUTE, 0)
        cal.set(java.util.Calendar.SECOND, 0)
        cal.set(java.util.Calendar.MILLISECOND, 0)
        return cal.timeInMillis
    }

    private fun notifyEmiDue(context: Context, planId: Long, text: String) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channelId = "dokanly_emi"
        if (manager.getNotificationChannel(channelId) == null) {
            val channel = NotificationChannel(channelId, "EMI reminders", NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "EMI instalment due reminders"
            }
            manager.createNotificationChannel(channel)
        }
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pending = PendingIntent.getActivity(
            context, (2000 + planId).toInt(), intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("EMI due")
            .setContentText(text)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .setContentIntent(pending)
            .build()
        try {
            manager.notify((2000 + planId).toInt(), notification)
        } catch (_: SecurityException) {
            // POST_NOTIFICATIONS not granted yet; EMI list still shows overdue plans.
        }
    }
}

class OrderCheckWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        val repo = ShopRepository(applicationContext)
        if (!repo.hasSession()) return Result.success()
        val notify = repo.sessionStore.notifyOrders.first()
        val lastSeen = repo.sessionStore.lastSeenOrderId.first()
        val newest = repo.newestPlacedOrderId(lastSeen)
        if (newest != null) {
            repo.sessionStore.saveLastSeenOrderId(newest)
            val shopId = repo.sessionStore.activeShopId.first()
            if (shopId != 0L) repo.refreshOrders(shopId)
            if (notify) notifyNewOrder(applicationContext)
        }
        return Result.success()
    }

    private fun notifyNewOrder(context: Context) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channelId = "dokanly_orders"
        if (manager.getNotificationChannel(channelId) == null) {
            val channel = NotificationChannel(channelId, "Online orders", NotificationManager.IMPORTANCE_HIGH).apply {
                description = "New online order alerts"
                setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), null)
            }
            manager.createNotificationChannel(channel)
        }
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra("open_orders", true)
        }
        val pending = PendingIntent.getActivity(
            context, 1001, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("New online order")
            .setContentText("A customer just placed an order. Tap to see it.")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pending)
            .setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION))
            .build()
        try {
            manager.notify(1001, notification)
        } catch (_: SecurityException) {
            // POST_NOTIFICATIONS not granted yet; the in-app NEW badge still shows.
        }
    }
}
