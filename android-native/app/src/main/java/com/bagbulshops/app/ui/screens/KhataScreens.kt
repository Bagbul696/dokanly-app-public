package com.bagbulshops.app.ui.screens

import android.content.Context
import android.net.Uri
import android.provider.ContactsContract
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bagbulshops.app.data.api.DuesResponse
import com.bagbulshops.app.data.api.LedgerDto
import com.bagbulshops.app.data.api.PartyDetailResponse
import com.bagbulshops.app.data.local.PartyEntity
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.print.ReceiptPdf
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.AvatarCircle
import com.bagbulshops.app.ui.components.DividerLine
import com.bagbulshops.app.ui.components.EmptyState
import com.bagbulshops.app.ui.components.LoadingBox
import com.bagbulshops.app.ui.components.MoneyText
import com.bagbulshops.app.ui.components.Pill
import com.bagbulshops.app.ui.components.PrimaryButton
import com.bagbulshops.app.ui.components.SecondaryButton
import com.bagbulshops.app.ui.components.SheetHeader
import com.bagbulshops.app.ui.components.fmtDate
import com.bagbulshops.app.ui.components.fmtDateTime
import com.bagbulshops.app.ui.theme.DokanlyColors
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import kotlin.math.abs

/** Clean any typed/picked number to a 10-digit Indian mobile ("" if it cannot be one). */
fun cleanIndianPhone(raw: String): String {
    var digits = raw.filter { it.isDigit() }
    if (digits.length == 12 && digits.startsWith("91")) digits = digits.drop(2)
    if (digits.length == 11 && digits.startsWith("0")) digits = digits.drop(1)
    if (digits.length > 10) digits = digits.takeLast(10)
    return if (digits.length == 10) digits else ""
}

/**
 * Signed "you will get" amount for a party: positive = you will get (red),
 * negative = you will give (green), zero = clear.
 * Customer balance > 0 means the customer owes you; supplier balance > 0 means you owe them.
 */
private fun willGetAmount(type: String, balance: Double): Double =
    if (type == "supplier") -balance else balance

private fun relativeLastEntry(at: Long): String {
    if (at <= 0) return ""
    val now = Calendar.getInstance()
    val then = Calendar.getInstance().apply { timeInMillis = at }
    fun dayStart(c: Calendar): Long = (c.clone() as Calendar).apply {
        set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
    }.timeInMillis
    val days = ((dayStart(now) - dayStart(then)) / 86_400_000L).toInt()
    return when {
        days <= 0 -> "today"
        days == 1 -> "yesterday"
        days < 7 -> "$days days ago"
        days < 14 -> "1 week ago"
        days < 30 -> "${days / 7} weeks ago"
        else -> fmtDate(at)
    }
}

@Composable
fun KhataScreen(
    parties: List<PartyEntity>,
    dues: DuesResponse?,
    onPartyClick: (Long) -> Unit,
    onAddParty: (type: String, name: String, phone: String, opening: Double?, gstin: String) -> Unit,
    saving: Boolean,
    initialTab: String = "customers"
) {
    var tab by remember(initialTab) { mutableStateOf(initialTab) }
    var query by remember { mutableStateOf("") }
    var showAdd by remember { mutableStateOf(false) }

    val customers = parties.filter { it.type == "customer" }
    val suppliers = parties.filter { it.type == "supplier" }
    val willGet = parties.sumOf { willGetAmount(it.type, it.balance).coerceAtLeast(0.0) }
    val willGive = parties.sumOf { (-willGetAmount(it.type, it.balance)).coerceAtLeast(0.0) }

    val shown = remember(parties, tab, query) {
        val base = when (tab) {
            "customers" -> customers
            "suppliers" -> suppliers
            else -> customers.filter { it.balance > 0 }
        }
        // Highest due first; clear (₹0) at the bottom.
        val sorted = base.sortedWith(
            compareBy<PartyEntity> { if (abs(it.balance) < 0.005) 1 else 0 }
                .thenByDescending { abs(it.balance) }
                .thenBy { it.name.lowercase() }
        )
        val q = query.trim().lowercase()
        if (q.isBlank()) sorted else sorted.filter { it.name.lowercase().contains(q) || it.phone.contains(q) }
    }

    Scaffold(
        containerColor = DokanlyColors.Bg,
        floatingActionButton = {
            FloatingActionButton(onClick = { showAdd = true }, containerColor = DokanlyColors.Maroon, contentColor = Color.White) {
                Icon(Icons.Filled.Add, contentDescription = "Add customer or supplier")
            }
        }
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding)) {
            Column(Modifier.padding(horizontal = 14.dp, vertical = 12.dp)) {
                Text("Khata", style = MaterialTheme.typography.titleLarge, color = DokanlyColors.Maroon)
                Text("Baki hisab — who will give, who will get", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                Spacer(Modifier.height(12.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    KhataSummaryCard("You will get ↑", willGet, DokanlyColors.Red, Modifier.weight(1f))
                    KhataSummaryCard("You will give ↓", willGive, DokanlyColors.Green, Modifier.weight(1f))
                }
                Spacer(Modifier.height(12.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip("Customers", tab == "customers") { tab = "customers" }
                    FilterChip("Suppliers", tab == "suppliers") { tab = "suppliers" }
                    FilterChip("Due & Ageing", tab == "due") { tab = "due" }
                }
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    placeholder = { Text("Search name or mobile") },
                    leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }
            LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (tab == "due" && dues != null && dues.customers.isNotEmpty()) {
                    item {
                        AppCard {
                            Column {
                                Text("Baki reminders", fontWeight = FontWeight.Bold)
                                Text("Tap a customer below to send a WhatsApp reminder or take payment.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                Spacer(Modifier.height(6.dp))
                                Text("Total due: ${MoneyFmt.rs(dues.total)} from ${dues.count} customers", color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
                if (shown.isEmpty()) {
                    item {
                        AppCard {
                            EmptyState(
                                when (tab) {
                                    "customers" -> "No customers yet"
                                    "suppliers" -> "No suppliers yet"
                                    else -> "No baki due"
                                },
                                when (tab) {
                                    "customers" -> "Customers appear here when you make a due bill, or tap + to add one."
                                    "suppliers" -> "Tap + to add a supplier you buy from."
                                    else -> "Nobody owes you money right now. Good!"
                                }
                            )
                        }
                    }
                }
                items(shown, key = { it.id }) { party ->
                    val signed = willGetAmount(party.type, party.balance)
                    val balanceColor = when {
                        signed > 0.005 -> DokanlyColors.Red
                        signed < -0.005 -> DokanlyColors.Green
                        else -> DokanlyColors.Muted
                    }
                    val balanceLabel = when {
                        signed > 0.005 -> "you will get"
                        signed < -0.005 -> "you will give"
                        else -> "clear"
                    }
                    val subLine = listOf(
                        party.phone.ifBlank { "No mobile" },
                        relativeLastEntry(party.lastAt)
                    ).filter { it.isNotBlank() }.joinToString(" · ")
                    AppCard(onClick = { onPartyClick(party.id) }) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            AvatarCircle(party.name.ifBlank { "?" })
                            Spacer(Modifier.width(10.dp))
                            Column(Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(party.name.ifBlank { "No name" }, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                                    if (party.blocked) {
                                        Spacer(Modifier.width(6.dp))
                                        Pill("Blocked", DokanlyColors.RedSoft, DokanlyColors.Red)
                                    }
                                }
                                Text(subLine, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                MoneyText(abs(party.balance), color = balanceColor)
                                Text(balanceLabel, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                }
                item { Spacer(Modifier.height(70.dp)) }
            }
        }
    }
    if (showAdd) {
        AddPartySheet(
            defaultType = if (tab == "suppliers") "supplier" else "customer",
            saving = saving,
            existingParties = parties,
            onClose = { showAdd = false },
            onSave = { type, name, phone, opening, gstin ->
                onAddParty(type, name, phone, opening, gstin)
                showAdd = false
            }
        )
    }
}

@Composable
private fun KhataSummaryCard(label: String, amount: Double, bg: Color, modifier: Modifier = Modifier) {
    Box(modifier.clip(RoundedCornerShape(16.dp)).background(bg).padding(horizontal = 14.dp, vertical = 12.dp)) {
        Column {
            Text(label, color = Color.White.copy(alpha = 0.9f), style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(2.dp))
            Text(MoneyFmt.rs(amount), color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Bold, maxLines = 1)
        }
    }
}

/** Read the one picked contact's name + first usable number. No contacts permission needed. */
private fun readPickedContact(context: Context, uri: Uri): Pair<String, String>? {
    return try {
        var contactId: String? = null
        var name = ""
        context.contentResolver.query(
            uri,
            arrayOf(ContactsContract.Contacts._ID, ContactsContract.Contacts.DISPLAY_NAME),
            null, null, null
        )?.use { cursor ->
            if (cursor.moveToFirst()) {
                contactId = cursor.getString(0)
                name = cursor.getString(1) ?: ""
            }
        }
        var phone = ""
        val id = contactId
        if (id != null) {
            context.contentResolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                arrayOf(ContactsContract.CommonDataKinds.Phone.NUMBER),
                ContactsContract.CommonDataKinds.Phone.CONTACT_ID + " = ?",
                arrayOf(id),
                null
            )?.use { cursor ->
                while (cursor.moveToNext()) {
                    val cleaned = cleanIndianPhone(cursor.getString(0) ?: "")
                    if (cleaned.isNotBlank()) {
                        phone = cleaned
                        break
                    }
                }
            }
        }
        if (name.isBlank() && phone.isBlank()) null else name.trim() to phone
    } catch (_: Exception) {
        null
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AddPartySheet(
    defaultType: String,
    saving: Boolean,
    onClose: () -> Unit,
    onSave: (type: String, name: String, phone: String, opening: Double?, gstin: String) -> Unit,
    existingParties: List<PartyEntity> = emptyList()
) {
    var type by remember { mutableStateOf(defaultType) }
    var name by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var openingText by remember { mutableStateOf("") }
    var gstin by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    val context = LocalContext.current

    fun duplicateFor(number: String): PartyEntity? {
        val cleaned = cleanIndianPhone(number)
        if (cleaned.isBlank()) return null
        return existingParties.firstOrNull { cleanIndianPhone(it.phone) == cleaned }
    }

    // System contact picker — single pick, no READ_CONTACTS permission.
    val pickContact = rememberLauncherForActivityResult(ActivityResultContracts.PickContact()) { uri ->
        if (uri != null) {
            val picked = readPickedContact(context, uri)
            if (picked == null) {
                error = "Could not read that contact. Type the name and number below."
            } else {
                val (pickedName, pickedPhone) = picked
                if (pickedName.isNotBlank()) name = pickedName
                if (pickedPhone.isNotBlank()) phone = pickedPhone
                val dup = duplicateFor(pickedPhone)
                error = when {
                    dup != null -> "${dup.name.ifBlank { "This number" }} is already in Khata with this number"
                    pickedPhone.isBlank() -> "That contact has no mobile number — type it below"
                    else -> null
                }
            }
        }
    }

    ModalBottomSheet(onDismissRequest = onClose) {
        Column(
            Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
                .verticalScroll(rememberScrollState())
        ) {
            SheetHeader("Add to Khata") { onClose() }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PayChip("Customer", type == "customer") { type = "customer" }
                PayChip("Supplier", type == "supplier") { type = "supplier" }
            }
            Spacer(Modifier.height(14.dp))
            Box(
                Modifier.fillMaxWidth().heightIn(min = 56.dp).clip(RoundedCornerShape(12.dp))
                    .background(DokanlyColors.Maroon).clickable { pickContact.launch(null) }
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                contentAlignment = Alignment.Center
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Filled.Person, contentDescription = null, tint = Color.White)
                    Spacer(Modifier.width(8.dp))
                    Text("Choose from Contacts", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                }
            }
            Text(
                "Pick from your phone contacts — name and number fill automatically",
                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall,
                textAlign = TextAlign.Center,
                modifier = Modifier.fillMaxWidth().padding(top = 6.dp)
            )
            Spacer(Modifier.height(12.dp))
            OutlinedTextField(value = name, onValueChange = { name = it; error = null }, label = { Text("Name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = phone,
                onValueChange = { phone = it.filter { c -> c.isDigit() }.take(15); error = null },
                label = { Text("Mobile number") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = openingText,
                onValueChange = { openingText = it },
                label = { Text("Opening balance ₹ (old baki, optional)") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = gstin,
                onValueChange = { gstin = it.uppercase().filter { c -> c.isLetterOrDigit() }.take(15) },
                label = { Text("GSTIN (optional, for B2B bills)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            if (error != null) {
                Spacer(Modifier.height(8.dp))
                Text(error!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(14.dp))
            PrimaryButton(
                text = if (saving) "Saving…" else "Save",
                enabled = !saving,
                onClick = {
                    val dup = duplicateFor(phone)
                    error = when {
                        name.trim().length < 2 -> "Enter a name"
                        phone.isNotBlank() && cleanIndianPhone(phone).isBlank() -> "Mobile number looks incomplete"
                        dup != null -> "${dup.name.ifBlank { "This number" }} is already in Khata with this number"
                        gstin.isNotBlank() && gstin.length != 15 -> "GSTIN must be 15 characters"
                        else -> null
                    }
                    if (error == null) {
                        val cleaned = cleanIndianPhone(phone)
                        onSave(type, name.trim(), cleaned.ifBlank { phone.trim() }, MoneyFmt.parse(openingText), gstin.trim().uppercase())
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(18.dp))
        }
    }
}

private fun entryKindLabel(kind: String): String = when (kind.lowercase()) {
    "gave" -> "Will Give"
    "got" -> "Will Get"
    "bill" -> "Bill (baki added)"
    "pay", "payment" -> "Payment received"
    "opening" -> "Opening balance"
    "void" -> "Bill voided"
    "purchase" -> "Purchase"
    "supplier_pay" -> "Paid to supplier"
    else -> kind.replaceFirstChar { it.uppercase() }.ifBlank { "Entry" }
}

/** Manual-entry kind for edit: keep gave/got when present, else derive from the sign. */
private fun entryEditKind(entry: LedgerDto): String = when (entry.kind.lowercase()) {
    "gave", "got" -> entry.kind.lowercase()
    else -> if (entry.amount >= 0) "gave" else "got"
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PartyDetailScreen(
    detail: PartyDetailResponse?,
    loading: Boolean,
    shopName: String,
    remindText: String?,
    saving: Boolean,
    onPay: (amount: Double, note: String?) -> Unit,
    onBack: () -> Unit,
    onMessage: (String) -> Unit,
    onSaveGstin: (String) -> Unit = {},
    onAddEntry: (kind: String, amount: Double, note: String?, at: Long, done: (String?) -> Unit) -> Unit = { _, _, _, _, done -> done(null) },
    onEditEntry: (entryId: Long, kind: String, amount: Double, note: String?, at: Long, done: (String?) -> Unit) -> Unit = { _, _, _, _, _, done -> done(null) },
    onDeleteEntry: (entryId: Long, done: (String?) -> Unit) -> Unit = { _, done -> done(null) }
) {
    val context = LocalContext.current
    var showGstin by remember { mutableStateOf(false) }
    var gstinText by remember { mutableStateOf("") }
    var gstinError by remember { mutableStateOf<String?>(null) }
    var newEntryKind by remember { mutableStateOf<String?>(null) }
    var editEntry by remember { mutableStateOf<LedgerDto?>(null) }

    val party = detail?.party
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) { Icon(Icons.Filled.ArrowBack, contentDescription = "Back") }
            Column(Modifier.weight(1f)) {
                Text(party?.name?.ifBlank { null } ?: "Khata", style = MaterialTheme.typography.titleLarge, color = DokanlyColors.Maroon, maxLines = 1, overflow = TextOverflow.Ellipsis)
                val sub = listOfNotNull(
                    party?.phone?.ifBlank { null },
                    party?.let { if (it.type == "supplier") "Supplier" else "Customer" }
                ).joinToString(" · ")
                if (sub.isNotBlank()) {
                    Text(sub, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
        when {
            loading -> LoadingBox("Loading khata…")
            detail?.party == null -> AppCard(Modifier.padding(14.dp)) { EmptyState("Not found", "This khata could not be loaded. Check your internet and try again.") }
            else -> {
                val party = detail.party!!
                val balance = detail.balance
                val signed = willGetAmount(party.type, balance)
                val balanceColor = when {
                    signed > 0.005 -> DokanlyColors.Red
                    signed < -0.005 -> DokanlyColors.Green
                    else -> DokanlyColors.Muted
                }
                val balanceLabel = when {
                    signed > 0.005 -> "You will get"
                    signed < -0.005 -> "You will give"
                    else -> "All clear"
                }
                // Running balance: server value when present, else computed oldest → newest.
                val runningFallback = remember(detail) {
                    if (detail.ledger.all { it.running != null }) emptyMap()
                    else {
                        var acc = 0.0
                        val map = mutableMapOf<Int, Double>()
                        for (i in detail.ledger.indices.reversed()) {
                            acc += detail.ledger[i].amount
                            map[i] = acc
                        }
                        map
                    }
                }
                Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
                    AppCard {
                        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                            AvatarCircle(party.name ?: "?", 52)
                            Spacer(Modifier.height(8.dp))
                            Text(balanceLabel, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodyMedium)
                            Text(MoneyFmt.rs(abs(balance)), color = balanceColor, fontSize = 34.sp, fontWeight = FontWeight.Bold)
                            if (detail.coins > 0) {
                                Spacer(Modifier.height(6.dp))
                                Pill("${detail.coins} Bcoin", DokanlyColors.GoldSoft, Color(0xFF92400E))
                            }
                            Spacer(Modifier.height(12.dp))
                            if (!party.phone.isNullOrBlank() && abs(balance) > 0.005) {
                                SecondaryButton(
                                    text = "WhatsApp Reminder",
                                    onClick = {
                                        // Opens WhatsApp with the message filled in — never auto-sends.
                                        val text = if (signed > 0.005 && party.type == "customer") {
                                            remindText?.ifBlank { null }
                                                ?: "Namaste ${party.name ?: ""}, your baki at $shopName is ${MoneyFmt.rs(abs(balance))}. Please pay when possible. Thank you!"
                                        } else if (signed > 0.005) {
                                            "Namaste ${party.name ?: ""}, ${MoneyFmt.rs(abs(balance))} is to be received by $shopName. Please confirm. Thank you!"
                                        } else {
                                            "Namaste ${party.name ?: ""}, ${MoneyFmt.rs(abs(balance))} is to be given to you from $shopName. Thank you!"
                                        }
                                        ReceiptPdf.whatsappText(context, party.phone, text)
                                    },
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Spacer(Modifier.height(10.dp))
                            }
                            SecondaryButton(
                                text = "Share statement",
                                onClick = {
                                    val text = buildString {
                                        append("*$shopName — Khata Statement*\n")
                                        append("${party.name ?: ""}\n")
                                        detail.ledger.take(30).forEach { l ->
                                            append("${fmtDate(l.at)} · ${entryKindLabel(l.kind)} · ${MoneyFmt.rs(abs(l.amount))}${l.note?.let { " · $it" } ?: ""}\n")
                                        }
                                        append("$balanceLabel: ${MoneyFmt.rs(abs(balance))}")
                                    }
                                    val phone = party.phone ?: ""
                                    if (phone.isNotBlank()) ReceiptPdf.whatsappText(context, phone, text)
                                    else ReceiptPdf.shareText(context, text, "Khata statement")
                                },
                                modifier = Modifier.fillMaxWidth()
                            )
                            Spacer(Modifier.height(12.dp))
                            DividerLine()
                            Spacer(Modifier.height(10.dp))
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
                                Column(Modifier.weight(1f)) {
                                    Text("GSTIN", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                    Text(party.gstin?.ifBlank { null } ?: "Not set — bills count as B2C", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodyMedium)
                                }
                                SecondaryButton(text = if (party.gstin.isNullOrBlank()) "Set GSTIN" else "Change", onClick = {
                                    gstinText = party.gstin ?: ""
                                    gstinError = null
                                    showGstin = true
                                })
                            }
                        }
                    }
                    Spacer(Modifier.height(14.dp))
                    Text("Entries", style = MaterialTheme.typography.titleMedium, color = DokanlyColors.Maroon, modifier = Modifier.padding(bottom = 8.dp))
                    if (detail.ledger.isEmpty()) {
                        AppCard { EmptyState("No entries yet", "Use WILL GIVE or WILL GET below to add the first entry.") }
                    } else {
                        val indexed = detail.ledger.withIndex().toList()
                        val byDate = indexed.groupBy { fmtDate(it.value.at).ifBlank { "No date" } }
                        byDate.forEach { (dateLabel, entries) ->
                            Text(dateLabel, color = DokanlyColors.Muted, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(vertical = 6.dp))
                            AppCard {
                                Column {
                                    entries.forEachIndexed { pos, indexedEntry ->
                                        val entry = indexedEntry.value
                                        if (pos > 0) DividerLine()
                                        val running = entry.running ?: runningFallback[indexedEntry.index]
                                        Row(
                                            Modifier.fillMaxWidth()
                                                .clickable {
                                                    if (entry.id != null && entry.id > 0) editEntry = entry
                                                    else onMessage("This entry cannot be edited")
                                                }
                                                .padding(vertical = 8.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Column(Modifier.weight(1f)) {
                                                Text(
                                                    entry.note?.ifBlank { null } ?: entryKindLabel(entry.kind),
                                                    fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis
                                                )
                                                Text(
                                                    listOfNotNull(
                                                        entryKindLabel(entry.kind),
                                                        fmtDateTime(entry.at).ifBlank { null },
                                                        entry.ref?.ifBlank { null }
                                                    ).joinToString(" · "),
                                                    color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall,
                                                    maxLines = 1, overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                            Column(horizontalAlignment = Alignment.End) {
                                                MoneyText(
                                                    abs(entry.amount),
                                                    color = if (entry.amount >= 0) DokanlyColors.Red else DokanlyColors.Green
                                                )
                                                if (running != null) {
                                                    Text(
                                                        "Balance ${MoneyFmt.rs(running)}",
                                                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                                                    )
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                            Spacer(Modifier.height(8.dp))
                        }
                        Text(
                            "Tap an entry to edit or delete it. Bill and payment entries cannot be changed here.",
                            color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                        )
                    }
                    Spacer(Modifier.height(16.dp))
                }
                // Bagbul's exact order/colours: WILL GIVE first (left, green), WILL GET after (right, red).
                Row(
                    Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    KhataEntryButton(
                        label = "WILL GIVE ₹",
                        bg = DokanlyColors.Green,
                        enabled = !saving,
                        modifier = Modifier.weight(1f),
                        onClick = { newEntryKind = "gave" }
                    )
                    KhataEntryButton(
                        label = "WILL GET ₹",
                        bg = DokanlyColors.Red,
                        enabled = !saving,
                        modifier = Modifier.weight(1f),
                        onClick = { newEntryKind = "got" }
                    )
                }
            }
        }
    }

    val kind = newEntryKind
    if (kind != null) {
        KhataEntrySheet(
            title = if (kind == "gave") "WILL GIVE ₹" else "WILL GET ₹",
            accent = if (kind == "gave") DokanlyColors.Green else DokanlyColors.Red,
            initialAmount = "",
            initialNote = "",
            initialAt = System.currentTimeMillis(),
            allowDelete = false,
            onClose = { newEntryKind = null },
            onSave = { amount, note, at, done ->
                onAddEntry(kind, amount, note, at) { err ->
                    if (err == null) {
                        newEntryKind = null
                        onMessage("Entry saved")
                    }
                    done(err)
                }
            },
            onDelete = { done -> done(null) }
        )
    }

    val editing = editEntry
    if (editing != null && editing.id != null) {
        val editKind = entryEditKind(editing)
        KhataEntrySheet(
            title = "Edit Entry",
            accent = if (editKind == "gave") DokanlyColors.Green else DokanlyColors.Red,
            initialAmount = if (abs(editing.amount) % 1.0 == 0.0) abs(editing.amount).toLong().toString() else abs(editing.amount).toString(),
            initialNote = editing.note ?: "",
            initialAt = if (editing.at > 0) editing.at else System.currentTimeMillis(),
            allowDelete = true,
            onClose = { editEntry = null },
            onSave = { amount, note, at, done ->
                onEditEntry(editing.id, editKind, amount, note, at) { err ->
                    if (err == null) {
                        editEntry = null
                        onMessage("Entry updated")
                    }
                    done(err)
                }
            },
            onDelete = { done ->
                onDeleteEntry(editing.id) { err ->
                    if (err == null) {
                        editEntry = null
                        onMessage("Entry deleted")
                    }
                    done(err)
                }
            }
        )
    }

    if (showGstin) {
        ModalBottomSheet(onDismissRequest = { showGstin = false }) {
            Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                SheetHeader("GSTIN") { showGstin = false }
                Text(
                    "With a GSTIN, this customer's bills count as B2B in your GST report.",
                    color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                )
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = gstinText,
                    onValueChange = { gstinText = it.uppercase().filter { c -> c.isLetterOrDigit() }.take(15); gstinError = null },
                    label = { Text("GSTIN (15 characters)") },
                    placeholder = { Text("19ABCDE1234F1Z5") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                if (gstinError != null) {
                    Spacer(Modifier.height(8.dp))
                    Text(gstinError!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                }
                Spacer(Modifier.height(14.dp))
                PrimaryButton(
                    text = if (saving) "Saving…" else "Save GSTIN",
                    enabled = !saving,
                    onClick = {
                        gstinError = if (gstinText.length != 15) "GSTIN must be 15 characters" else null
                        if (gstinError == null) {
                            onSaveGstin(gstinText)
                            showGstin = false
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(18.dp))
            }
        }
    }
}

@Composable
private fun KhataEntryButton(label: String, bg: Color, enabled: Boolean, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Box(
        modifier.heightIn(min = 64.dp).clip(RoundedCornerShape(14.dp))
            .background(if (enabled) bg else bg.copy(alpha = 0.5f))
            .clickable(enabled = enabled) { onClick() }
            .padding(horizontal = 10.dp, vertical = 12.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(label, color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.Bold, maxLines = 1)
            Text("Tap to add entry", color = Color.White.copy(alpha = 0.85f), style = MaterialTheme.typography.bodySmall)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun KhataEntrySheet(
    title: String,
    accent: Color,
    initialAmount: String,
    initialNote: String,
    initialAt: Long,
    allowDelete: Boolean,
    onClose: () -> Unit,
    onSave: (amount: Double, note: String?, at: Long, done: (String?) -> Unit) -> Unit,
    onDelete: (done: (String?) -> Unit) -> Unit
) {
    val dateFmt = remember { SimpleDateFormat("yyyy-MM-dd", Locale.ENGLISH) }
    var amountText by remember { mutableStateOf(initialAmount) }
    var noteText by remember { mutableStateOf(initialNote) }
    var dateText by remember { mutableStateOf(dateFmt.format(Date(initialAt))) }
    var error by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var showDeleteConfirm by remember { mutableStateOf(false) }

    fun parseDateMs(): Long? {
        val parsed = try {
            SimpleDateFormat("yyyy-MM-dd", Locale.ENGLISH).apply { isLenient = false }
                .parse(dateText.trim())
        } catch (_: Exception) {
            null
        } ?: return null
        // Noon local time, so the date never shifts a day in any timezone.
        return Calendar.getInstance().apply {
            time = parsed
            set(Calendar.HOUR_OF_DAY, 12); set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        }.timeInMillis
    }

    ModalBottomSheet(onDismissRequest = onClose) {
        Column(Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
            SheetHeader(title) { onClose() }
            OutlinedTextField(
                value = amountText,
                onValueChange = { amountText = it; error = null },
                label = { Text("Amount ₹ *") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = noteText,
                onValueChange = { noteText = it; error = null },
                label = { Text("Note (e.g. Saree baki)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = dateText,
                onValueChange = { dateText = it; error = null },
                label = { Text("Date (yyyy-mm-dd)") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PayChip("Today", dateText == dateFmt.format(Date())) { dateText = dateFmt.format(Date()); error = null }
                PayChip("Yesterday", false) {
                    val cal = Calendar.getInstance().apply { add(Calendar.DAY_OF_YEAR, -1) }
                    dateText = dateFmt.format(cal.time); error = null
                }
            }
            if (error != null) {
                Spacer(Modifier.height(10.dp))
                Text(error!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(14.dp))
            Box(
                Modifier.fillMaxWidth().heightIn(min = 56.dp).clip(RoundedCornerShape(12.dp))
                    .background(if (busy) accent.copy(alpha = 0.5f) else accent)
                    .clickable(enabled = !busy) {
                        val amount = MoneyFmt.parse(amountText)
                        val at = parseDateMs()
                        error = when {
                            amount == null || amount <= 0 -> "Enter an amount above ₹0"
                            at == null -> "Date must be yyyy-mm-dd, like 2026-12-15"
                            else -> null
                        }
                        if (error == null && amount != null && at != null) {
                            busy = true
                            onSave(amount, noteText.trim().ifBlank { null }, at) { err ->
                                busy = false
                                if (err != null) error = err
                            }
                        }
                    }
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(if (busy) "Saving…" else "Save", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Bold)
            }
            if (allowDelete) {
                Spacer(Modifier.height(10.dp))
                SecondaryButton(
                    text = "Delete Entry",
                    enabled = !busy,
                    onClick = { showDeleteConfirm = true },
                    modifier = Modifier.fillMaxWidth()
                )
            }
            Spacer(Modifier.height(18.dp))
        }
    }

    if (showDeleteConfirm) {
        AlertDialog(
            onDismissRequest = { showDeleteConfirm = false },
            title = {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Delete this entry?", modifier = Modifier.weight(1f), fontWeight = FontWeight.Bold)
                    IconButton(onClick = { showDeleteConfirm = false }) {
                        Icon(Icons.Filled.Close, contentDescription = "Close")
                    }
                }
            },
            text = { Text("The balance will change. Bill and payment entries cannot be deleted — the server will refuse those.") },
            confirmButton = {
                PrimaryButton(
                    text = if (busy) "Deleting…" else "Delete",
                    enabled = !busy,
                    onClick = {
                        busy = true
                        onDelete { err ->
                            busy = false
                            showDeleteConfirm = false
                            if (err != null) error = err
                        }
                    }
                )
            },
            dismissButton = {
                SecondaryButton(text = "Cancel", onClick = { showDeleteConfirm = false })
            }
        )
    }
}
