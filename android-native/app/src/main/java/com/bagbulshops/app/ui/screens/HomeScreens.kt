package com.bagbulshops.app.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.OpenInNew
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bagbulshops.app.data.api.CouponDto
import com.bagbulshops.app.data.api.CouponSaveRequest
import com.bagbulshops.app.data.api.CouponsResponse
import com.bagbulshops.app.data.api.CrowdResponse
import com.bagbulshops.app.data.api.MeResponse
import com.bagbulshops.app.data.api.ShopUserDto
import com.bagbulshops.app.data.api.UsersResponse
import com.bagbulshops.app.data.api.WebsiteUserRequest
import com.bagbulshops.app.data.local.ItemEntity
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.domain.bcoinWorth
import com.bagbulshops.app.domain.couponDateKey
import com.bagbulshops.app.domain.filterUsers
import com.bagbulshops.app.domain.isValidCouponCode
import com.bagbulshops.app.ui.HomeExtrasViewModel
import com.bagbulshops.app.ui.LoadState
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.DividerLine
import com.bagbulshops.app.ui.components.EmptyState
import com.bagbulshops.app.ui.components.InfoRow
import com.bagbulshops.app.ui.components.LoadingBox
import com.bagbulshops.app.ui.components.MoneyText
import com.bagbulshops.app.ui.components.Pill
import com.bagbulshops.app.ui.components.PrimaryButton
import com.bagbulshops.app.ui.components.SecondaryButton
import com.bagbulshops.app.ui.components.SectionTitle
import com.bagbulshops.app.ui.components.fmtDate
import com.bagbulshops.app.ui.components.fmtDateTime
import com.bagbulshops.app.ui.theme.DokanlyColors

private fun copyToClipboard(context: Context, label: String, text: String) {
    try {
        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.setPrimaryClip(ClipData.newPlainText(label, text))
    } catch (_: Exception) {
    }
}

private fun openUrl(context: Context, url: String) {
    try {
        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
    } catch (_: Exception) {
    }
}

private fun shareText(context: Context, text: String) {
    try {
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, text)
        }
        context.startActivity(Intent.createChooser(intent, "Share"))
    } catch (_: Exception) {
    }
}

// ---------------------------------------------------------------- Bcoin
@Composable
fun BcoinScreen(
    state: HomeExtrasViewModel.BcoinState,
    coinName: String,
    coinsOutstanding: Long,
    coinValue: Double,
    onLookup: (String) -> Unit,
    onGift: (String, Int, String, String, (String?) -> Unit) -> Unit,
    onRetry: () -> Unit,
    onBack: () -> Unit,
    onMessage: (String) -> Unit,
    me: MeResponse? = null,
    onSaveCoinSettings: (Map<String, String>, (String?) -> Unit) -> Unit = { _, done -> done(null) }
) {
    var phone by remember { mutableStateOf(state.lookupPhone) }
    var giftPhone by remember { mutableStateOf("") }
    var giftName by remember { mutableStateOf("") }
    var giftCoins by remember { mutableStateOf("") }
    var giftNote by remember { mutableStateOf("") }
    var giftError by remember { mutableStateOf<String?>(null) }
    val cfg = state.balance.data?.cfg
    val earnPer100 = cfg?.earnPer100 ?: 5
    val value = cfg?.value?.takeIf { it > 0 } ?: coinValue
    val minRedeem = cfg?.minRedeem ?: 20
    val maxPct = cfg?.maxPct ?: 50

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar(coinName, "Customer coins — earn on bills, spend like money", onBack)
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
            AppCard {
                Column {
                    Text("Coins with customers", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                    Spacer(Modifier.height(4.dp))
                    Text("$coinsOutstanding $coinName", fontSize = 24.sp, fontWeight = FontWeight.Bold, color = DokanlyColors.Maroon)
                    Text("Worth ${MoneyFmt.rs(bcoinWorth(coinsOutstanding, value))} in discounts", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                    Spacer(Modifier.height(10.dp))
                    DividerLine()
                    Spacer(Modifier.height(8.dp))
                    InfoRow("Earn", "$earnPer100 coins per ₹100 paid")
                    InfoRow("1 coin value", MoneyFmt.rs(value))
                    InfoRow("Minimum to use", "$minRedeem coins")
                    InfoRow("Max discount per bill", "$maxPct% of bill")
                    if (cfg != null && !cfg.on) {
                        Spacer(Modifier.height(6.dp))
                        Text("Coins are switched OFF in Settings right now.", color = DokanlyColors.Orange, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }

            SectionTitle("$coinName Settings")
            BcoinSettingsCard(
                coinName = coinName,
                initialOn = me?.setting("coins_on")?.ifBlank { null }?.let { it != "0" } ?: cfg?.on ?: true,
                initialEarn = me?.setting("coins_earn_per100")?.toIntOrNull() ?: cfg?.earnPer100 ?: 5,
                initialValue = me?.setting("coin_value")?.toDoubleOrNull()?.takeIf { it > 0 } ?: value,
                initialMin = me?.setting("coins_min_redeem")?.toIntOrNull() ?: cfg?.minRedeem ?: 20,
                initialMaxPct = me?.setting("coins_max_pct")?.toIntOrNull() ?: cfg?.maxPct ?: 50,
                onSave = onSaveCoinSettings,
                onMessage = onMessage
            )
            SectionTitle("Customer balance")
            AppCard {
                Column {
                    OutlinedTextField(
                        value = phone,
                        onValueChange = { phone = it.filter { c -> c.isDigit() }.take(15) },
                        label = { Text("Customer mobile number") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(8.dp))
                    PrimaryButton(
                        text = "Check balance",
                        enabled = phone.filter { it.isDigit() }.length >= 10 && !state.lookup.loading,
                        onClick = { onLookup(phone) },
                        modifier = Modifier.fillMaxWidth()
                    )
                    when {
                        state.lookup.loading -> { Spacer(Modifier.height(8.dp)); LoadingBox("Checking…") }
                        state.lookup.error != null -> { Spacer(Modifier.height(8.dp)); Text(state.lookup.error, color = DokanlyColors.Red, fontWeight = FontWeight.Bold) }
                        state.lookup.data != null -> {
                            val d = state.lookup.data
                            Spacer(Modifier.height(10.dp))
                            Text("${d.balance.toLong()} $coinName · worth ${MoneyFmt.rs(bcoinWorth(d.balance.toLong(), value))}", fontWeight = FontWeight.Bold, color = DokanlyColors.Maroon)
                            if (d.history.isEmpty()) {
                                Text("No coin history for this number yet.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            } else {
                                Spacer(Modifier.height(6.dp))
                                d.history.take(15).forEach { h ->
                                    Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
                                        Column(Modifier.weight(1f)) {
                                            Text(h.note?.ifBlank { h.kind } ?: h.kind, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            Text(fmtDateTime(h.at), color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                        }
                                        Text(
                                            (if (h.delta >= 0) "+" else "") + h.delta.toLong().toString(),
                                            color = if (h.delta >= 0) DokanlyColors.Green else DokanlyColors.Red,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
            SectionTitle("Gift coins")
            AppCard {
                Column {
                    OutlinedTextField(value = giftPhone, onValueChange = { giftPhone = it.filter { c -> c.isDigit() }.take(15) }, label = { Text("Customer mobile *") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone), modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedTextField(value = giftCoins, onValueChange = { giftCoins = it.filter { c -> c.isDigit() }.take(7) }, label = { Text("Coins *") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                        OutlinedTextField(value = giftName, onValueChange = { giftName = it }, label = { Text("Name (optional)") }, singleLine = true, modifier = Modifier.weight(1f))
                    }
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(value = giftNote, onValueChange = { giftNote = it }, label = { Text("Note (e.g. Eid gift)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    if (giftError != null) {
                        Spacer(Modifier.height(8.dp))
                        Text(giftError!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                    }
                    Spacer(Modifier.height(10.dp))
                    PrimaryButton(
                        text = if (state.giftBusy) "Sending…" else "Gift coins",
                        enabled = !state.giftBusy,
                        onClick = {
                            val coins = giftCoins.toIntOrNull() ?: 0
                            giftError = when {
                                giftPhone.filter { it.isDigit() }.length < 10 -> "Write the customer's 10-digit mobile number"
                                coins <= 0 -> "Write how many coins to gift"
                                else -> null
                            }
                            if (giftError == null) {
                                onGift(giftPhone, coins, giftName.trim(), giftNote.trim()) { err ->
                                    if (err == null) {
                                        onMessage("Gifted $coins $coinName ✓")
                                        giftCoins = ""; giftNote = ""
                                    } else giftError = err
                                }
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
            SectionTitle("Top coin holders")
            when {
                state.leaders.loading && state.leaders.data == null -> LoadingBox("Loading…")
                state.leaders.error != null && state.leaders.data == null -> LoadErrorCard(state.leaders.error, onRetry)
                state.leaders.data?.leaders.isNullOrEmpty() -> AppCard { EmptyState("No coins yet", "Customers earn coins when they pay bills. Top holders will show here.") }
                else -> {
                    AppCard {
                        Column {
                            state.leaders.data!!.leaders.forEachIndexed { i, l ->
                                Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Text("${i + 1}.", fontWeight = FontWeight.Bold, color = DokanlyColors.Muted, modifier = Modifier.width(28.dp))
                                    Text(l.phone, modifier = Modifier.weight(1f))
                                    Text("${l.balance.toLong()} $coinName", fontWeight = FontWeight.Bold, color = DokanlyColors.Maroon)
                                }
                            }
                        }
                    }
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}


/**
 * Editable coin rules (v3.6.0). Saves through the existing PUT /api/app/settings
 * via [onSave]; defaults are earn 5, value ₹0.50, minimum 20, max 50%, ON.
 */
@Composable
private fun BcoinSettingsCard(
    coinName: String,
    initialOn: Boolean,
    initialEarn: Int,
    initialValue: Double,
    initialMin: Int,
    initialMaxPct: Int,
    onSave: (Map<String, String>, (String?) -> Unit) -> Unit,
    onMessage: (String) -> Unit
) {
    fun fmtValue(v: Double): String =
        if (v % 1.0 == 0.0) v.toLong().toString() else v.toString().trimEnd('0').trimEnd('.')
    var coinsOn by remember(initialOn) { mutableStateOf(initialOn) }
    var earnText by remember(initialEarn) { mutableStateOf(initialEarn.toString()) }
    var valueText by remember(initialValue) { mutableStateOf(fmtValue(initialValue)) }
    var minText by remember(initialMin) { mutableStateOf(initialMin.toString()) }
    var maxText by remember(initialMaxPct) { mutableStateOf(initialMaxPct.toString()) }
    var error by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }
    var showResetConfirm by remember { mutableStateOf(false) }

    fun validate(): Map<String, String>? {
        val earn = earnText.trim().toIntOrNull()
        val coinVal = valueText.trim().toDoubleOrNull()
        val minRedeem = minText.trim().toIntOrNull()
        val maxPct = maxText.trim().toIntOrNull()
        error = when {
            earn == null || earn < 0 || earn > 1000 -> "Earn rate must be 0 to 1000 coins per ₹100"
            coinVal == null || coinVal <= 0 || coinVal > 100 -> "1 coin value must be above ₹0 (max ₹100)"
            minRedeem == null || minRedeem < 0 -> "Minimum to use must be 0 or more"
            maxPct == null || maxPct < 0 || maxPct > 100 -> "Max discount per bill must be 0% to 100%"
            else -> null
        }
        if (error != null) return null
        return mapOf(
            "coins_on" to if (coinsOn) "1" else "0",
            "coins_earn_per100" to earn.toString(),
            "coin_value" to fmtValue(coinVal!!),
            "coins_min_redeem" to minRedeem.toString(),
            "coins_max_pct" to maxPct.toString()
        )
    }

    fun save(values: Map<String, String>, successText: String) {
        saving = true
        error = null
        onSave(values) { err ->
            saving = false
            if (err == null) onMessage(successText) else error = err
        }
    }

    val exampleCoins = (earnText.trim().toIntOrNull() ?: 0) * 5
    val exampleWorth = exampleCoins * (valueText.trim().toDoubleOrNull() ?: 0.0)

    AppCard {
        Column {
            Text("You decide — how many coins customers get", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("$coinName ON / OFF", fontWeight = FontWeight.Bold)
                    Text("Keep the coin system on or off", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                }
                Switch(
                    checked = coinsOn,
                    onCheckedChange = { coinsOn = it; error = null },
                    colors = SwitchDefaults.colors(checkedTrackColor = DokanlyColors.Gold, checkedThumbColor = Color.White)
                )
            }
            Spacer(Modifier.height(12.dp))
            OutlinedTextField(
                value = earnText,
                onValueChange = { earnText = it.filter { c -> c.isDigit() }.take(4); error = null },
                label = { Text("Earn rate — coins per ₹100 bill") },
                suffix = { Text("coins") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = valueText,
                onValueChange = { valueText = it.filter { c -> c.isDigit() || c == '.' }.take(8); error = null },
                label = { Text("1 coin value — ₹ discount per coin") },
                prefix = { Text("₹") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = minText,
                onValueChange = { minText = it.filter { c -> c.isDigit() }.take(7); error = null },
                label = { Text("Minimum to use — coins needed before use") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = maxText,
                onValueChange = { maxText = it.filter { c -> c.isDigit() }.take(3); error = null },
                label = { Text("Max discount per bill — % of bill in coins") },
                suffix = { Text("%") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(12.dp))
            Box(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(DokanlyColors.MaroonSoft).padding(12.dp)
            ) {
                Text(
                    "Example: ₹500 bill → customer gets $exampleCoins coins = ${MoneyFmt.rs(exampleWorth)} discount",
                    fontWeight = FontWeight.Bold, color = DokanlyColors.Maroon
                )
            }
            Spacer(Modifier.height(10.dp))
            Text(
                "Warning: changing the coin value also changes the worth of coins customers already hold.",
                color = DokanlyColors.Orange, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall
            )
            if (error != null) {
                Spacer(Modifier.height(8.dp))
                Text(error!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(14.dp))
            PrimaryButton(
                text = if (saving) "Saving…" else "Save Settings",
                enabled = !saving,
                onClick = { validate()?.let { save(it, "$coinName settings saved") } },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))
            SecondaryButton(
                text = "Reset to Default",
                enabled = !saving,
                onClick = { showResetConfirm = true },
                modifier = Modifier.fillMaxWidth()
            )
            Text(
                "Default: 5 coins per ₹100 · 1 coin = ₹0.50 · minimum 20 · max 50% · ON",
                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall,
                modifier = Modifier.padding(top = 8.dp)
            )
        }
    }
    if (showResetConfirm) {
        AlertDialog(
            onDismissRequest = { showResetConfirm = false },
            title = {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Reset to Default?", modifier = Modifier.weight(1f), fontWeight = FontWeight.Bold)
                    IconButton(onClick = { showResetConfirm = false }) {
                        Icon(Icons.Filled.Close, contentDescription = "Close")
                    }
                }
            },
            text = { Text("Coin rules go back to: 5 coins per ₹100, 1 coin = ₹0.50, minimum 20, max 50%, ON. This also changes the worth of coins customers already hold.") },
            confirmButton = {
                PrimaryButton(
                    text = "Reset",
                    enabled = !saving,
                    onClick = {
                        showResetConfirm = false
                        coinsOn = true; earnText = "5"; valueText = "0.5"; minText = "20"; maxText = "50"
                        save(
                            mapOf(
                                "coins_on" to "1",
                                "coins_earn_per100" to "5",
                                "coin_value" to "0.5",
                                "coins_min_redeem" to "20",
                                "coins_max_pct" to "50"
                            ),
                            "$coinName settings reset to default"
                        )
                    }
                )
            },
            dismissButton = {
                SecondaryButton(text = "Cancel", onClick = { showResetConfirm = false })
            }
        )
    }
}

// ---------------------------------------------------------------- Coupons
private fun CouponDto.toSaveRequest(activeOverride: Boolean? = null): CouponSaveRequest = CouponSaveRequest(
    code = code,
    kind = kind,
    value = value,
    minOrder = minOrder,
    expires = expiresAt?.let { couponDateKey(it) },
    starts = startsAt?.let { couponDateKey(it) },
    active = activeOverride ?: active,
    scope = scope,
    scopeId = scopeId,
    firstOrderOnly = firstOrderOnly,
    autoApply = autoApply,
    maxDiscount = maxDiscount,
    category = category
)

@Composable
fun CouponsScreen(
    state: LoadState<CouponsResponse>,
    openCreate: Boolean,
    categories: List<String>,
    items: List<ItemEntity>,
    onSave: (Long, CouponSaveRequest, (String?) -> Unit) -> Unit,
    onDelete: (Long, (String?) -> Unit) -> Unit,
    onRetry: () -> Unit,
    onBack: () -> Unit,
    onMessage: (String) -> Unit
) {
    var showForm by remember(openCreate) { mutableStateOf(openCreate) }
    var editId by remember { mutableStateOf(0L) }
    var code by remember { mutableStateOf("") }
    var kind by remember { mutableStateOf("percent") }
    var valueText by remember { mutableStateOf("") }
    var minText by remember { mutableStateOf("") }
    var maxText by remember { mutableStateOf("") }
    var expiresText by remember { mutableStateOf("") }
    var startsText by remember { mutableStateOf("") }
    var scope by remember { mutableStateOf("all") }
    var scopeCategory by remember { mutableStateOf("") }
    var scopeProductId by remember { mutableStateOf<Long?>(null) }
    var scopeProductName by remember { mutableStateOf("") }
    var productQuery by remember { mutableStateOf("") }
    var firstOnly by remember { mutableStateOf(false) }
    var autoApply by remember { mutableStateOf(false) }
    var formActive by remember { mutableStateOf(true) }
    var formError by remember { mutableStateOf<String?>(null) }
    var deleteTarget by remember { mutableStateOf<CouponDto?>(null) }

    fun resetForm() {
        editId = 0; code = ""; kind = "percent"; valueText = ""; minText = ""; maxText = ""
        expiresText = ""; startsText = ""; scope = "all"; scopeCategory = ""
        scopeProductId = null; scopeProductName = ""; productQuery = ""
        firstOnly = false; autoApply = false; formActive = true; formError = null
    }

    fun fillForm(c: CouponDto) {
        editId = c.id; code = c.code; kind = c.kind
        valueText = if (c.value % 1.0 == 0.0) c.value.toLong().toString() else c.value.toString()
        minText = if (c.minOrder > 0) c.minOrder.toLong().toString() else ""
        maxText = if (c.maxDiscount > 0) c.maxDiscount.toLong().toString() else ""
        expiresText = c.expiresAt?.let { couponDateKey(it) } ?: ""
        startsText = c.startsAt?.let { couponDateKey(it) } ?: ""
        scope = c.scope; scopeCategory = c.category ?: ""
        scopeProductId = c.scopeId
        scopeProductName = items.firstOrNull { it.id == c.scopeId }?.name ?: ""
        firstOnly = c.firstOrderOnly; autoApply = c.autoApply; formActive = c.active
        formError = null; showForm = true
    }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Coupons", "Offer codes for your online store", onBack)
        LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            item {
                if (!showForm) {
                    PrimaryButton(text = "+ New coupon", onClick = { resetForm(); showForm = true }, modifier = Modifier.fillMaxWidth())
                } else {
                    AppCard {
                        Column {
                            Text(if (editId > 0) "Edit coupon" else "New coupon", style = MaterialTheme.typography.titleMedium)
                            Spacer(Modifier.height(10.dp))
                            OutlinedTextField(value = code, onValueChange = { code = it.uppercase().filter { c -> c.isLetterOrDigit() }.take(20) }, label = { Text("Code * (e.g. EID10)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                            Spacer(Modifier.height(8.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                FilterChip("Percent %", kind == "percent") { kind = "percent" }
                                FilterChip("Flat ₹", kind == "flat") { kind = "flat" }
                                FilterChip("Free delivery", kind == "ship") { kind = "ship" }
                            }
                            if (kind != "ship") {
                                Spacer(Modifier.height(8.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    OutlinedTextField(value = valueText, onValueChange = { valueText = it }, label = { Text(if (kind == "percent") "Discount % *" else "Discount ₹ *") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(1f))
                                    if (kind == "percent") {
                                        OutlinedTextField(value = maxText, onValueChange = { maxText = it }, label = { Text("Max discount ₹") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(1f))
                                    }
                                }
                            }
                            Spacer(Modifier.height(8.dp))
                            OutlinedTextField(value = minText, onValueChange = { minText = it }, label = { Text("Minimum order ₹ (0 = any)") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth())
                            Spacer(Modifier.height(8.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                OutlinedTextField(value = startsText, onValueChange = { startsText = it }, label = { Text("Starts (yyyy-mm-dd)") }, singleLine = true, modifier = Modifier.weight(1f))
                                OutlinedTextField(value = expiresText, onValueChange = { expiresText = it }, label = { Text("Expires (yyyy-mm-dd)") }, singleLine = true, modifier = Modifier.weight(1f))
                            }
                            Spacer(Modifier.height(10.dp))
                            Text("Applies to", fontWeight = FontWeight.Bold)
                            Spacer(Modifier.height(6.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                FilterChip("All items", scope == "all") { scope = "all" }
                                FilterChip("Category", scope == "category") { scope = "category" }
                                FilterChip("One product", scope == "product") { scope = "product" }
                            }
                            if (scope == "category") {
                                Spacer(Modifier.height(8.dp))
                                if (categories.isNotEmpty()) {
                                    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        categories.forEach { cat -> FilterChip(cat, scopeCategory == cat) { scopeCategory = cat } }
                                    }
                                    Spacer(Modifier.height(6.dp))
                                }
                                OutlinedTextField(value = scopeCategory, onValueChange = { scopeCategory = it }, label = { Text("Category name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                            }
                            if (scope == "product") {
                                Spacer(Modifier.height(8.dp))
                                if (scopeProductId != null) {
                                    Text("Product: $scopeProductName", fontWeight = FontWeight.Bold, color = DokanlyColors.Maroon)
                                    Spacer(Modifier.height(6.dp))
                                }
                                OutlinedTextField(value = productQuery, onValueChange = { productQuery = it }, placeholder = { Text("Search product") }, leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                val pq = productQuery.trim().lowercase()
                                if (pq.isNotBlank()) {
                                    items.filter { it.name.lowercase().contains(pq) }.take(6).forEach { p ->
                                        Row(
                                            Modifier.fillMaxWidth().clickable { scopeProductId = p.id; scopeProductName = p.name; productQuery = "" }.padding(vertical = 6.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(p.name, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            MoneyText(p.sellPrice)
                                        }
                                    }
                                }
                            }
                            Spacer(Modifier.height(8.dp))
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("First order only", modifier = Modifier.weight(1f))
                                Switch(checked = firstOnly, onCheckedChange = { firstOnly = it }, colors = SwitchDefaults.colors(checkedTrackColor = DokanlyColors.Maroon))
                            }
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("Auto-apply at checkout", modifier = Modifier.weight(1f))
                                Switch(checked = autoApply, onCheckedChange = { autoApply = it }, colors = SwitchDefaults.colors(checkedTrackColor = DokanlyColors.Maroon))
                            }
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("Coupon is ON", modifier = Modifier.weight(1f))
                                Switch(checked = formActive, onCheckedChange = { formActive = it }, colors = SwitchDefaults.colors(checkedTrackColor = DokanlyColors.Maroon))
                            }
                            if (formError != null) {
                                Spacer(Modifier.height(8.dp))
                                Text(formError!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                            }
                            Spacer(Modifier.height(10.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                SecondaryButton(text = "Cancel", onClick = { showForm = false; resetForm() }, modifier = Modifier.weight(1f))
                                PrimaryButton(
                                    text = if (editId > 0) "Save coupon" else "Create coupon",
                                    onClick = {
                                        val value = MoneyFmt.parse(valueText) ?: 0.0
                                        formError = when {
                                            !isValidCouponCode(code) -> "Code must be 3-20 letters/numbers (example: EID10)"
                                            kind != "ship" && value <= 0 -> "Write the discount value"
                                            kind == "percent" && value > 100 -> "Percent discount cannot be more than 100"
                                            expiresText.isNotBlank() && !Regex("\\d{4}-\\d{2}-\\d{2}").matches(expiresText.trim()) -> "Expiry date must look like 2026-12-31"
                                            startsText.isNotBlank() && !Regex("\\d{4}-\\d{2}-\\d{2}").matches(startsText.trim()) -> "Start date must look like 2026-12-31"
                                            scope == "category" && scopeCategory.isBlank() -> "Choose or write the category"
                                            scope == "product" && scopeProductId == null -> "Pick the product for this coupon"
                                            else -> null
                                        }
                                        if (formError == null) {
                                            onSave(
                                                editId,
                                                CouponSaveRequest(
                                                    code = code.trim().uppercase(),
                                                    kind = kind,
                                                    value = if (kind == "ship") 0.0 else value,
                                                    minOrder = MoneyFmt.parse(minText) ?: 0.0,
                                                    expires = expiresText.trim().ifBlank { null },
                                                    starts = startsText.trim().ifBlank { null },
                                                    active = formActive,
                                                    scope = scope,
                                                    scopeId = if (scope == "product") scopeProductId else null,
                                                    firstOrderOnly = firstOnly,
                                                    autoApply = autoApply,
                                                    maxDiscount = MoneyFmt.parse(maxText) ?: 0.0,
                                                    category = if (scope == "category") scopeCategory.trim() else null
                                                )
                                            ) { err ->
                                                if (err == null) {
                                                    onMessage(if (editId > 0) "Coupon saved ✓" else "Coupon created ✓")
                                                    showForm = false; resetForm()
                                                } else formError = err
                                            }
                                        }
                                    },
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                    }
                }
            }
            when {
                state.loading && state.data == null -> item { LoadingBox("Loading coupons…") }
                state.error != null && state.data == null -> item { LoadErrorCard(state.error, onRetry) }
                state.data?.coupons.isNullOrEmpty() -> item {
                    AppCard { EmptyState("No coupons yet", "Make an offer code like EID10 and share it with customers.") }
                }
                else -> items(state.data!!.coupons, key = { it.id }) { c ->
                    val expired = c.expiresAt != null && c.expiresAt < System.currentTimeMillis()
                    AppCard {
                        Column {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(c.code, fontSize = 19.sp, fontWeight = FontWeight.Bold, color = DokanlyColors.Maroon, modifier = Modifier.weight(1f))
                                Pill(
                                    when { expired -> "Expired"; c.active -> "Active"; else -> "Off" },
                                    when { expired -> DokanlyColors.RedSoft; c.active -> DokanlyColors.GreenSoft; else -> DokanlyColors.Border },
                                    when { expired -> DokanlyColors.Red; c.active -> DokanlyColors.Green; else -> DokanlyColors.Muted }
                                )
                            }
                            Spacer(Modifier.height(4.dp))
                            Text(
                                c.offerLabel() +
                                    (if (c.minOrder > 0) " · min order ${MoneyFmt.rs(c.minOrder)}" else "") +
                                    (if (c.maxDiscount > 0) " · max ${MoneyFmt.rs(c.maxDiscount)}" else ""),
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                listOfNotNull(
                                    when (c.scope) {
                                        "category" -> "Category: ${c.category ?: ""}"
                                        "product" -> "Product: ${items.firstOrNull { it.id == c.scopeId }?.name ?: "#${c.scopeId}"}"
                                        else -> "All items"
                                    },
                                    if (c.firstOrderOnly) "First order only" else null,
                                    if (c.autoApply) "Auto-apply" else null,
                                    c.expiresAt?.let { "Expires ${fmtDate(it)}" },
                                    "Used ${c.usedCount} times"
                                ).joinToString(" · "),
                                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                            )
                            Spacer(Modifier.height(8.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                SecondaryButton(text = "Edit", onClick = { fillForm(c) }, modifier = Modifier.weight(1f))
                                SecondaryButton(
                                    text = if (c.active) "Turn off" else "Turn on",
                                    onClick = {
                                        onSave(c.id, c.toSaveRequest(activeOverride = !c.active)) { err ->
                                            if (err == null) onMessage(if (c.active) "Coupon ${c.code} off" else "Coupon ${c.code} on ✓") else onMessage(err)
                                        }
                                    },
                                    modifier = Modifier.weight(1f)
                                )
                                SecondaryButton(text = "Delete", onClick = { deleteTarget = c }, modifier = Modifier.weight(1f))
                            }
                        }
                    }
                }
            }
            item { Spacer(Modifier.height(24.dp)) }
        }
    }
    deleteTarget?.let { c ->
        AlertDialog(
            onDismissRequest = { deleteTarget = null },
            title = { Text("Delete coupon ${c.code}?") },
            text = { Text("Customers will not be able to use this code again.") },
            confirmButton = {
                PrimaryButton(text = "Yes, delete", onClick = {
                    onDelete(c.id) { err -> if (err == null) onMessage("Coupon deleted") else onMessage(err) }
                    deleteTarget = null
                })
            },
            dismissButton = { SecondaryButton(text = "Keep coupon", onClick = { deleteTarget = null }) }
        )
    }
}

// ---------------------------------------------------------------- AI Tools
@Composable
fun AiToolsScreen(
    state: HomeExtrasViewModel.AiState,
    items: List<ItemEntity>,
    onDescription: (String, Long?, (String?, String?) -> Unit) -> Unit,
    onTags: (String, (String?, String?) -> Unit) -> Unit,
    onReply: (String, Long?, (String?, String?) -> Unit) -> Unit,
    onBanner: (String, (String?, String?) -> Unit) -> Unit,
    onSocialPost: (Long, (String?, String?, String?) -> Unit) -> Unit,
    onRetry: () -> Unit,
    onBack: () -> Unit,
    onMessage: (String) -> Unit
) {
    val context = LocalContext.current
    var productQuery by remember { mutableStateOf("") }
    var pickedProduct by remember { mutableStateOf<ItemEntity?>(null) }
    var descResult by remember { mutableStateOf<String?>(null) }
    var tagsResult by remember { mutableStateOf<String?>(null) }
    var question by remember { mutableStateOf("") }
    var replyResult by remember { mutableStateOf<String?>(null) }
    var offer by remember { mutableStateOf("") }
    var bannerResult by remember { mutableStateOf<String?>(null) }
    var socialResult by remember { mutableStateOf<String?>(null) }
    var socialShare by remember { mutableStateOf<String?>(null) }

    @Composable
    fun ResultBox(text: String) {
        Spacer(Modifier.height(8.dp))
        Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(DokanlyColors.Bg).padding(12.dp)) {
            Text(text, style = MaterialTheme.typography.bodyMedium)
        }
        Spacer(Modifier.height(6.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SecondaryButton(text = "Copy", onClick = { copyToClipboard(context, "Dokanly AI text", text); onMessage("Copied ✓") }, modifier = Modifier.weight(1f))
            SecondaryButton(text = "Share", onClick = { shareText(context, text) }, modifier = Modifier.weight(1f))
        }
    }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("AI Tools", "Smart sale ideas — works free, templates if AI is busy", onBack)
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
            // Prediction + crowd + mood
            AppCard {
                Column {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.AutoAwesome, contentDescription = null, tint = DokanlyColors.Teal)
                        Spacer(Modifier.width(8.dp))
                        Text("Sales prediction", style = MaterialTheme.typography.titleMedium)
                    }
                    Spacer(Modifier.height(6.dp))
                    when {
                        state.prediction.loading && state.prediction.data == null -> Text("Checking your sales…", color = DokanlyColors.Muted)
                        state.prediction.data != null -> {
                            val p = state.prediction.data
                            InfoRow("Average daily sale", MoneyFmt.rs(p.avgDay))
                            if (p.prediction.note.isNotBlank()) Text(p.prediction.note, style = MaterialTheme.typography.bodySmall)
                            if (p.advice.isNotBlank()) {
                                Spacer(Modifier.height(4.dp))
                                Text(p.advice, style = MaterialTheme.typography.bodyMedium)
                            }
                            Text(if (p.aiUsed) "Made by AI" else "Smart template (free AI limit)", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        }
                        else -> Text(state.prediction.error ?: "Could not load prediction.", color = DokanlyColors.Red)
                    }
                    Spacer(Modifier.height(8.dp))
                    DividerLine()
                    Spacer(Modifier.height(8.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Store crowd", fontWeight = FontWeight.Bold)
                            Text(
                                state.crowd.data?.let { "${it.meter} · ${it.liveCustomers} live now · ${it.ordersLastHour} orders last hour" } ?: "Checking…",
                                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                            )
                        }
                        state.crowd.data?.let { Pill(it.meter, DokanlyColors.TealSoft, DokanlyColors.Teal) }
                    }
                    state.mood.data?.let { m ->
                        Spacer(Modifier.height(8.dp))
                        Text(m.title, fontWeight = FontWeight.Bold, color = DokanlyColors.Maroon)
                        Text(m.text, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
            SectionTitle("Smart shelf — keep at eye level")
            when {
                state.shelf.loading && state.shelf.data == null -> LoadingBox("Checking best sellers…")
                state.shelf.data == null -> LoadErrorCard(state.shelf.error ?: "Could not load.", onRetry)
                state.shelf.data.eyeLevel.isEmpty() -> AppCard { EmptyState("No sales data yet", "After some bills, your fastest items will show here.") }
                else -> AppCard {
                    Column {
                        state.shelf.data.eyeLevel.forEach { r ->
                            Row(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                                Column(Modifier.weight(1f)) {
                                    Text(r.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(r.reason, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                        if (state.shelf.data.note.isNotBlank()) {
                            Spacer(Modifier.height(4.dp))
                            Text(state.shelf.data.note, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
            SectionTitle("Festival stock plan")
            when {
                state.festival.loading && state.festival.data == null -> LoadingBox("Planning stock…")
                state.festival.data == null -> LoadErrorCard(state.festival.error ?: "Could not load.", onRetry)
                state.festival.data.plan.isEmpty() -> AppCard { EmptyState("No plan yet", "Sell for a few weeks and the festival plan will appear.") }
                else -> AppCard {
                    Column {
                        state.festival.data.plan.forEach { r ->
                            Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(r.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text("Sold ${r.sold60.toLong()} in 60 days", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                }
                                Text("Keep ${r.suggestedStock.toLong()}", fontWeight = FontWeight.Bold, color = DokanlyColors.Maroon)
                            }
                        }
                        if (state.festival.data.note.isNotBlank()) {
                            Spacer(Modifier.height(4.dp))
                            Text(state.festival.data.note, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
            if (state.priceWar.data?.alerts?.isNotEmpty() == true) {
                SectionTitle("Price war alerts")
                AppCard {
                    Column {
                        state.priceWar.data.alerts.forEach { a ->
                            Text(
                                "${a.name}: market ${MoneyFmt.rs(a.marketPrice)} · your price ${MoneyFmt.rs(a.sellPrice)}",
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                    }
                }
            }
            SectionTitle("Write with AI")
            AppCard {
                Column {
                    Text("Pick a product", fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(6.dp))
                    if (pickedProduct != null) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            com.bagbulshops.app.ui.components.ProductPhoto(photoId = pickedProduct!!.photoId, name = pickedProduct!!.name, size = 40.dp)
                            Spacer(Modifier.width(8.dp))
                            Text(pickedProduct!!.name, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text("Change", color = DokanlyColors.Maroon, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { pickedProduct = null }.padding(6.dp))
                        }
                        Spacer(Modifier.height(8.dp))
                    } else {
                        OutlinedTextField(value = productQuery, onValueChange = { productQuery = it }, placeholder = { Text("Search product") }, leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        val pq = productQuery.trim().lowercase()
                        if (pq.isNotBlank()) {
                            items.filter { it.name.lowercase().contains(pq) }.take(6).forEach { p ->
                                Row(Modifier.fillMaxWidth().clickable { pickedProduct = p; productQuery = "" }.padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                                    com.bagbulshops.app.ui.components.ProductPhoto(photoId = p.photoId, name = p.name, size = 36.dp)
                                    Spacer(Modifier.width(8.dp))
                                    Text(p.name, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    MoneyText(p.sellPrice)
                                }
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        PrimaryButton(
                            text = if (state.busyTool == "description") "Writing…" else "Description",
                            enabled = pickedProduct != null && state.busyTool.isEmpty(),
                            onClick = {
                                val p = pickedProduct!!
                                onDescription(p.name, p.id) { text, err -> if (err == null) descResult = text else onMessage(err) }
                            },
                            modifier = Modifier.weight(1f)
                        )
                        SecondaryButton(
                            text = if (state.busyTool == "tags") "Writing…" else "Search tags",
                            enabled = pickedProduct != null && state.busyTool.isEmpty(),
                            onClick = {
                                val p = pickedProduct!!
                                onTags(p.name) { text, err -> if (err == null) tagsResult = text else onMessage(err) }
                            },
                            modifier = Modifier.weight(1f)
                        )
                    }
                    descResult?.let { ResultBox(it) }
                    tagsResult?.let { ResultBox(it) }
                    Spacer(Modifier.height(10.dp))
                    SecondaryButton(
                        text = if (state.busyTool == "social") "Writing…" else "Make social post",
                        enabled = pickedProduct != null && state.busyTool.isEmpty(),
                        onClick = {
                            val p = pickedProduct!!
                            onSocialPost(p.id) { text, share, err ->
                                if (err == null) { socialResult = text; socialShare = share } else onMessage(err)
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                    socialResult?.let { ResultBox(it) }
                    if (socialShare != null) {
                        Spacer(Modifier.height(6.dp))
                        SecondaryButton(text = "Share on WhatsApp", onClick = { openUrl(context, socialShare!!) }, modifier = Modifier.fillMaxWidth())
                    }
                }
            }
            SectionTitle("Customer reply helper")
            AppCard {
                Column {
                    OutlinedTextField(value = question, onValueChange = { question = it }, label = { Text("Customer question") }, placeholder = { Text("e.g. Delivery koto din lagbe?") }, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(8.dp))
                    PrimaryButton(
                        text = if (state.busyTool == "reply") "Writing…" else "Write reply",
                        enabled = question.isNotBlank() && state.busyTool.isEmpty(),
                        onClick = {
                            onReply(question.trim(), pickedProduct?.id) { text, err -> if (err == null) replyResult = text else onMessage(err) }
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                    replyResult?.let { ResultBox(it) }
                }
            }
            SectionTitle("Offer banner text")
            AppCard {
                Column {
                    OutlinedTextField(value = offer, onValueChange = { offer = it }, label = { Text("Your offer") }, placeholder = { Text("e.g. Eid sale — 20% off saree") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(8.dp))
                    PrimaryButton(
                        text = if (state.busyTool == "banner") "Writing…" else "Make banner text",
                        enabled = offer.isNotBlank() && state.busyTool.isEmpty(),
                        onClick = {
                            onBanner(offer.trim()) { text, err -> if (err == null) bannerResult = text else onMessage(err) }
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                    bannerResult?.let { ResultBox(it) }
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}

// ---------------------------------------------------------------- Users
@Composable
fun UsersScreen(
    state: LoadState<UsersResponse>,
    onAddWebsiteUser: (WebsiteUserRequest, (String?) -> Unit) -> Unit,
    onAddNormalUser: () -> Unit,
    onUserClick: (ShopUserDto) -> Unit,
    onRetry: () -> Unit,
    onBack: () -> Unit,
    onMessage: (String) -> Unit
) {
    var tab by remember { mutableStateOf("all") }
    var query by remember { mutableStateOf("") }
    var showAdd by remember { mutableStateOf(false) }
    var wName by remember { mutableStateOf("") }
    var wPhone by remember { mutableStateOf("") }
    var wEmail by remember { mutableStateOf("") }
    var addError by remember { mutableStateOf<String?>(null) }
    val stats = state.data?.stats
    val shown = remember(state.data, tab, query) { filterUsers(state.data?.users ?: emptyList(), tab, query) }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar(
            "Users",
            if (stats != null) "${stats.total} users · ${stats.website} website · ${stats.normal} normal" else "Website + normal customers together",
            onBack
        )
        Column(Modifier.padding(horizontal = 14.dp)) {
            OutlinedTextField(value = query, onValueChange = { query = it }, placeholder = { Text("Search name, mobile or email") }, leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip("All Users", tab == "all") { tab = "all" }
                FilterChip("Website", tab == "website") { tab = "website" }
                FilterChip("Normal", tab == "normal") { tab = "normal" }
            }
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SecondaryButton(text = "+ Normal user", onClick = onAddNormalUser, modifier = Modifier.weight(1f))
                SecondaryButton(text = "+ Website user", onClick = { showAdd = !showAdd }, modifier = Modifier.weight(1f))
            }
            if (showAdd) {
                Spacer(Modifier.height(8.dp))
                AppCard {
                    Column {
                        Text("Add website user", style = MaterialTheme.typography.titleMedium)
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(value = wName, onValueChange = { wName = it }, label = { Text("Name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(value = wPhone, onValueChange = { wPhone = it.filter { c -> c.isDigit() }.take(15) }, label = { Text("Mobile") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone), modifier = Modifier.fillMaxWidth())
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(value = wEmail, onValueChange = { wEmail = it }, label = { Text("Email") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), modifier = Modifier.fillMaxWidth())
                        Text("Same mobile in Normal + Website becomes one user — no duplicate.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        if (addError != null) {
                            Spacer(Modifier.height(6.dp))
                            Text(addError!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                        }
                        Spacer(Modifier.height(8.dp))
                        PrimaryButton(
                            text = "Add user",
                            onClick = {
                                if (wName.isBlank() && wPhone.isBlank() && wEmail.isBlank()) {
                                    addError = "Write the name, mobile number or email"
                                } else {
                                    onAddWebsiteUser(WebsiteUserRequest(wName.trim(), wPhone.trim(), wEmail.trim())) { err ->
                                        if (err == null) {
                                            onMessage("User added ✓")
                                            showAdd = false; wName = ""; wPhone = ""; wEmail = ""; addError = null
                                        } else addError = err
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }
        }
        LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            when {
                state.loading && state.data == null -> item { LoadingBox("Loading users…") }
                state.error != null && state.data == null -> item { LoadErrorCard(state.error, onRetry) }
                shown.isEmpty() -> item { AppCard { EmptyState("No users here", "Website customers and khata customers will show together here.") } }
                else -> items(shown, key = { (it.partyId ?: 0).toString() + ":" + (it.customerId ?: 0) + ":" + it.phone }) { u ->
                    AppCard(onClick = { onUserClick(u) }) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(
                                Modifier.size(42.dp).clip(RoundedCornerShape(12.dp)).background(DokanlyColors.MaroonSoft),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(u.name.trim().firstOrNull()?.uppercase() ?: "?", color = DokanlyColors.Maroon, fontWeight = FontWeight.Bold, fontSize = 17.sp)
                            }
                            Spacer(Modifier.width(10.dp))
                            Column(Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(u.name.ifBlank { "Customer" }, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                                    Spacer(Modifier.width(6.dp))
                                    Pill(
                                        u.badge,
                                        when (u.type) { "both" -> DokanlyColors.GreenSoft; "website" -> DokanlyColors.BlueSoft; else -> DokanlyColors.GoldSoft },
                                        when (u.type) { "both" -> DokanlyColors.Green; "website" -> DokanlyColors.Blue; else -> DokanlyColors.GoldDark }
                                    )
                                }
                                Text(
                                    listOfNotNull(u.phone.ifBlank { null }, u.email.ifBlank { null }).joinToString(" · "),
                                    color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    listOfNotNull(
                                        if (u.orders > 0) "${u.orders} orders" else null,
                                        if (u.baki > 0) "Baki ${MoneyFmt.rs(u.baki)}" else null,
                                        if (u.coins > 0) "${u.coins.toLong()} Bcoin" else null
                                    ).joinToString(" · ").ifBlank { "No orders yet" },
                                    color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                                )
                            }
                            Text("›", color = DokanlyColors.Muted, fontSize = 24.sp)
                        }
                    }
                }
            }
            item { Spacer(Modifier.height(24.dp)) }
        }
    }
}

// ---------------------------------------------------------------- Online Store
@Composable
fun OnlineStoreScreen(
    me: MeResponse?,
    todayOrders: Int,
    openOrders: Int,
    todayOrdersAmount: Double,
    crowd: CrowdResponse?,
    onSaveSettings: (Map<String, String>, (String?) -> Unit) -> Unit,
    onOpenOrders: () -> Unit,
    onOpenItems: () -> Unit,
    onCoupons: () -> Unit,
    onBcoin: () -> Unit,
    onSettings: () -> Unit,
    onBack: () -> Unit,
    onMessage: (String) -> Unit
) {
    val context = LocalContext.current
    val storeUrl = me?.storeUrl ?: ""
    var storeOn by remember { mutableStateOf(me?.setting("store_on") != "0") }
    var vacationOn by remember { mutableStateOf(me?.setting("vacation_on") == "1") }
    var vacationNote by remember { mutableStateOf(me?.setting("vacation_note") ?: "") }
    var codOn by remember { mutableStateOf(me?.setting("cod_on") != "0") }
    var onlinePayOn by remember { mutableStateOf(me?.setting("online_pay_on") != "0") }
    var homeDeliveryOn by remember { mutableStateOf(me?.setting("home_delivery_on") == "1") }
    var autoAcceptOn by remember { mutableStateOf(me?.setting("auto_accept_on") == "1") }
    var saving by remember { mutableStateOf(false) }
    var loaded by remember { mutableStateOf(false) }
    LaunchedEffect(me) {
        if (me != null && !loaded) {
            storeOn = me.setting("store_on") != "0"
            vacationOn = me.setting("vacation_on") == "1"
            vacationNote = me.setting("vacation_note")
            codOn = me.setting("cod_on") != "0"
            onlinePayOn = me.setting("online_pay_on") != "0"
            homeDeliveryOn = me.setting("home_delivery_on") == "1"
            autoAcceptOn = me.setting("auto_accept_on") == "1"
            loaded = true
        }
    }

    @Composable
    fun ToggleRow(title: String, sub: String, checked: Boolean, onChange: (Boolean) -> Unit) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 4.dp)) {
            Column(Modifier.weight(1f)) {
                Text(title, fontWeight = FontWeight.Bold)
                if (sub.isNotBlank()) Text(sub, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
            }
            Switch(checked = checked, onCheckedChange = onChange, colors = SwitchDefaults.colors(checkedTrackColor = DokanlyColors.Maroon))
        }
    }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Online Store", "Your shop link, orders and store switches", onBack)
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
            AppCard {
                Column {
                    Text("Your store link", fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(4.dp))
                    Text(storeUrl.ifBlank { "Store link loading…" }, color = DokanlyColors.Maroon, style = MaterialTheme.typography.bodySmall)
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        SecondaryButton(text = "Copy", onClick = { copyToClipboard(context, "Store link", storeUrl); onMessage("Store link copied ✓") }, modifier = Modifier.weight(1f))
                        SecondaryButton(text = "Share", onClick = { shareText(context, "Order from ${me?.shop?.name ?: "our shop"} online: $storeUrl") }, modifier = Modifier.weight(1f))
                        SecondaryButton(text = "Open", onClick = { openUrl(context, storeUrl) }, modifier = Modifier.weight(1f))
                    }
                }
            }
            Spacer(Modifier.height(8.dp))
            AppCard {
                Column {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Column(Modifier.weight(1f)) {
                            Text("Orders today", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            Text(todayOrders.toString(), fontSize = 20.sp, fontWeight = FontWeight.Bold)
                        }
                        Column(Modifier.weight(1f)) {
                            Text("Open orders", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            Text(openOrders.toString(), fontSize = 20.sp, fontWeight = FontWeight.Bold, color = DokanlyColors.Orange)
                        }
                        Column(Modifier.weight(1f)) {
                            Text("Order value", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            MoneyText(todayOrdersAmount, size = 17)
                        }
                        Column(Modifier.weight(1f)) {
                            Text("Live now", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            Text(crowd?.liveCustomers?.toString() ?: "—", fontSize = 20.sp, fontWeight = FontWeight.Bold, color = DokanlyColors.Teal)
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    PrimaryButton(text = "See orders", onClick = onOpenOrders, modifier = Modifier.fillMaxWidth())
                }
            }
            SectionTitle("Store switches")
            AppCard {
                Column {
                    ToggleRow("Store is open", "Customers can see and order", storeOn) { storeOn = it }
                    ToggleRow("Vacation mode", "Orders paused, message shows to customers", vacationOn) { vacationOn = it }
                    if (vacationOn) {
                        OutlinedTextField(value = vacationNote, onValueChange = { vacationNote = it }, label = { Text("Vacation message") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        Spacer(Modifier.height(4.dp))
                    }
                    ToggleRow("Cash on Delivery", "", codOn) { codOn = it }
                    ToggleRow("Online payment", "UPI / gateway at checkout", onlinePayOn) { onlinePayOn = it }
                    ToggleRow("Home delivery", "", homeDeliveryOn) { homeDeliveryOn = it }
                    ToggleRow("Auto-accept orders", "New orders confirm by themselves", autoAcceptOn) { autoAcceptOn = it }
                    Spacer(Modifier.height(8.dp))
                    PrimaryButton(
                        text = if (saving) "Saving…" else "Save store settings",
                        enabled = !saving,
                        onClick = {
                            saving = true
                            onSaveSettings(
                                mapOf(
                                    "store_on" to if (storeOn) "1" else "0",
                                    "vacation_on" to if (vacationOn) "1" else "0",
                                    "vacation_note" to vacationNote.trim(),
                                    "cod_on" to if (codOn) "1" else "0",
                                    "online_pay_on" to if (onlinePayOn) "1" else "0",
                                    "home_delivery_on" to if (homeDeliveryOn) "1" else "0",
                                    "auto_accept_on" to if (autoAcceptOn) "1" else "0"
                                )
                            ) { err ->
                                saving = false
                                if (err == null) onMessage("Store settings saved ✓") else onMessage(err)
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
            SectionTitle("Manage")
            AppCard {
                Column {
                    ManageRow("Items & stock", "Photos, prices and stock") { onOpenItems() }
                    DividerLine()
                    ManageRow("Coupons", "Offer codes for customers") { onCoupons() }
                    DividerLine()
                    ManageRow("Bcoin", "Customer coins and gifts") { onBcoin() }
                    DividerLine()
                    ManageRow("Store settings", "Delivery, payments, design and more") { onSettings() }
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}

@Composable
private fun ManageRow(title: String, sub: String, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().clickable { onClick() }.padding(vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, fontWeight = FontWeight.Bold)
            Text(sub, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
        }
        Text("›", color = DokanlyColors.Muted, fontSize = 24.sp)
    }
}
