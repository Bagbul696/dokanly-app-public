package com.bagbulshops.app.ui.screens

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.HourglassEmpty
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Text
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.bagbulshops.app.data.api.BASE_URL
import com.bagbulshops.app.data.api.MeResponse
import com.bagbulshops.app.data.api.settingFlag
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.domain.PayFmt
import com.bagbulshops.app.pay.QrPhotoDecoder
import com.bagbulshops.app.ui.PayViewModel
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.DividerLine
import com.bagbulshops.app.ui.components.EmptyState
import com.bagbulshops.app.ui.components.InfoRow
import com.bagbulshops.app.ui.components.LoadingBox
import com.bagbulshops.app.ui.components.Pill
import com.bagbulshops.app.ui.components.PrimaryButton
import com.bagbulshops.app.ui.components.SecondaryButton
import com.bagbulshops.app.ui.components.SectionTitle
import com.bagbulshops.app.ui.components.fmtDateTime
import com.bagbulshops.app.ui.findActivity
import com.bagbulshops.app.ui.theme.DokanlyColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// ---------------------------------------------------------------------------
// Collect UPI payment
// ---------------------------------------------------------------------------

@Composable
fun CollectPaymentScreen(
    state: PayViewModel.CollectState,
    title: String,
    subtitle: String,
    fallbackUpiLink: String = "",
    fallbackAmount: Double = 0.0,
    tickClock: Boolean = true,
    onBack: () -> Unit,
    onConfirmManual: () -> Unit,
    onCancel: () -> Unit,
    onRetry: () -> Unit,
    onPrintBill: () -> Unit,
    onDone: () -> Unit,
    onMessage: (String) -> Unit
) {
    val context = LocalContext.current
    var confirmManual by remember { mutableStateOf(false) }
    var confirmCancel by remember { mutableStateOf(false) }
    var nowMs by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(tickClock, state.status, state.attemptId) {
        if (tickClock && state.isWaiting) {
            while (true) {
                nowMs = System.currentTimeMillis()
                delay(1000)
            }
        }
    }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar(title, subtitle, onBack)
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
            when {
                state.loading -> LoadingBox("Making payment QR…")
                state.error != null && state.attemptId == 0L -> {
                    AppCard {
                        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                            Text("Could not start payment", style = MaterialTheme.typography.titleMedium, color = DokanlyColors.Red)
                            Spacer(Modifier.height(6.dp))
                            Text(state.error, color = DokanlyColors.Muted, textAlign = TextAlign.Center)
                            if (fallbackUpiLink.isNotBlank()) {
                                Spacer(Modifier.height(14.dp))
                                Text("Customer can still pay on this QR:", fontWeight = FontWeight.Bold)
                                Spacer(Modifier.height(8.dp))
                                QrImage(fallbackUpiLink, 200)
                                Spacer(Modifier.height(6.dp))
                                Text(MoneyFmt.rsExact(fallbackAmount), fontWeight = FontWeight.Bold, fontSize = 20.sp, color = DokanlyColors.Maroon)
                                Text(
                                    "After payment, confirm it manually from the bill or order.",
                                    color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, textAlign = TextAlign.Center
                                )
                            }
                        }
                    }
                    Spacer(Modifier.height(14.dp))
                    PrimaryButton(text = "Try again", onClick = onRetry, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(10.dp))
                    SecondaryButton(text = "Back", onClick = onBack, modifier = Modifier.fillMaxWidth())
                }
                state.isPaid -> {
                    AppCard {
                        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                            Icon(Icons.Filled.CheckCircle, contentDescription = null, tint = DokanlyColors.Green, modifier = Modifier.size(64.dp))
                            Spacer(Modifier.height(8.dp))
                            Text("Payment Successful ✓", style = MaterialTheme.typography.titleLarge, color = DokanlyColors.Green)
                            Spacer(Modifier.height(6.dp))
                            Text(MoneyFmt.rsExact(state.amountPay), fontSize = 30.sp, fontWeight = FontWeight.Bold, color = DokanlyColors.Ink)
                            if (state.amountBase > 0 && MoneyFmt.r2(state.amountBase) != MoneyFmt.r2(state.amountPay)) {
                                Text("Bill amount ${MoneyFmt.rsExact(state.amountBase)}", color = DokanlyColors.Muted)
                            }
                            Spacer(Modifier.height(8.dp))
                            Pill(PayFmt.providerLabel(state.provider), DokanlyColors.GreenSoft, DokanlyColors.Green)
                            if (!state.utr.isNullOrBlank()) {
                                Spacer(Modifier.height(10.dp))
                                InfoRow("UTR / Reference", state.utr)
                            }
                        }
                    }
                    Spacer(Modifier.height(14.dp))
                    if (state.billId != null) {
                        PrimaryButton(text = "Print bill", onClick = onPrintBill, modifier = Modifier.fillMaxWidth())
                        Spacer(Modifier.height(10.dp))
                        SecondaryButton(text = "Done", onClick = onDone, modifier = Modifier.fillMaxWidth())
                    } else {
                        PrimaryButton(text = "Done", onClick = onDone, modifier = Modifier.fillMaxWidth())
                    }
                }
                state.status == "expired" || state.status == "failed" || state.status == "cancelled" -> {
                    AppCard {
                        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                            Icon(Icons.Filled.HourglassEmpty, contentDescription = null, tint = DokanlyColors.Orange, modifier = Modifier.size(52.dp))
                            Spacer(Modifier.height(8.dp))
                            Text(
                                when (state.status) {
                                    "expired" -> "Time over"
                                    "cancelled" -> "Payment cancelled"
                                    else -> "Payment failed"
                                },
                                style = MaterialTheme.typography.titleLarge, color = DokanlyColors.Orange
                            )
                            Spacer(Modifier.height(6.dp))
                            Text(
                                state.error ?: when (state.status) {
                                    "expired" -> "Payment did not come in time. Make a new QR and ask the customer to pay again."
                                    "cancelled" -> "This payment request was cancelled. Make a new QR when the customer is ready."
                                    else -> "Something went wrong with this payment. Make a new QR and try again."
                                },
                                color = DokanlyColors.Muted, textAlign = TextAlign.Center
                            )
                        }
                    }
                    Spacer(Modifier.height(14.dp))
                    PrimaryButton(text = "Try again — new QR", onClick = onRetry, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(10.dp))
                    SecondaryButton(text = "Back", onClick = onBack, modifier = Modifier.fillMaxWidth())
                }
                else -> {
                    // Waiting for payment
                    val secondsLeft = if (state.expiresAt > 0) (state.expiresAt - nowMs) / 1000 else -1L
                    AppCard {
                        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                            Text("Customer pays", color = DokanlyColors.Muted, style = MaterialTheme.typography.labelLarge)
                            Spacer(Modifier.height(4.dp))
                            Text(MoneyFmt.rsExact(state.amountPay), fontSize = 36.sp, fontWeight = FontWeight.Bold, color = DokanlyColors.Maroon)
                            if (state.amountBase > 0 && MoneyFmt.r2(state.amountBase) != MoneyFmt.r2(state.amountPay)) {
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    "Bill amount ${MoneyFmt.rsExact(state.amountBase)} — customer must pay the exact amount above so it matches automatically.",
                                    color = DokanlyColors.Orange, style = MaterialTheme.typography.bodySmall,
                                    fontWeight = FontWeight.Bold, textAlign = TextAlign.Center
                                )
                            }
                            Spacer(Modifier.height(8.dp))
                            Pill(PayFmt.providerLabel(state.provider), DokanlyColors.MaroonSoft, DokanlyColors.Maroon)
                            Spacer(Modifier.height(14.dp))
                            if (state.upiLink.isNotBlank()) {
                                QrImage(state.upiLink, 220)
                                Spacer(Modifier.height(8.dp))
                                Text("Customer scans this QR with any UPI app", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            } else if (state.redirectUrl.isNotBlank()) {
                                Text(
                                    "Tap “Open payment page” below and give the phone to the customer to pay.",
                                    color = DokanlyColors.Muted, textAlign = TextAlign.Center
                                )
                            }
                            Spacer(Modifier.height(14.dp))
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                CircularProgressIndicator(color = DokanlyColors.Maroon, modifier = Modifier.size(20.dp), strokeWidth = 2.5.dp)
                                Spacer(Modifier.width(10.dp))
                                Text("Waiting for payment…", fontWeight = FontWeight.Bold)
                            }
                            if (secondsLeft >= 0) {
                                Spacer(Modifier.height(4.dp))
                                Text("QR valid for ${PayFmt.countdownText(secondsLeft)}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            }
                            if (state.error != null) {
                                Spacer(Modifier.height(8.dp))
                                Text(state.error, color = DokanlyColors.Red, style = MaterialTheme.typography.bodySmall, textAlign = TextAlign.Center)
                            }
                        }
                    }
                    Spacer(Modifier.height(14.dp))
                    if (state.upiLink.isNotBlank()) {
                        PrimaryButton(
                            text = "Pay with UPI Apps",
                            onClick = {
                                try {
                                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(state.upiLink)))
                                } catch (_: ActivityNotFoundException) {
                                    onMessage("No UPI app found on this phone. Ask the customer to scan the QR.")
                                } catch (_: Exception) {
                                    onMessage("Could not open UPI apps. Ask the customer to scan the QR.")
                                }
                            },
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(Modifier.height(10.dp))
                    }
                    if (state.redirectUrl.isNotBlank()) {
                        PrimaryButton(
                            text = "Open payment page",
                            onClick = {
                                try {
                                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(state.redirectUrl)))
                                } catch (_: Exception) {
                                    onMessage("Could not open the payment page.")
                                }
                            },
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(Modifier.height(10.dp))
                    }
                    SecondaryButton(
                        text = if (state.busy) "Confirming…" else "Payment received (confirm manually)",
                        enabled = !state.busy,
                        onClick = { confirmManual = true },
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(10.dp))
                    SecondaryButton(
                        text = "Cancel payment",
                        enabled = !state.busy,
                        onClick = { confirmCancel = true },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }

    if (confirmManual) {
        AlertDialog(
            onDismissRequest = { confirmManual = false },
            title = { Text("Payment received?") },
            text = { Text("Confirm only if the customer has paid ${MoneyFmt.rsExact(state.amountPay)}. The bill/order will be marked paid.") },
            confirmButton = {
                PrimaryButton(text = "Yes, payment received", onClick = { confirmManual = false; onConfirmManual() })
            },
            dismissButton = {
                SecondaryButton(text = "Not yet", onClick = { confirmManual = false })
            }
        )
    }
    if (confirmCancel) {
        AlertDialog(
            onDismissRequest = { confirmCancel = false },
            title = { Text("Cancel this payment?") },
            text = { Text("The QR will stop working. You can make a new QR anytime.") },
            confirmButton = {
                PrimaryButton(text = "Yes, cancel", onClick = { confirmCancel = false; onCancel() })
            },
            dismissButton = {
                SecondaryButton(text = "Keep waiting", onClick = { confirmCancel = false })
            }
        )
    }
}

// ---------------------------------------------------------------------------
// Payments history
// ---------------------------------------------------------------------------

@Composable
fun PayStatusPill(status: String) {
    val (bg, fg) = when (status.lowercase()) {
        "paid" -> DokanlyColors.GreenSoft to DokanlyColors.Green
        "waiting" -> DokanlyColors.GoldSoft to Color(0xFF92400E)
        "expired" -> Color(0xFFEEF2F7) to DokanlyColors.Muted
        "failed", "cancelled", "canceled" -> DokanlyColors.RedSoft to DokanlyColors.Red
        else -> DokanlyColors.MaroonSoft to DokanlyColors.Maroon
    }
    Pill(PayFmt.statusLabel(status), bg, fg)
}

@Composable
fun PaymentsHistoryScreen(
    state: PayViewModel.AttemptsState,
    onRetry: () -> Unit,
    onConfirm: (Long) -> Unit,
    onCancel: (Long) -> Unit,
    onBack: () -> Unit,
    receiver: String = "bharatpe"
) {
    var confirmId by remember { mutableStateOf<Long?>(null) }
    var cancelId by remember { mutableStateOf<Long?>(null) }
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        Row(Modifier.fillMaxWidth().padding(end = 6.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f)) { ScreenTopBar("UPI Payments", "Collected payments — waiting, paid and old", onBack) }
            IconButton(onClick = onRetry) { Icon(Icons.Filled.Refresh, contentDescription = "Refresh") }
        }
        if (receiver.equals("fampay", ignoreCase = true)) {
            Column(Modifier.padding(horizontal = 14.dp)) {
                FamPayCounterCard(state.monthInflow, state.famFee)
                Spacer(Modifier.height(10.dp))
            }
        }
        when {
            state.loading && state.attempts.isEmpty() -> LoadingBox("Loading payments…")
            state.error != null && state.attempts.isEmpty() -> AppCard(Modifier.padding(14.dp)) {
                EmptyState("Could not load", state.error)
            }
            state.attempts.isEmpty() -> AppCard(Modifier.padding(14.dp)) {
                EmptyState(
                    "No UPI payments yet",
                    "Open a bill or order and tap “Collect UPI payment”. Payments will appear here."
                )
            }
            else -> LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(state.attempts, key = { it.id }) { attempt ->
                    AppCard {
                        Column {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(PayFmt.kindLabel(attempt.kind, attempt.refLabel), fontWeight = FontWeight.Bold)
                                    Text(fmtDateTime(attempt.createdAt), color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                }
                                Column(horizontalAlignment = Alignment.End) {
                                    Text(MoneyFmt.rsExact(attempt.amountPay), fontWeight = FontWeight.Bold, fontSize = 17.sp, color = DokanlyColors.Maroon)
                                    if (attempt.amountBase > 0 && MoneyFmt.r2(attempt.amountBase) != MoneyFmt.r2(attempt.amountPay)) {
                                        Text("Bill ${MoneyFmt.rsExact(attempt.amountBase)}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                    }
                                }
                            }
                            Spacer(Modifier.height(8.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                PayStatusPill(attempt.status)
                                Pill(PayFmt.providerLabel(attempt.provider), DokanlyColors.MaroonSoft, DokanlyColors.Maroon)
                                if (attempt.status.equals("paid", ignoreCase = true) && attempt.paidAt > 0) {
                                    Text(fmtDateTime(attempt.paidAt), color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                }
                            }
                            if (!attempt.utr.isNullOrBlank()) {
                                Spacer(Modifier.height(6.dp))
                                Text("UTR: ${attempt.utr}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            }
                            if (attempt.status.equals("waiting", ignoreCase = true)) {
                                Spacer(Modifier.height(10.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    PrimaryButton(
                                        text = if (state.busyId == attempt.id) "Working…" else "Payment received",
                                        enabled = state.busyId == 0L,
                                        onClick = { confirmId = attempt.id },
                                        modifier = Modifier.weight(1f)
                                    )
                                    SecondaryButton(
                                        text = "Cancel",
                                        enabled = state.busyId == 0L,
                                        onClick = { cancelId = attempt.id },
                                        modifier = Modifier.weight(1f)
                                    )
                                }
                            }
                        }
                    }
                }
                item { Spacer(Modifier.height(20.dp)) }
            }
        }
    }

    confirmId?.let { id ->
        val attempt = state.attempts.firstOrNull { it.id == id }
        AlertDialog(
            onDismissRequest = { confirmId = null },
            title = { Text("Payment received?") },
            text = { Text("Confirm only if the customer has paid ${MoneyFmt.rsExact(attempt?.amountPay ?: 0.0)}. The bill/order will be marked paid.") },
            confirmButton = {
                PrimaryButton(text = "Yes, payment received", onClick = { confirmId = null; onConfirm(id) })
            },
            dismissButton = {
                SecondaryButton(text = "Not yet", onClick = { confirmId = null })
            }
        )
    }
    cancelId?.let { id ->
        AlertDialog(
            onDismissRequest = { cancelId = null },
            title = { Text("Cancel this payment?") },
            text = { Text("The QR will stop working. You can make a new QR anytime.") },
            confirmButton = {
                PrimaryButton(text = "Yes, cancel", onClick = { cancelId = null; onCancel(id) })
            },
            dismissButton = {
                SecondaryButton(text = "Keep waiting", onClick = { cancelId = null })
            }
        )
    }
}

// ---------------------------------------------------------------------------
// Payment Gateway settings (used inside SettingsScreen)
// ---------------------------------------------------------------------------

class GatewayFormState(me: MeResponse?) {
    var method by mutableStateOf("manual")
    var receiver by mutableStateOf("bharatpe")
    var autoLimit by mutableStateOf("")
    var ppClientId by mutableStateOf("")
    var ppClientVersion by mutableStateOf("")
    var ppClientSecret by mutableStateOf("")
    var ppWhUser by mutableStateOf("")
    var ppWhPass by mutableStateOf("")
    var ppEnv by mutableStateOf("prod")
    var ptMid by mutableStateOf("")
    var ptKey by mutableStateOf("")
    var ptEnv by mutableStateOf("prod")
    var ppSecretSet by mutableStateOf(false)
    var ppWhPassSet by mutableStateOf(false)
    var ptKeySet by mutableStateOf(false)
    var alertTokenSet by mutableStateOf(false)

    init {
        if (me != null) loadFrom(me)
    }

    fun loadFrom(me: MeResponse) {
        method = me.setting("pay_method").ifBlank { "manual" }
        receiver = me.setting("pay_receiver").ifBlank { "bharatpe" }
        autoLimit = me.setting("pay_auto_limit")
        ppClientId = me.setting("pp_client_id")
        ppClientVersion = me.setting("pp_client_version")
        ppWhUser = me.setting("pp_wh_user")
        ppEnv = me.setting("pp_env").ifBlank { "prod" }
        ptMid = me.setting("pt_mid")
        ptEnv = me.setting("pt_env").ifBlank { "prod" }
        ppSecretSet = me.settingFlag("pp_client_secret_set")
        ppWhPassSet = me.settingFlag("pp_wh_pass_set")
        ptKeySet = me.settingFlag("pt_key_set")
        alertTokenSet = me.settingFlag("pay_alert_token_set")
    }

    fun validate(upiId: String): String? {
        if (upiId.isNotBlank() && !PayFmt.isValidUpiId(upiId)) {
            return "UPI ID looks wrong — it should look like yourshop@upi"
        }
        val limit = autoLimit.trim()
        if (limit.isNotEmpty()) {
            val parsed = MoneyFmt.parse(limit)
            if (parsed == null || parsed < 0) return "Auto-approve limit must be a number (0 = no limit)"
        }
        return when (method) {
            "freeqr" -> if (upiId.isBlank()) "Add your UPI ID in Shop settings above — Free QR needs it" else null
            "phonepe" -> when {
                ppClientId.isBlank() -> "PhonePe Client ID is needed"
                ppClientVersion.isBlank() -> "PhonePe Client Version is needed"
                !ppSecretSet && ppClientSecret.isBlank() -> "PhonePe Client Secret is needed"
                else -> null
            }
            "paytm" -> when {
                ptMid.isBlank() -> "Paytm Merchant ID (MID) is needed"
                !ptKeySet && ptKey.isBlank() -> "Paytm Merchant Key is needed"
                else -> null
            }
            else -> null
        }
    }

    fun toSettingsMap(): Map<String, String> {
        val map = mutableMapOf(
            "pay_method" to method,
            "pay_receiver" to receiver,
            "pay_auto_limit" to autoLimit.trim().let { raw ->
                if (raw.isEmpty()) "0" else {
                    val parsed = MoneyFmt.parse(raw) ?: 0.0
                    if (parsed % 1.0 == 0.0) parsed.toLong().toString() else MoneyFmt.r2(parsed).toString()
                }
            },
            "pp_client_id" to ppClientId.trim(),
            "pp_client_version" to ppClientVersion.trim(),
            "pp_wh_user" to ppWhUser.trim(),
            "pp_env" to ppEnv,
            "pt_mid" to ptMid.trim(),
            "pt_env" to ptEnv
        )
        // Secrets: blank means "keep the saved one" — only send when typed.
        if (ppClientSecret.isNotBlank()) map["pp_client_secret"] = ppClientSecret.trim()
        if (ppWhPass.isNotBlank()) map["pp_wh_pass"] = ppWhPass.trim()
        if (ptKey.isNotBlank()) map["pt_key"] = ptKey.trim()
        return map
    }
}

@Composable
fun rememberGatewayFormState(me: MeResponse?): GatewayFormState {
    val state = remember { GatewayFormState(me) }
    var loaded by remember { mutableStateOf(me != null) }
    LaunchedEffect(me) {
        if (me != null && !loaded) {
            state.loadFrom(me)
            loaded = true
        }
    }
    return state
}

@Composable
private fun MethodRow(title: String, desc: String, selected: Boolean, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(if (selected) DokanlyColors.MaroonSoft else Color.Transparent)
            .border(1.dp, if (selected) DokanlyColors.Maroon else DokanlyColors.Border, RoundedCornerShape(12.dp))
            .clickable { onClick() }
            .padding(horizontal = 8.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        RadioButton(
            selected = selected,
            onClick = onClick,
            colors = RadioButtonDefaults.colors(selectedColor = DokanlyColors.Maroon)
        )
        Column(Modifier.weight(1f)) {
            Text(title, fontWeight = FontWeight.Bold)
            Text(desc, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
private fun CopyRow(label: String, value: String, onCopy: () -> Unit) {
    Column {
        Text(label, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall)
        Spacer(Modifier.height(4.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(value, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
            Spacer(Modifier.width(8.dp))
            OutlinedButton(onClick = onCopy, modifier = Modifier.heightIn(min = 44.dp), shape = RoundedCornerShape(10.dp)) {
                Text("Copy", fontWeight = FontWeight.Bold, color = DokanlyColors.Maroon)
            }
        }
    }
}

private fun isListenerEnabled(context: Context): Boolean = try {
    NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)
} catch (_: Exception) {
    false
}

private fun isSmsGranted(context: Context): Boolean = try {
    ContextCompat.checkSelfPermission(context, Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED
} catch (_: Exception) {
    false
}

private fun copyText(context: Context, label: String, text: String) {
    try {
        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
        cm?.setPrimaryClip(ClipData.newPlainText(label, text))
    } catch (_: Exception) {
        // Clipboard unavailable; the text stays visible to copy by hand.
    }
}

@Composable
fun FamPayCounterCard(monthInflow: Double, famFee: Double) {
    val level = PayFmt.famWarningLevel(monthInflow)
    val warning = PayFmt.famWarningText(monthInflow, famFee)
    AppCard {
        Column {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("FamPay this month", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Pill(
                    when (level) {
                        3 -> "Switch now"
                        2 -> "Fee applies"
                        1 -> "Fee soon"
                        else -> "Free"
                    },
                    when (level) {
                        3 -> DokanlyColors.RedSoft
                        2 -> DokanlyColors.OrangeSoft
                        1 -> DokanlyColors.GoldSoft
                        else -> DokanlyColors.GreenSoft
                    },
                    when (level) {
                        3 -> DokanlyColors.Red
                        2 -> DokanlyColors.Orange
                        1 -> Color(0xFF92400E)
                        else -> DokanlyColors.Green
                    }
                )
            }
            Spacer(Modifier.height(6.dp))
            InfoRow("Received this month", MoneyFmt.rs(monthInflow))
            if (level >= 2) {
                InfoRow("FamPay fee (estimate)", MoneyFmt.rs(famFee), DokanlyColors.Orange)
            }
            if (warning != null) {
                Spacer(Modifier.height(6.dp))
                Text(
                    warning,
                    color = if (level >= 3) DokanlyColors.Red else DokanlyColors.Orange,
                    fontWeight = FontWeight.Bold,
                    style = MaterialTheme.typography.bodySmall
                )
            }
            Spacer(Modifier.height(4.dp))
            Text(
                "FamPay is free till ₹5,000/month, then ₹39 + ₹10 per ₹5,000 slab, with a ₹10,000 wallet limit. BharatPe and bank UPI are free with no limit.",
                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
            )
        }
    }
}

@Composable
fun GatewaySettingsSection(
    state: GatewayFormState,
    shopSlug: String,
    onPayTest: (String, (String) -> Unit) -> Unit,
    onGenerateAlertToken: ((String?, String?) -> Unit) -> Unit,
    onPasteAlert: (String, (String) -> Unit) -> Unit,
    onMessage: (String) -> Unit,
    monthInflow: Double = 0.0,
    famFee: Double = 0.0,
    gmailLastAt: Long = 0,
    gmailLastStatus: String = "",
    testState: PayViewModel.TestState = PayViewModel.TestState(),
    onFreeqrTest: () -> Unit = {},
    onUpiScanned: (String, String) -> Unit = { _, _ -> }
) {
    val context = LocalContext.current
    SectionTitle("Payment Gateway")
    AppCard {
        Column {
            Text("How UPI payments confirm", fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(4.dp))
            Text(
                "Choose how Dokanly knows a UPI payment has come. Free QR, PhonePe and Paytm confirm automatically.",
                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
            )
            Spacer(Modifier.height(12.dp))
            MethodRow(
                "Manual UPI + UTR",
                "Customer pays on your QR and shares the UTR. You check and approve.",
                state.method == "manual"
            ) { state.method = "manual" }
            Spacer(Modifier.height(8.dp))
            MethodRow(
                "Free QR Auto-Verify",
                "QR with exact amount. Payment matches automatically from bank alerts on this phone. No gateway fees.",
                state.method == "freeqr"
            ) { state.method = "freeqr" }
            Spacer(Modifier.height(8.dp))
            MethodRow(
                "PhonePe",
                "PhonePe Payment Gateway. Payment confirms automatically from PhonePe.",
                state.method == "phonepe"
            ) { state.method = "phonepe" }
            Spacer(Modifier.height(8.dp))
            MethodRow(
                "Paytm",
                "Paytm Payment Gateway. Payment confirms automatically from Paytm.",
                state.method == "paytm"
            ) { state.method = "paytm" }
            Spacer(Modifier.height(14.dp))
            OutlinedTextField(
                value = state.autoLimit,
                onValueChange = { state.autoLimit = it.filter { c -> c.isDigit() || c == '.' }.take(12) },
                label = { Text("Auto-approve limit (₹)") },
                placeholder = { Text("0") },
                supportingText = { Text("Payments up to this amount confirm automatically. 0 = no limit.") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(6.dp))
            Text(
                "UPI ID is in Shop settings above — Free QR and Manual use it.",
                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
            )
        }
    }

    if (state.method == "manual" || state.method == "freeqr") {
        Spacer(Modifier.height(12.dp))
        ReceivingAccountCard(state, monthInflow, famFee, onUpiScanned, onMessage)
    }

    Spacer(Modifier.height(12.dp))
    AppCard {
        Column {
            Text("What receiving costs", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(6.dp))
            InfoRow("BharatPe UPI QR", "₹0 fee", DokanlyColors.Green)
            InfoRow("Bank Merchant UPI", "₹0 fee", DokanlyColors.Green)
            InfoRow("FamPay", "Free till ₹5,000/mo, then slab fee", DokanlyColors.Orange)
            InfoRow("PhonePe / Paytm", "₹23.48 per ₹1,000")
            Spacer(Modifier.height(4.dp))
            Text(
                "FamPay fee: ₹39 at ₹5,000–₹10,000/month, +₹10 per extra ₹5,000 slab (FamPay app charges, can change). PhonePe/Paytm: 1.99% + GST.",
                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
            )
        }
    }

    when (state.method) {
        "freeqr" -> {
            Spacer(Modifier.height(12.dp))
            AlertSetupCard(state, shopSlug, gmailLastAt, gmailLastStatus, onGenerateAlertToken, onPasteAlert, onMessage, testState, onFreeqrTest)
        }
        "phonepe" -> {
            Spacer(Modifier.height(12.dp))
            AppCard {
                Column {
                    Text("PhonePe settings", style = MaterialTheme.typography.titleMedium)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "Copy these from your PhonePe Business dashboard. Save settings first, then test.",
                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                    )
                    Spacer(Modifier.height(12.dp))
                    OutlinedTextField(
                        value = state.ppClientId, onValueChange = { state.ppClientId = it },
                        label = { Text("PhonePe Client ID") }, singleLine = true, modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = state.ppClientVersion, onValueChange = { state.ppClientVersion = it },
                        label = { Text("PhonePe Client Version") }, singleLine = true, modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = state.ppClientSecret, onValueChange = { state.ppClientSecret = it },
                        label = { Text("PhonePe Client Secret") },
                        placeholder = { Text(if (state.ppSecretSet) "Saved ✓ — blank keeps old" else "") },
                        supportingText = { if (state.ppSecretSet) Text("A secret is saved. Type a new one only to change it.") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = state.ppWhUser, onValueChange = { state.ppWhUser = it },
                        label = { Text("Webhook username") }, singleLine = true, modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = state.ppWhPass, onValueChange = { state.ppWhPass = it },
                        label = { Text("Webhook password") },
                        placeholder = { Text(if (state.ppWhPassSet) "Saved ✓ — blank keeps old" else "") },
                        supportingText = { if (state.ppWhPassSet) Text("A password is saved. Type a new one only to change it.") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(12.dp))
                    Text("Mode", color = DokanlyColors.Muted, style = MaterialTheme.typography.labelMedium)
                    Spacer(Modifier.height(6.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        PayChip("Live", state.ppEnv == "prod") { state.ppEnv = "prod" }
                        PayChip("Test", state.ppEnv == "uat") { state.ppEnv = "uat" }
                    }
                    Spacer(Modifier.height(14.dp))
                    val webhookUrl = "https://dokanlyapp.pages.dev/api/pay/phonepe/webhook/$shopSlug"
                    CopyRow("Webhook URL (paste in PhonePe dashboard)", webhookUrl) {
                        copyText(context, "PhonePe webhook URL", webhookUrl)
                        onMessage("Webhook URL copied")
                    }
                    Spacer(Modifier.height(14.dp))
                    var testing by remember { mutableStateOf(false) }
                    var testResult by remember { mutableStateOf<String?>(null) }
                    SecondaryButton(
                        text = if (testing) "Testing…" else "Test connection",
                        enabled = !testing,
                        onClick = {
                            testing = true
                            testResult = null
                            onPayTest("phonepe") { msg ->
                                testResult = msg
                                testing = false
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (testResult != null) {
                        Spacer(Modifier.height(8.dp))
                        Text(testResult!!, fontWeight = FontWeight.Bold, color = DokanlyColors.Ink)
                    }
                }
            }
        }
        "paytm" -> {
            Spacer(Modifier.height(12.dp))
            AppCard {
                Column {
                    Text("Paytm settings", style = MaterialTheme.typography.titleMedium)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "Copy these from your Paytm Business dashboard. Save settings first, then test.",
                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                    )
                    Spacer(Modifier.height(12.dp))
                    OutlinedTextField(
                        value = state.ptMid, onValueChange = { state.ptMid = it },
                        label = { Text("Paytm Merchant ID (MID)") }, singleLine = true, modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = state.ptKey, onValueChange = { state.ptKey = it },
                        label = { Text("Paytm Merchant Key") },
                        placeholder = { Text(if (state.ptKeySet) "Saved ✓ — blank keeps old" else "") },
                        supportingText = { if (state.ptKeySet) Text("A key is saved. Type a new one only to change it.") },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(12.dp))
                    Text("Mode", color = DokanlyColors.Muted, style = MaterialTheme.typography.labelMedium)
                    Spacer(Modifier.height(6.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        PayChip("Live", state.ptEnv == "prod") { state.ptEnv = "prod" }
                        PayChip("Test", state.ptEnv == "uat") { state.ptEnv = "uat" }
                    }
                    Spacer(Modifier.height(14.dp))
                    val callbackUrl = "https://dokanlyapp.pages.dev/api/pay/paytm/callback/$shopSlug"
                    CopyRow("Callback URL (paste in Paytm dashboard)", callbackUrl) {
                        copyText(context, "Paytm callback URL", callbackUrl)
                        onMessage("Callback URL copied")
                    }
                    Spacer(Modifier.height(14.dp))
                    var testing by remember { mutableStateOf(false) }
                    var testResult by remember { mutableStateOf<String?>(null) }
                    SecondaryButton(
                        text = if (testing) "Testing…" else "Test connection",
                        enabled = !testing,
                        onClick = {
                            testing = true
                            testResult = null
                            onPayTest("paytm") { msg ->
                                testResult = msg
                                testing = false
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (testResult != null) {
                        Spacer(Modifier.height(8.dp))
                        Text(testResult!!, fontWeight = FontWeight.Bold, color = DokanlyColors.Ink)
                    }
                }
            }
        }
        else -> {
            Spacer(Modifier.height(12.dp))
            AppCard {
                Text(
                    "Manual UPI + UTR is on. Customers pay on your QR and share the UTR; you approve payments from Orders and bills. Choose Free QR Auto-Verify above to match payments automatically — no gateway fees.",
                    color = DokanlyColors.Muted
                )
            }
        }
    }
}

@Composable
private fun ReceivingAccountCard(
    state: GatewayFormState,
    monthInflow: Double,
    famFee: Double,
    onUpiScanned: (String, String) -> Unit,
    onMessage: (String) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var scanned by remember { mutableStateOf<PayFmt.UpiQr?>(null) }
    var scanning by remember { mutableStateOf(false) }
    var captureUri by remember { mutableStateOf<Uri?>(null) }

    fun handleDecoded(text: String?) {
        scanning = false
        val qr = text?.let { PayFmt.parseUpiQr(it) }
        when {
            text.isNullOrBlank() -> onMessage("QR not found in this photo. Try a clear, straight photo of the full QR.")
            qr == null -> onMessage("This QR is not a UPI payment QR. Use your BharatPe or bank QR photo.")
            !PayFmt.isValidUpiId(qr.upiId) -> onMessage("UPI ID in this QR looks wrong (${qr.upiId}). Type it by hand in Shop settings.")
            else -> scanned = qr
        }
    }

    val activity = remember(context) { context.findActivity() }
    val galleryLauncher = if (activity != null) {
        rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
            if (uri != null) {
                scanning = true
                scope.launch(Dispatchers.IO) {
                    val text = QrPhotoDecoder.decodeFromUri(context, uri)
                    launch(Dispatchers.Main) { handleDecoded(text) }
                }
            }
        }
    } else null
    val cameraLauncher = if (activity != null) {
        rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { success ->
            val uri = captureUri
            if (success && uri != null) {
                scanning = true
                scope.launch(Dispatchers.IO) {
                    val text = QrPhotoDecoder.decodeFromUri(context, uri)
                    launch(Dispatchers.Main) { handleDecoded(text) }
                }
            }
        }
    } else null

    AppCard {
        Column {
            Text("Receiving account", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(4.dp))
            Text(
                "Where customer UPI payments should go. A merchant QR (BharatPe/bank) is free and shows your shop name.",
                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
            )
            Spacer(Modifier.height(12.dp))
            MethodRow(
                "BharatPe (Recommended ⭐)",
                "Free UPI receiving, money settles to your bank next day. No monthly fee.",
                state.receiver == "bharatpe"
            ) { state.receiver = "bharatpe" }
            Spacer(Modifier.height(8.dp))
            MethodRow(
                "Bank Merchant UPI",
                "Your bank's merchant QR / UPI ID. Free receiving.",
                state.receiver == "bank"
            ) { state.receiver = "bank" }
            Spacer(Modifier.height(8.dp))
            MethodRow(
                "Other UPI",
                "Any other UPI ID you receive shop payments on.",
                state.receiver == "other"
            ) { state.receiver = "other" }
            Spacer(Modifier.height(8.dp))
            MethodRow(
                "FamPay",
                "Small amounts only — FamPay charges a fee after ₹5,000/month and has a ₹10,000 wallet limit.",
                state.receiver == "fampay"
            ) { state.receiver = "fampay" }
            if (state.receiver == "fampay") {
                Spacer(Modifier.height(10.dp))
                Text(
                    "FamPay is a personal wallet, not a shop account. For daily shop sales, BharatPe or bank UPI is safer and free.",
                    color = DokanlyColors.Orange, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall
                )
            }
            Spacer(Modifier.height(14.dp))
            DividerLine()
            Spacer(Modifier.height(12.dp))
            Text("Fill UPI ID from your QR photo", fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(4.dp))
            Text(
                "Take a photo of your BharatPe/bank QR (BharatPe app → My QR) and Dokanly fills the UPI ID and name for you. You can also type them in Shop settings above.",
                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
            )
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                PrimaryButton(
                    text = if (scanning) "Reading QR…" else "Scan QR photo",
                    enabled = !scanning,
                    onClick = {
                        if (galleryLauncher != null) galleryLauncher.launch("image/*")
                        else onMessage("Photo picker is not available here. Type the UPI ID in Shop settings.")
                    },
                    modifier = Modifier.weight(1f)
                )
                SecondaryButton(
                    text = "Use camera",
                    enabled = !scanning,
                    onClick = {
                        if (cameraLauncher != null) {
                            try {
                                val file = QrPhotoDecoder.newCaptureFile(context)
                                val uri = FileProvider.getUriForFile(context, "com.bagbulshops.app.fileprovider", file)
                                captureUri = uri
                                cameraLauncher.launch(uri)
                            } catch (_: Exception) {
                                onMessage("Camera could not open. Use Scan QR photo instead.")
                            }
                        } else {
                            onMessage("Camera is not available here. Use Scan QR photo instead.")
                        }
                    },
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }
    if (state.receiver == "fampay") {
        Spacer(Modifier.height(12.dp))
        FamPayCounterCard(monthInflow, famFee)
    }

    scanned?.let { qr ->
        AlertDialog(
            onDismissRequest = { scanned = null },
            title = { Text("QR scanned") },
            text = {
                Text(
                    "Name: ${qr.name.ifBlank { "(no name in QR)" }}\nUPI ID: ${qr.upiId}\n\nIs this name correct?"
                )
            },
            confirmButton = {
                PrimaryButton(text = "Yes, fill it", onClick = {
                    scanned = null
                    onUpiScanned(qr.upiId, qr.name)
                    onMessage("UPI ID filled from QR — check it above, then Save settings")
                })
            },
            dismissButton = {
                SecondaryButton(text = "No", onClick = { scanned = null })
            }
        )
    }
}

@Composable
private fun AlertSetupCard(
    state: GatewayFormState,
    shopSlug: String = "",
    gmailLastAt: Long = 0,
    gmailLastStatus: String = "",
    onGenerateAlertToken: ((String?, String?) -> Unit) -> Unit,
    onPasteAlert: (String, (String) -> Unit) -> Unit,
    onMessage: (String) -> Unit,
    testState: PayViewModel.TestState = PayViewModel.TestState(),
    onFreeqrTest: () -> Unit = {}
) {
    val context = LocalContext.current
    var listenerOn by remember { mutableStateOf(isListenerEnabled(context)) }
    var smsOn by remember { mutableStateOf(isSmsGranted(context)) }
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                listenerOn = isListenerEnabled(context)
                smsOn = isSmsGranted(context)
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    AppCard {
        Column {
            Text("Turn on auto-verify", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(4.dp))
            Text(
                "Dokanly reads bank “money received” alerts on this phone and matches them to waiting payments. Only payment alerts are sent to your shop account.",
                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
            )
            Spacer(Modifier.height(12.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Bank alert reading", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                if (listenerOn) Pill("ON", DokanlyColors.GreenSoft, DokanlyColors.Green)
                else Pill("OFF", DokanlyColors.RedSoft, DokanlyColors.Red)
            }
            Spacer(Modifier.height(8.dp))
            PrimaryButton(
                text = if (listenerOn) "Open notification settings" else "Turn on auto-verify",
                onClick = {
                    try {
                        context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                    } catch (_: Exception) {
                        try {
                            context.startActivity(Intent(Settings.ACTION_SETTINGS))
                        } catch (_: Exception) {
                            onMessage("Open Android Settings → Notifications → Device & app notifications → Dokanly")
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(8.dp))
            Text(
                "Steps: 1. Tap the button above.  2. Find Dokanly in the list and turn it ON.  3. Come back here — it should show ON.",
                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
            )
            Spacer(Modifier.height(14.dp))
            DividerLine()
            Spacer(Modifier.height(12.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("SMS reading (optional)", fontWeight = FontWeight.Bold)
                    Text(
                        "Helps when your bank sends SMS alerts. Dokanly only checks payment SMS.",
                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                    )
                }
                if (smsOn) Pill("ON", DokanlyColors.GreenSoft, DokanlyColors.Green)
                else Pill("OFF", DokanlyColors.GoldSoft, Color(0xFF92400E))
            }
            if (!smsOn) {
                Spacer(Modifier.height(8.dp))
                SecondaryButton(
                    text = "Allow SMS reading",
                    onClick = {
                        val activity = context.findActivity()
                        if (activity != null) {
                            ActivityCompat.requestPermissions(activity, arrayOf(Manifest.permission.RECEIVE_SMS), 4201)
                        } else {
                            onMessage("Could not ask for SMS permission. Try again.")
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                )
            }
            Spacer(Modifier.height(14.dp))
            DividerLine()
            Spacer(Modifier.height(12.dp))
            Text("Alert token", fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(4.dp))
            Text(
                if (state.alertTokenSet) "An alert token is set. Use it only if you forward bank alerts from another app."
                else "Needed only if you forward bank alerts from another app.",
                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
            )
            Spacer(Modifier.height(8.dp))
            var token by remember { mutableStateOf<String?>(null) }
            var tokenBusy by remember { mutableStateOf(false) }
            var tokenError by remember { mutableStateOf<String?>(null) }
            SecondaryButton(
                text = if (tokenBusy) "Making token…" else if (state.alertTokenSet) "Make new alert token" else "Make alert token",
                enabled = !tokenBusy,
                onClick = {
                    tokenBusy = true
                    tokenError = null
                    onGenerateAlertToken { t, e ->
                        tokenBusy = false
                        if (t != null) {
                            token = t
                            state.alertTokenSet = true
                        } else {
                            tokenError = e ?: "Could not make token. Try again."
                        }
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )
            if (tokenError != null) {
                Spacer(Modifier.height(8.dp))
                Text(tokenError!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
            }
            if (token != null) {
                Spacer(Modifier.height(10.dp))
                Box(
                    Modifier.fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(DokanlyColors.GoldSoft)
                        .border(1.dp, DokanlyColors.Border, RoundedCornerShape(10.dp))
                        .padding(12.dp)
                ) {
                    SelectionContainer {
                        Text(token!!, fontWeight = FontWeight.Bold)
                    }
                }
                Spacer(Modifier.height(6.dp))
                Text(
                    "Copy it now — the token is shown only this once. Making a new token stops the old one.",
                    color = DokanlyColors.Orange, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold
                )
                Spacer(Modifier.height(8.dp))
                SecondaryButton(
                    text = "Copy token",
                    onClick = {
                        copyText(context, "Dokanly alert token", token!!)
                        onMessage("Alert token copied")
                    },
                    modifier = Modifier.fillMaxWidth()
                )
            }
            Spacer(Modifier.height(14.dp))
            DividerLine()
            Spacer(Modifier.height(12.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Set up with Gmail", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Pill("Recommended", DokanlyColors.GreenSoft, DokanlyColors.Green)
            }
            Spacer(Modifier.height(4.dp))
            Text(
                "No phone permission needed. BharatPe/bank sends a “payment received” email to Gmail, and Gmail forwards it to Dokanly every minute — payments confirm by themselves. Phone alert reading above also works; use either or both.",
                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
            )
            Spacer(Modifier.height(8.dp))
            Text(
                "1. In the BharatPe app (or bank app), turn on email alerts for payments received.\n2. Make an alert token above and copy it.\n3. In Gmail: filter BharatPe/bank alert emails → label “Dokanly-Payments”, then paste the Dokanly Gmail script with the endpoint + token below and approve it once.\n4. Send the ₹1 test below — Gmail can take 1–2 minutes to confirm.",
                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
            )
            Spacer(Modifier.height(10.dp))
            CopyRow("Gmail endpoint", BASE_URL + "api/pay/alert/" + shopSlug) {
                copyText(context, "Dokanly Gmail endpoint", BASE_URL + "api/pay/alert/" + shopSlug)
                onMessage("Gmail endpoint copied")
            }
            Spacer(Modifier.height(8.dp))
            Text(
                if (token != null) "Token is shown above — copy it into the Gmail script (DOKANLY_TOKEN)."
                else if (state.alertTokenSet) "A token is set. To see it again, tap “Make new alert token” above, then update the Gmail script with the new token."
                else "No token yet — tap “Make alert token” above, then copy it into the Gmail script.",
                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
            )
            Spacer(Modifier.height(8.dp))
            if (gmailLastAt > 0) {
                Text(
                    "Last Gmail alert received: " + fmtDateTime(gmailLastAt) + if (gmailLastStatus.isNotBlank()) " · " + gmailLastStatus else "",
                    color = DokanlyColors.Green, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall
                )
            } else {
                Text(
                    "No Gmail alert received yet — after setup, the ₹1 test will show here.",
                    color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                )
            }
            Spacer(Modifier.height(10.dp))
            SecondaryButton(text = "Send test (₹1)", onClick = onFreeqrTest, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(14.dp))
            DividerLine()
            Spacer(Modifier.height(12.dp))
            Text("Payment message did not match?", fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(4.dp))
            Text(
                "Paste the bank SMS or notification text here and Dokanly will check it against waiting payments.",
                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
            )
            Spacer(Modifier.height(8.dp))
            var pasteText by remember { mutableStateOf("") }
            var pasteBusy by remember { mutableStateOf(false) }
            var pasteResult by remember { mutableStateOf<String?>(null) }
            OutlinedTextField(
                value = pasteText,
                onValueChange = { pasteText = it; pasteResult = null },
                label = { Text("Paste bank message") },
                placeholder = { Text("Your A/c credited by Rs.500.37 …") },
                minLines = 2,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(8.dp))
            SecondaryButton(
                text = if (pasteBusy) "Checking…" else "Check this message",
                enabled = !pasteBusy && pasteText.isNotBlank(),
                onClick = {
                    pasteBusy = true
                    pasteResult = null
                    onPasteAlert(pasteText) { msg ->
                        pasteResult = msg
                        pasteBusy = false
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )
            if (pasteResult != null) {
                Spacer(Modifier.height(8.dp))
                Text(pasteResult!!, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(14.dp))
            DividerLine()
            Spacer(Modifier.height(12.dp))
            Text("₹1 test payment", fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(4.dp))
            Text(
                "Save settings first. Then start the test and pay ₹1 from another phone — Dokanly should confirm it by itself.",
                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
            )
            Spacer(Modifier.height(10.dp))
            when {
                testState.isPaid -> {
                    Text("✅ Test successful — auto payment works", color = DokanlyColors.Green, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                    Spacer(Modifier.height(8.dp))
                    SecondaryButton(text = "Test again", onClick = onFreeqrTest, modifier = Modifier.fillMaxWidth())
                }
                testState.loading -> {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(color = DokanlyColors.Maroon, modifier = Modifier.size(20.dp), strokeWidth = 2.5.dp)
                        Spacer(Modifier.width(10.dp))
                        Text("Making test QR…", fontWeight = FontWeight.Bold)
                    }
                }
                testState.isWaiting -> {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                        Text(MoneyFmt.rsExact(testState.amountPay), fontSize = 26.sp, fontWeight = FontWeight.Bold, color = DokanlyColors.Maroon)
                        Spacer(Modifier.height(8.dp))
                        QrImage(testState.upiLink, 190)
                        Spacer(Modifier.height(8.dp))
                        Text("Pay from another phone — scan this QR or tap below on that phone.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        Spacer(Modifier.height(10.dp))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CircularProgressIndicator(color = DokanlyColors.Maroon, modifier = Modifier.size(20.dp), strokeWidth = 2.5.dp)
                            Spacer(Modifier.width(10.dp))
                            Text("Waiting for ₹1 payment…", fontWeight = FontWeight.Bold)
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    PrimaryButton(
                        text = "Pay with UPI Apps",
                        onClick = {
                            try {
                                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(testState.upiLink)))
                            } catch (_: Exception) {
                                onMessage("No UPI app found on this phone. Pay from another phone by scanning the QR.")
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
                testState.started && testState.status == "expired" -> {
                    Text("Test time over — payment did not come. Check auto-verify is ON above, then try again.", color = DokanlyColors.Orange, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(8.dp))
                    PrimaryButton(text = "Try test again", onClick = onFreeqrTest, modifier = Modifier.fillMaxWidth())
                }
                testState.started && testState.status == "failed" -> {
                    Text(testState.error ?: "Test could not start. Save settings first, then try again.", color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(8.dp))
                    PrimaryButton(text = "Try test again", onClick = onFreeqrTest, modifier = Modifier.fillMaxWidth())
                }
                else -> {
                    PrimaryButton(text = "Send ₹1 test payment", onClick = onFreeqrTest, modifier = Modifier.fillMaxWidth())
                }
            }
        }
    }
}
