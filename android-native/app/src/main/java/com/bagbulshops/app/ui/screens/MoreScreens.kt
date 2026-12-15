package com.bagbulshops.app.ui.screens

import android.Manifest
import android.bluetooth.BluetoothDevice
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountBalanceWallet
import androidx.compose.material.icons.filled.Apps
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.ArrowDownward
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material.icons.filled.Assessment
import androidx.compose.material.icons.filled.AssignmentReturn
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.Bluetooth
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.CreditCard
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Help
import androidx.compose.material.icons.filled.HourglassEmpty
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.Label
import androidx.compose.material.icons.filled.LocalOffer
import androidx.compose.material.icons.filled.LocalShipping
import androidx.compose.material.icons.filled.Logout
import androidx.compose.material.icons.filled.MenuBook
import androidx.compose.material.icons.filled.Nightlight
import androidx.compose.material.icons.filled.OpenInBrowser
import androidx.compose.material.icons.filled.People
import androidx.compose.material.icons.filled.Print
import androidx.compose.material.icons.filled.Receipt
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.ShoppingBag
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material.icons.filled.Toll
import androidx.compose.material.icons.filled.Warning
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
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.bagbulshops.app.data.api.MeResponse
import com.bagbulshops.app.print.PrintResult
import com.bagbulshops.app.print.ThermalPrinter
import com.bagbulshops.app.ui.GoogleTokenResult
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.AvatarCircle
import com.bagbulshops.app.ui.components.DividerLine
import com.bagbulshops.app.ui.components.InfoRow
import com.bagbulshops.app.ui.components.Pill
import com.bagbulshops.app.ui.components.PrimaryButton
import com.bagbulshops.app.ui.components.SecondaryButton
import com.bagbulshops.app.ui.components.SectionTitle
import com.bagbulshops.app.ui.findActivity
import com.bagbulshops.app.ui.requestGoogleIdToken
import com.bagbulshops.app.ui.theme.DokanlyColors
import kotlinx.coroutines.launch

@Composable
fun MenuRow(icon: ImageVector, title: String, subtitle: String, trailing: @Composable (() -> Unit)? = null, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).clickable { onClick() }.padding(vertical = 10.dp, horizontal = 4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(icon, contentDescription = null, tint = DokanlyColors.Maroon, modifier = Modifier.size(24.dp))
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(title, fontWeight = FontWeight.Bold)
            if (subtitle.isNotBlank()) Text(subtitle, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
        }
        if (trailing != null) trailing() else Text("›", color = DokanlyColors.Muted)
    }
}

@Composable
fun ToolsScreen(
    onLowStock: () -> Unit,
    onStockInOut: () -> Unit,
    onLabels: () -> Unit,
    onItems: () -> Unit,
    onOrders: () -> Unit,
    onOpenWeb: (String) -> Unit,
    onMoney: () -> Unit = {},
    onPaymentIn: () -> Unit = {},
    onPaymentOut: () -> Unit = {},
    onExpenses: () -> Unit = {},
    onDayClose: () -> Unit = {},
    onPurchaseNew: () -> Unit = {},
    onPurchases: () -> Unit = {},
    onSupplierOrders: () -> Unit = {},
    onSuppliers: () -> Unit = {},
    onReports: () -> Unit = {},
    onGstReport: () -> Unit = {},
    onCaReports: () -> Unit = {},
    onDeadStock: () -> Unit = {},
    onAgeing: () -> Unit = {},
    onReturns: () -> Unit = {},
    onEmi: () -> Unit = {},
    onPaymentsHistory: () -> Unit = {},
    onOnlineStore: () -> Unit = {},
    onBcoin: () -> Unit = {},
    onCoupons: () -> Unit = {},
    onAiTools: () -> Unit = {},
    onUsers: () -> Unit = {},
    onQuotations: () -> Unit = {},
    onPoster: () -> Unit = {},
    onCombos: () -> Unit = {},
    onSales: () -> Unit = {},
    onAbandonedCarts: () -> Unit = {},
    onReferrals: () -> Unit = {}
) {
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg).verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
        Text("Tools", style = MaterialTheme.typography.titleLarge, color = DokanlyColors.Maroon, modifier = Modifier.padding(top = 12.dp))
        Text("All your shop tools, grouped", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
        SectionTitle("Money")
        AppCard {
            Column {
                MenuRow(Icons.Filled.AccountBalanceWallet, "Money / Cash Book", "Payment in/out, expenses, day-by-day balance") { onMoney() }
                DividerLine()
                MenuRow(Icons.Filled.ArrowDownward, "Payment In", "Take payment from a customer") { onPaymentIn() }
                DividerLine()
                MenuRow(Icons.Filled.ArrowUpward, "Payment Out", "Pay a supplier") { onPaymentOut() }
                DividerLine()
                MenuRow(Icons.Filled.Receipt, "Expenses", "Rent, electricity, tea and other kharcha") { onExpenses() }
                DividerLine()
                MenuRow(Icons.Filled.Nightlight, "Day Close", "Count cash and close the day") { onDayClose() }
                DividerLine()
                MenuRow(Icons.Filled.CreditCard, "UPI Payments", "Collected payments — waiting, paid and old") { onPaymentsHistory() }
            }
        }
        SectionTitle("Purchases & Suppliers")
        AppCard {
            Column {
                MenuRow(Icons.Filled.ShoppingCart, "New Purchase", "Stock you bought — paid or baki") { onPurchaseNew() }
                DividerLine()
                MenuRow(Icons.Filled.Receipt, "Purchases", "All past purchases") { onPurchases() }
                DividerLine()
                MenuRow(Icons.Filled.LocalShipping, "Supplier Orders", "Order stock on WhatsApp, with your OK") { onSupplierOrders() }
                DividerLine()
                MenuRow(Icons.Filled.MenuBook, "Suppliers", "Supplier khata and balances") { onSuppliers() }
            }
        }
        SectionTitle("GST & Reports")
        AppCard {
            Column {
                MenuRow(Icons.Filled.BarChart, "Reports", "Sales, profit, busy hours, stock value") { onReports() }
                DividerLine()
                MenuRow(Icons.Filled.Description, "GST Report", "GSTR-1, GSTR-3B, HSN summary") { onGstReport() }
                DividerLine()
                MenuRow(Icons.Filled.Assessment, "CA Reports", "P&L, balance sheet, trial balance, CSV") { onCaReports() }
                DividerLine()
                MenuRow(Icons.Filled.HourglassEmpty, "Dead Stock", "Items not selling — money stuck") { onDeadStock() }
                DividerLine()
                MenuRow(Icons.Filled.HourglassEmpty, "Party Ageing", "How old is each baki?") { onAgeing() }
            }
        }
        SectionTitle("Returns & EMI")
        AppCard {
            Column {
                MenuRow(Icons.Filled.AssignmentReturn, "Returns", "Items customers brought back") { onReturns() }
                DividerLine()
                MenuRow(Icons.Filled.CreditCard, "EMI / Kisti", "Monthly instalments from due bills") { onEmi() }
            }
        }
        SectionTitle("Stock")
        AppCard {
            Column {
                MenuRow(Icons.Filled.Inventory2, "Items / Stock", "All items, prices and stock") { onItems() }
                DividerLine()
                MenuRow(Icons.Filled.Warning, "Low Stock", "What to reorder, out of stock first") { onLowStock() }
                DividerLine()
                MenuRow(Icons.Filled.Sync, "Stock In / Out", "Add purchase stock or adjust") { onStockInOut() }
                DividerLine()
                MenuRow(Icons.Filled.Label, "Barcode Labels", "Printable price + barcode labels") { onLabels() }
            }
        }
        SectionTitle("Selling")
        AppCard {
            Column {
                MenuRow(Icons.Filled.ShoppingBag, "Online Orders", "Accept, ship and deliver orders") { onOrders() }
                DividerLine()
                MenuRow(Icons.Filled.Storefront, "Online Store", "Store link, switches and order summary") { onOnlineStore() }
                DividerLine()
                MenuRow(Icons.Filled.Description, "Quotations", "Price estimates — convert to a bill") { onQuotations() }
                DividerLine()
                MenuRow(Icons.Filled.LocalOffer, "Coupons", "Offer codes for customers") { onCoupons() }
                DividerLine()
                MenuRow(Icons.Filled.LocalOffer, "Combos", "Bundle offers — items together at one price") { onCombos() }
                DividerLine()
                MenuRow(Icons.Filled.LocalOffer, "Sales", "Sale events — % off or flat off, storefront only") { onSales() }
                DividerLine()
                MenuRow(Icons.Filled.Print, "Counter Poster", "Print a QR poster for your shop counter") { onPoster() }
                DividerLine()
                MenuRow(Icons.Filled.Apps, "App Store", "Open in web app — install shop apps") { onOpenWeb("/app") }
            }
        }
        SectionTitle("Customers & Growth")
        AppCard {
            Column {
                MenuRow(Icons.Filled.People, "Users", "Website + normal customers together") { onUsers() }
                DividerLine()
                MenuRow(Icons.Filled.ShoppingCart, "Abandoned Carts", "Customers who left items — message them on WhatsApp") { onAbandonedCarts() }
                DividerLine()
                MenuRow(Icons.Filled.People, "Referrals", "Refer-a-friend rewards and customer codes") { onReferrals() }
                DividerLine()
                MenuRow(Icons.Filled.Toll, "Bcoin", "Customer coins, balance and gifts") { onBcoin() }
                DividerLine()
                MenuRow(Icons.Filled.AutoAwesome, "AI Tools", "Smart sale ideas, descriptions and replies") { onAiTools() }
            }
        }
        Spacer(Modifier.height(24.dp))
    }
}

@Composable
fun MoreScreen(
    me: MeResponse?,
    pendingSyncCount: Int,
    onSwitchBusiness: () -> Unit,
    onSettings: () -> Unit,
    onPrinter: () -> Unit,
    onHelp: () -> Unit,
    onAbout: () -> Unit,
    onSyncNow: () -> Unit,
    onOpenWeb: (String) -> Unit,
    onLogout: () -> Unit,
    onOpenPendingSync: () -> Unit = {}
) {
    var confirmLogout by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg).verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
        Text("More", style = MaterialTheme.typography.titleLarge, color = DokanlyColors.Maroon, modifier = Modifier.padding(top = 12.dp))
        Spacer(Modifier.height(10.dp))
        AppCard {
            Row(verticalAlignment = Alignment.CenterVertically) {
                AvatarCircle(me?.shop?.name ?: "Dokanly", 52)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(me?.shop?.name ?: "Your shop", style = MaterialTheme.typography.titleMedium)
                    Text(me?.user?.mobile ?: "", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                    if (!me?.storeUrl.isNullOrBlank()) {
                        Text(me?.storeUrl ?: "", color = DokanlyColors.Maroon, style = MaterialTheme.typography.bodySmall, maxLines = 1)
                    }
                }
            }
        }
        SectionTitle("Shop")
        AppCard {
            Column {
                MenuRow(Icons.Filled.Business, "Switch business", "You have ${me?.businesses?.size ?: 1} business(es)") { onSwitchBusiness() }
                DividerLine()
                MenuRow(Icons.Filled.Settings, "Settings", "Shop name, UPI, phone and more") { onSettings() }
                DividerLine()
                MenuRow(Icons.Filled.Print, "Printer", "Bluetooth bill printer (58 / 80 mm)") { onPrinter() }
                DividerLine()
                MenuRow(Icons.Filled.OpenInBrowser, "Open web app", "Full Dokanly in your browser") { onOpenWeb("/app") }
            }
        }
        SectionTitle("Sync")
        AppCard {
            MenuRow(
                Icons.Filled.Sync,
                "Pending Sync",
                if (pendingSyncCount > 0) "$pendingSyncCount item(s) saved on phone — tap to sync" else "All synced — nothing waiting"
            ) { onOpenPendingSync() }
        }
        SectionTitle("Help")
        AppCard {
            Column {
                MenuRow(Icons.Filled.Help, "Help", "How to use Dokanly") { onHelp() }
                DividerLine()
                MenuRow(Icons.Filled.Info, "About", "Version and app info") { onAbout() }
            }
        }
        Spacer(Modifier.height(14.dp))
        SecondaryButton(text = "Log out", onClick = { confirmLogout = true }, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(24.dp))
    }
    if (confirmLogout) {
        AlertDialog(
            onDismissRequest = { confirmLogout = false },
            title = { Text("Log out?") },
            text = { Text("You can log in again with your mobile number and password. Bills saved on the phone stay on the phone until they sync.") },
            confirmButton = { PrimaryButton(text = "Yes, log out", onClick = { confirmLogout = false; onLogout() }) },
            dismissButton = { SecondaryButton(text = "Stay", onClick = { confirmLogout = false }) }
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SettingsScreen(
    me: MeResponse?,
    notifyOrders: Boolean,
    saving: Boolean,
    onSave: (Map<String, String>) -> Unit,
    onNotifyChange: (Boolean) -> Unit,
    onOpenWeb: (String) -> Unit,
    onBack: () -> Unit,
    notifyEmi: Boolean = true,
    onNotifyEmiChange: (Boolean) -> Unit = {},
    googleClientId: String = "",
    accountBusy: Boolean = false,
    onSaveEmail: (String, String) -> Unit = { _, _ -> },
    onLinkGoogle: (String) -> Unit = {},
    onGoogleError: (String) -> Unit = {},
    onPayTest: (String, (String) -> Unit) -> Unit = { _, _ -> },
    onGenerateAlertToken: ((String?, String?) -> Unit) -> Unit = {},
    onPasteAlert: (String, (String) -> Unit) -> Unit = { _, _ -> },
    onMessage: (String) -> Unit = {},
    payMonthInflow: Double = 0.0,
    payFamFee: Double = 0.0,
    payGmailLastAt: Long = 0,
    payGmailLastStatus: String = "",
    payTestState: com.bagbulshops.app.ui.PayViewModel.TestState = com.bagbulshops.app.ui.PayViewModel.TestState(),
    onFreeqrTest: () -> Unit = {},
    onUploadStampImage: (Uri, (Long, String?) -> Unit) -> Unit = { _, done -> done(0, "Stamp upload is not available here") }
) {
    val gateway = rememberGatewayFormState(me)
    var shopName by remember { mutableStateOf(me?.let { it.setting("shop_name").ifBlank { it.shop.name } } ?: "") }
    var upiId by remember { mutableStateOf(me?.setting("upi_id") ?: "") }
    var upiName by remember { mutableStateOf(me?.setting("upi_name") ?: "") }
    var whatsapp by remember { mutableStateOf(me?.setting("whatsapp") ?: "") }
    var gstOn by remember { mutableStateOf(me?.setting("gst_on") == "1") }
    var gstin by remember { mutableStateOf(me?.setting("gstin") ?: "") }
    var gstRateText by remember { mutableStateOf(me?.setting("gst_rate") ?: "") }
    var gstInclusive by remember { mutableStateOf(me?.setting("gst_inclusive") == "1") }
    var invoicePrefix by remember { mutableStateOf(me?.setting("invoice_prefix") ?: "") }
    var returnOn by remember { mutableStateOf(me?.setting("return_on") != "0") }
    var returnDaysText by remember { mutableStateOf(me?.setting("return_days")?.ifBlank { "7" } ?: "7") }
    // v3.5.0 bill design + store features
    var a4Design by remember { mutableStateOf("classic") }
    var thermalDesign by remember { mutableStateOf("pos80") }
    var stampStyle by remember { mutableStateOf("round") }
    var stampImgRound by remember { mutableStateOf("") }
    var stampImgRect by remember { mutableStateOf("") }
    var stampUploading by remember { mutableStateOf(false) }
    var stampTargetRect by remember { mutableStateOf(false) }
    var googleReviewLink by remember { mutableStateOf("") }
    var reviewQrOn by remember { mutableStateOf(true) }
    var comboOn by remember { mutableStateOf(true) }
    var freeBarOn by remember { mutableStateOf(true) }
    var shipFreeAboveText by remember { mutableStateOf("") }
    var priceDropOn by remember { mutableStateOf(true) }
    var priceDropMinText by remember { mutableStateOf("0") }
    var cartRemindOn by remember { mutableStateOf(true) }
    var cartRemindHoursText by remember { mutableStateOf("4") }
    var saleAnnounceOn by remember { mutableStateOf(true) }
    var birthdayOn by remember { mutableStateOf(true) }
    var birthdayKind by remember { mutableStateOf("coins") }
    var birthdayCoinsText by remember { mutableStateOf("50") }
    var birthdayCouponPctText by remember { mutableStateOf("10") }
    var birthdayCouponDaysText by remember { mutableStateOf("7") }
    var referFriendCoinsText by remember { mutableStateOf("") }
    var labelShopnameOn by remember { mutableStateOf(true) }
    var deadDays by remember { mutableStateOf(60) }
    var deadOffPctText by remember { mutableStateOf("15") }
    var posterHeadline by remember { mutableStateOf("") }
    var posterDealOn by remember { mutableStateOf(true) }
    var posterSize by remember { mutableStateOf("a4") }
    var deliverySlotOn by remember { mutableStateOf(false) }
    var slotDaysAheadText by remember { mutableStateOf("2") }
    var slotLinesText by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    // Guarded like ItemEdit/PayScreens: screenshot tests compose without an activity.
    val stampContext = androidx.compose.ui.platform.LocalContext.current
    val stampActivity = remember(stampContext) { stampContext.findActivity() }
    val stampLauncher = if (stampActivity != null) {
        rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
            if (uri != null) {
                stampUploading = true
                onUploadStampImage(uri) { id, err ->
                    stampUploading = false
                    if (id > 0) {
                        if (stampTargetRect) stampImgRect = id.toString() else stampImgRound = id.toString()
                        onMessage("Stamp image added — tap Save settings")
                    } else {
                        error = err ?: "Stamp image could not be uploaded. Check internet and try again."
                    }
                }
            }
        }
    } else null
    var loaded by remember { mutableStateOf(false) }
    LaunchedEffect(me) {
        if (me != null && !loaded) {
            shopName = me.setting("shop_name").ifBlank { me.shop.name }
            upiId = me.setting("upi_id")
            upiName = me.setting("upi_name")
            whatsapp = me.setting("whatsapp")
            gstOn = me.setting("gst_on") == "1"
            gstin = me.setting("gstin")
            gstRateText = me.setting("gst_rate")
            gstInclusive = me.setting("gst_inclusive") == "1"
            invoicePrefix = me.setting("invoice_prefix")
            returnOn = me.setting("return_on") != "0"
            returnDaysText = me.setting("return_days").ifBlank { "7" }
            val opts = com.bagbulshops.app.domain.PrintOptions.fromMe(me)
            a4Design = opts.a4Design
            thermalDesign = opts.thermalDesign
            stampStyle = opts.stamp
            stampImgRound = me.setting("bill_stamp_img")
            stampImgRect = me.setting("bill_stamp_img_rect")
            googleReviewLink = me.setting("google_review_link")
            reviewQrOn = me.setting("review_qr_on") != "0"
            comboOn = me.setting("combo_on") != "0"
            freeBarOn = me.setting("free_bar_on") != "0"
            shipFreeAboveText = me.setting("ship_free_above")
            priceDropOn = me.setting("price_drop_on") != "0"
            priceDropMinText = me.setting("price_drop_min_pct").ifBlank { "0" }
            cartRemindOn = me.setting("cart_remind_on") != "0"
            cartRemindHoursText = me.setting("cart_remind_hours").ifBlank { "4" }
            saleAnnounceOn = me.setting("sale_announce_on") != "0"
            birthdayOn = me.setting("birthday_on") != "0"
            birthdayKind = me.setting("birthday_gift_kind").ifBlank { "coins" }
            birthdayCoinsText = me.setting("birthday_coins").ifBlank { "50" }
            birthdayCouponPctText = me.setting("birthday_coupon_pct").ifBlank { "10" }
            birthdayCouponDaysText = me.setting("birthday_coupon_days").ifBlank { "7" }
            referFriendCoinsText = me.setting("refer_friend_coins")
            labelShopnameOn = me.setting("label_shopname_on") != "0"
            deadDays = com.bagbulshops.app.domain.StoreFeatureMath.deadDays(me.setting("dead_days"))
            deadOffPctText = me.setting("dead_off_pct").ifBlank { "15" }
            posterHeadline = me.setting("poster_headline")
            posterDealOn = me.setting("poster_deal_on") != "0"
            posterSize = me.setting("poster_size").ifBlank { "a4" }.lowercase()
            deliverySlotOn = me.setting("delivery_slot_on") == "1"
            slotDaysAheadText = me.setting("slot_days_ahead").ifBlank { "2" }
            slotLinesText = com.bagbulshops.app.domain.SlotCodec.formatLines(
                com.bagbulshops.app.domain.SlotCodec.parseJson(me.setting("delivery_slots"))
            )
            loaded = true
        }
    }
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Settings", "Shop, GST and returns settings", onBack)
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
            AppCard {
                Column {
                    OutlinedTextField(value = shopName, onValueChange = { shopName = it }, label = { Text("Shop name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(value = upiId, onValueChange = { upiId = it }, label = { Text("UPI ID (for payment QR)") }, placeholder = { Text("yourshop@upi") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(value = upiName, onValueChange = { upiName = it }, label = { Text("UPI name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(value = whatsapp, onValueChange = { whatsapp = it.filter { c -> c.isDigit() }.take(15) }, label = { Text("Shop WhatsApp number") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                }
            }
            GatewaySettingsSection(
                state = gateway,
                shopSlug = me?.shop?.slug ?: "",
                onPayTest = onPayTest,
                onGenerateAlertToken = onGenerateAlertToken,
                onPasteAlert = onPasteAlert,
                onMessage = onMessage,
                monthInflow = payMonthInflow,
                famFee = payFamFee,
                gmailLastAt = payGmailLastAt,
                gmailLastStatus = payGmailLastStatus,
                testState = payTestState,
                onFreeqrTest = onFreeqrTest,
                onUpiScanned = { id, name ->
                    upiId = id
                    if (name.isNotBlank()) upiName = name
                }
            )
            SectionTitle("GST Setup")
            AppCard {
                Column {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("GST on bills", fontWeight = FontWeight.Bold)
                            Text("Bills get GST split (CGST + SGST) and invoice numbers.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        }
                        Switch(checked = gstOn, onCheckedChange = { gstOn = it; error = null }, colors = SwitchDefaults.colors(checkedTrackColor = DokanlyColors.Maroon))
                    }
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = gstin,
                        onValueChange = { gstin = it.uppercase().filter { c -> c.isLetterOrDigit() }.take(15); error = null },
                        label = { Text("Your GSTIN (15 characters)") },
                        placeholder = { Text("19ABCDE1234F1Z5") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(10.dp))
                    Text("GST rate %", color = DokanlyColors.Muted, style = MaterialTheme.typography.labelMedium)
                    Spacer(Modifier.height(6.dp))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("0", "5", "12", "18", "28").forEach { r ->
                            PayChip("$r%", gstRateText == r) { gstRateText = r; error = null }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(
                        value = gstRateText,
                        onValueChange = { gstRateText = it.filter { c -> c.isDigit() || c == '.' }.take(6); error = null },
                        label = { Text("GST rate (custom %)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(10.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Prices include GST", fontWeight = FontWeight.Bold)
                            Text("On: sell price already contains GST. Off: GST is added on top.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        }
                        Switch(checked = gstInclusive, onCheckedChange = { gstInclusive = it }, colors = SwitchDefaults.colors(checkedTrackColor = DokanlyColors.Maroon))
                    }
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = invoicePrefix,
                        onValueChange = { invoicePrefix = it.take(12) },
                        label = { Text("Invoice prefix (e.g. INV)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
            SectionTitle("Returns")
            AppCard {
                Column {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Accept returns", fontWeight = FontWeight.Bold)
                            Text("Customers can return items within the window below.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        }
                        Switch(checked = returnOn, onCheckedChange = { returnOn = it }, colors = SwitchDefaults.colors(checkedTrackColor = DokanlyColors.Maroon))
                    }
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = returnDaysText,
                        onValueChange = { returnDaysText = it.filter { c -> c.isDigit() }.take(3) },
                        label = { Text("Return window (days)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
            SectionTitle("Bill design")
            AppCard {
                Column {
                    Text("A4 bill design", fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(6.dp))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        com.bagbulshops.app.domain.BillDesigns.A4.forEach { (id, label) ->
                            PayChip(label, a4Design == id) { a4Design = id }
                        }
                    }
                    Spacer(Modifier.height(14.dp))
                    Text("Thermal bill design", fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(6.dp))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        com.bagbulshops.app.domain.BillDesigns.THERMAL.forEach { (id, label) ->
                            PayChip(label, thermalDesign == id) { thermalDesign = id }
                        }
                    }
                    Spacer(Modifier.height(14.dp))
                    Text("Shop stamp on bills", fontWeight = FontWeight.Bold)
                    Text("Your stamp image prints on PDF and thermal bills.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                    Spacer(Modifier.height(6.dp))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        com.bagbulshops.app.domain.BillDesigns.STAMPS.forEach { (id, label) ->
                            PayChip(label, stampStyle == id) { stampStyle = id }
                        }
                    }
                    if (stampStyle != "off") {
                        Spacer(Modifier.height(12.dp))
                        Text(
                            when {
                                stampStyle == "rect" && stampImgRect.isNotBlank() -> "Rectangular stamp image is set ✓"
                                stampStyle == "round" && stampImgRound.isNotBlank() -> "Round stamp image is set ✓"
                                else -> "No stamp image yet — add your stamp photo."
                            },
                            color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                        )
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            SecondaryButton(
                                text = if (stampUploading) "Uploading…" else "Add stamp image",
                                enabled = !stampUploading,
                                onClick = { stampTargetRect = stampStyle == "rect"; if (stampLauncher != null) stampLauncher.launch("image/*") else error = "Photo picker is not available here" },
                                modifier = Modifier.weight(1f)
                            )
                            if ((stampStyle == "rect" && stampImgRect.isNotBlank()) || (stampStyle == "round" && stampImgRound.isNotBlank())) {
                                SecondaryButton(
                                    text = "Remove",
                                    onClick = { if (stampStyle == "rect") stampImgRect = "" else stampImgRound = "" },
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                    }
                    Spacer(Modifier.height(14.dp))
                    OutlinedTextField(
                        value = googleReviewLink,
                        onValueChange = { googleReviewLink = it.trimStart().take(300); error = null },
                        label = { Text("Google review link") },
                        placeholder = { Text("https://g.page/r/...") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(10.dp))
                    SettingToggleRow("Google review QR on bills", "Customers scan and give your shop a review.", reviewQrOn) { reviewQrOn = it }
                }
            }
            SectionTitle("Store features")
            AppCard {
                Column {
                    SettingToggleRow("Combos", "Bundle offers like \"Buy 2 together\" on your store.", comboOn) { comboOn = it }
                    Spacer(Modifier.height(12.dp))
                    SettingToggleRow("Free delivery bar", "Shows \"Add ₹X more for free delivery\" in the cart.", freeBarOn) { freeBarOn = it }
                    Spacer(Modifier.height(8.dp))
                    NumSettingField(shipFreeAboveText, { shipFreeAboveText = it }, "Free delivery above ₹ (0 = off)")
                    Spacer(Modifier.height(12.dp))
                    SettingToggleRow("Price drop alert", "Tell customers when a price they watched goes down.", priceDropOn) { priceDropOn = it }
                    Spacer(Modifier.height(8.dp))
                    NumSettingField(priceDropMinText, { priceDropMinText = it }, "Alert only if drop is at least %")
                    Spacer(Modifier.height(12.dp))
                    SettingToggleRow("Cart reminder", "Remind customers who left items in the cart.", cartRemindOn) { cartRemindOn = it }
                    Spacer(Modifier.height(8.dp))
                    NumSettingField(cartRemindHoursText, { cartRemindHoursText = it }, "Remind after (hours)")
                    Spacer(Modifier.height(12.dp))
                    SettingToggleRow("Sale announcement", "Notify customers when a sale starts.", saleAnnounceOn) { saleAnnounceOn = it }
                    Spacer(Modifier.height(12.dp))
                    SettingToggleRow("Birthday gift", "Gift customers on their birthday.", birthdayOn) { birthdayOn = it }
                    if (birthdayOn) {
                        Spacer(Modifier.height(8.dp))
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            PayChip("Bcoin", birthdayKind == "coins") { birthdayKind = "coins" }
                            PayChip("Coupon", birthdayKind == "coupon") { birthdayKind = "coupon" }
                        }
                        Spacer(Modifier.height(8.dp))
                        if (birthdayKind == "coins") {
                            NumSettingField(birthdayCoinsText, { birthdayCoinsText = it }, "Birthday Bcoin gift")
                        } else {
                            NumSettingField(birthdayCouponPctText, { birthdayCouponPctText = it }, "Birthday coupon % off")
                            Spacer(Modifier.height(8.dp))
                            NumSettingField(birthdayCouponDaysText, { birthdayCouponDaysText = it }, "Coupon valid for (days)")
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    NumSettingField(referFriendCoinsText, { referFriendCoinsText = it }, "Refer-a-friend Bcoin (blank = use refer coins)")
                    Spacer(Modifier.height(12.dp))
                    SettingToggleRow("Shop name on labels", "Print your shop name on barcode labels.", labelShopnameOn) { labelShopnameOn = it }
                    Spacer(Modifier.height(12.dp))
                    Text("Dead stock check", fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(6.dp))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(30, 60, 90).forEach { d -> PayChip("$d days", deadDays == d) { deadDays = d } }
                    }
                    Spacer(Modifier.height(8.dp))
                    NumSettingField(deadOffPctText, { deadOffPctText = it }, "Dead stock sale discount % (14 days)")
                }
            }
            SectionTitle("Counter poster")
            AppCard {
                Column {
                    OutlinedTextField(
                        value = posterHeadline,
                        onValueChange = { posterHeadline = it.take(80) },
                        label = { Text("Poster headline") },
                        placeholder = { Text("Scan & shop online") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(10.dp))
                    SettingToggleRow("Show best deal on poster", "Adds your biggest discount line to the poster.", posterDealOn) { posterDealOn = it }
                    Spacer(Modifier.height(10.dp))
                    Text("Poster size", fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(6.dp))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        PayChip("A4", posterSize == "a4") { posterSize = "a4" }
                        PayChip("A5", posterSize == "a5") { posterSize = "a5" }
                    }
                    Spacer(Modifier.height(8.dp))
                    Text("Make the poster from Tools → Counter Poster.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                }
            }
            SectionTitle("Delivery slots")
            AppCard {
                Column {
                    SettingToggleRow("Delivery slots", "Customers pick a delivery time at checkout.", deliverySlotOn) { deliverySlotOn = it }
                    if (deliverySlotOn) {
                        Spacer(Modifier.height(10.dp))
                        NumSettingField(slotDaysAheadText, { slotDaysAheadText = it }, "Show slots for next (days)")
                        Spacer(Modifier.height(10.dp))
                        OutlinedTextField(
                            value = slotLinesText,
                            onValueChange = { slotLinesText = it; error = null },
                            label = { Text("Slots — one per line") },
                            placeholder = { Text("Morning | 08:00 | 11:00 | 20\nEvening | 17:00 | 20:00 | 15") },
                            modifier = Modifier.fillMaxWidth().height(120.dp)
                        )
                        Spacer(Modifier.height(6.dp))
                        Text(
                            "Format: Label | start | end | max orders. Max orders blank = no limit.",
                            color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                        )
                    }
                }
            }
            if (error != null) {
                Spacer(Modifier.height(10.dp))
                Text(error!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(14.dp))
            PrimaryButton(
                text = if (saving) "Saving…" else "Save settings",
                enabled = !saving,
                onClick = {
                    val rate = gstRateText.toDoubleOrNull()
                    val days = returnDaysText.toIntOrNull()
                    val parsedSlots = com.bagbulshops.app.domain.SlotCodec.parseLines(slotLinesText)
                    error = when {
                        gstOn && gstin.length != 15 -> "GSTIN must be 15 characters"
                        gstOn && (rate == null || rate < 0 || rate > 28) -> "GST rate must be 0 to 28"
                        days == null || days < 0 -> "Return window must be 0 days or more"
                        googleReviewLink.isNotBlank() && !googleReviewLink.startsWith("https://") -> "Google review link must start with https://"
                        deliverySlotOn && parsedSlots.isEmpty() -> "Add at least one delivery slot line, or turn slots off"
                        else -> gateway.validate(upiId.trim())
                    }
                    if (error == null) {
                        onSave(
                            mapOf(
                                "shop_name" to shopName.trim(),
                                "upi_id" to upiId.trim(),
                                "upi_name" to upiName.trim(),
                                "whatsapp" to whatsapp.trim(),
                                "gst_on" to if (gstOn) "1" else "0",
                                "gstin" to gstin.trim().uppercase(),
                                "gst_rate" to (rate?.let { if (it % 1.0 == 0.0) it.toLong().toString() else it.toString() } ?: "0"),
                                "gst_inclusive" to if (gstInclusive) "1" else "0",
                                "invoice_prefix" to invoicePrefix.trim(),
                                "return_on" to if (returnOn) "1" else "0",
                                "return_days" to (days ?: 7).toString(),
                                "bill_a4_design" to a4Design,
                                "bill_thermal_design" to thermalDesign,
                                "bill_stamp" to stampStyle,
                                "bill_stamp_img" to stampImgRound.trim(),
                                "bill_stamp_img_rect" to stampImgRect.trim(),
                                "google_review_link" to googleReviewLink.trim(),
                                "review_qr_on" to if (reviewQrOn) "1" else "0",
                                "combo_on" to if (comboOn) "1" else "0",
                                "free_bar_on" to if (freeBarOn) "1" else "0",
                                "ship_free_above" to (shipFreeAboveText.toDoubleOrNull()?.let { if (it % 1.0 == 0.0) it.toLong().toString() else it.toString() } ?: "0"),
                                "price_drop_on" to if (priceDropOn) "1" else "0",
                                "price_drop_min_pct" to (priceDropMinText.toIntOrNull()?.coerceIn(0, 90) ?: 0).toString(),
                                "cart_remind_on" to if (cartRemindOn) "1" else "0",
                                "cart_remind_hours" to (cartRemindHoursText.toIntOrNull()?.coerceIn(1, 168) ?: 4).toString(),
                                "sale_announce_on" to if (saleAnnounceOn) "1" else "0",
                                "birthday_on" to if (birthdayOn) "1" else "0",
                                "birthday_gift_kind" to birthdayKind,
                                "birthday_coins" to (birthdayCoinsText.toIntOrNull()?.coerceAtLeast(0) ?: 50).toString(),
                                "birthday_coupon_pct" to (birthdayCouponPctText.toIntOrNull()?.coerceIn(1, 90) ?: 10).toString(),
                                "birthday_coupon_days" to (birthdayCouponDaysText.toIntOrNull()?.coerceAtLeast(1) ?: 7).toString(),
                                "label_shopname_on" to if (labelShopnameOn) "1" else "0",
                                "dead_days" to deadDays.toString(),
                                "dead_off_pct" to (deadOffPctText.toIntOrNull()?.coerceIn(1, 90) ?: 15).toString(),
                                "poster_headline" to posterHeadline.trim(),
                                "poster_deal_on" to if (posterDealOn) "1" else "0",
                                "poster_size" to posterSize,
                                "delivery_slot_on" to if (deliverySlotOn) "1" else "0",
                                "slot_days_ahead" to (slotDaysAheadText.toIntOrNull()?.coerceIn(0, 7) ?: 2).toString(),
                                "delivery_slots" to com.bagbulshops.app.domain.SlotCodec.toJson(parsedSlots)
                            ) + gateway.toSettingsMap() +
                                // Blank means "same as refer coins" on the server — omit the key
                                // instead of saving 0, which would switch the friend reward off.
                                if (referFriendCoinsText.isBlank()) emptyMap()
                                else mapOf("refer_friend_coins" to referFriendCoinsText.trim())
                        )
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )
            SectionTitle("Notifications")
            AppCard {
                Column {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("New order alerts", fontWeight = FontWeight.Bold)
                            Text("Sound + notification when an online order arrives.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        }
                        Switch(checked = notifyOrders, onCheckedChange = onNotifyChange, colors = SwitchDefaults.colors(checkedTrackColor = DokanlyColors.Maroon))
                    }
                    Spacer(Modifier.height(12.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("EMI due reminders", fontWeight = FontWeight.Bold)
                            Text("Notification when an EMI instalment is due today, tomorrow or overdue.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        }
                        Switch(checked = notifyEmi, onCheckedChange = onNotifyEmiChange, colors = SwitchDefaults.colors(checkedTrackColor = DokanlyColors.Maroon))
                    }
                }
            }
            SectionTitle("Login & security")
            AppCard {
                Column {
                    Text("Log in with email or Google, not only your mobile number.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                    Spacer(Modifier.height(12.dp))
                    var loginEmail by remember(me?.user?.email) { mutableStateOf(me?.user?.email ?: "") }
                    var currentPassword by remember { mutableStateOf("") }
                    var emailError by remember { mutableStateOf<String?>(null) }
                    OutlinedTextField(
                        value = loginEmail,
                        onValueChange = { loginEmail = it.trimStart().take(80); emailError = null },
                        label = { Text("Login email") },
                        placeholder = { Text("you@example.com") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = currentPassword,
                        onValueChange = { currentPassword = it; emailError = null },
                        label = { Text("Current password") },
                        singleLine = true,
                        visualTransformation = androidx.compose.ui.text.input.PasswordVisualTransformation(),
                        keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Password),
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (emailError != null) {
                        Spacer(Modifier.height(8.dp))
                        Text(emailError!!, color = DokanlyColors.Red, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium)
                    }
                    Spacer(Modifier.height(12.dp))
                    PrimaryButton(
                        text = if (accountBusy) "Saving…" else "Save login email",
                        enabled = !accountBusy,
                        onClick = {
                            when {
                                !loginEmail.contains('@') || !loginEmail.contains('.') -> emailError = "Write a correct email"
                                currentPassword.isEmpty() -> emailError = "Enter your current password"
                                else -> onSaveEmail(loginEmail.trim(), currentPassword)
                            }
                        },
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(16.dp))
                    DividerLine()
                    Spacer(Modifier.height(12.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Google account", fontWeight = FontWeight.Bold)
                            Text(
                                if (me?.user?.googleLinked == true) "Linked — you can log in with Google." else "Not linked yet.",
                                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                            )
                        }
                        if (me?.user?.googleLinked == true) {
                            Text("Linked ✓", color = DokanlyColors.Green, fontWeight = FontWeight.Bold)
                        }
                    }
                    if (me?.user?.googleLinked != true) {
                        Spacer(Modifier.height(12.dp))
                        val context = androidx.compose.ui.platform.LocalContext.current
                        val scope = rememberCoroutineScope()
                        var linking by remember { mutableStateOf(false) }
                        Box(
                            Modifier.fillMaxWidth().height(52.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(Color.White)
                                .border(1.5.dp, DokanlyColors.Border, RoundedCornerShape(12.dp))
                                .clickable(enabled = !accountBusy && !linking && googleClientId.isNotBlank()) {
                                    val activity = context.findActivity()
                                    if (activity == null) onGoogleError("Google sign-in failed. Try again.")
                                    else {
                                        linking = true
                                        scope.launch {
                                            when (val r = requestGoogleIdToken(activity, googleClientId)) {
                                                is GoogleTokenResult.Ok -> onLinkGoogle(r.idToken)
                                                is GoogleTokenResult.Cancelled -> onGoogleError(r.message)
                                                is GoogleTokenResult.Failed -> onGoogleError(r.message)
                                            }
                                            linking = false
                                        }
                                    }
                                },
                            contentAlignment = Alignment.Center
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                if (linking) {
                                    androidx.compose.material3.CircularProgressIndicator(color = DokanlyColors.Maroon, modifier = Modifier.size(20.dp), strokeWidth = 2.5.dp)
                                    Spacer(Modifier.size(10.dp))
                                    Text("Connecting…", color = DokanlyColors.Ink, fontWeight = FontWeight.SemiBold)
                                } else {
                                    androidx.compose.foundation.Image(
                                        painter = androidx.compose.ui.res.painterResource(com.bagbulshops.app.R.drawable.ic_google_g),
                                        contentDescription = null,
                                        modifier = Modifier.size(20.dp)
                                    )
                                    Spacer(Modifier.size(10.dp))
                                    Text(
                                        if (googleClientId.isBlank()) "Google login not set up yet" else "Link Google account",
                                        color = DokanlyColors.Ink, fontWeight = FontWeight.SemiBold
                                    )
                                }
                            }
                        }
                    }
                }
            }
            SectionTitle("More settings")
            AppCard {
                Column {
                    MenuRow(Icons.Filled.OpenInBrowser, "All settings", "Open in web app — themes, GST, backup, staff and more") { onOpenWeb("/app") }
                    DividerLine()
                    InfoRow("Store link", me?.storeUrl ?: "—")
                    InfoRow("Web version", me?.version ?: "—")
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}

@Composable
fun PrinterScreen(
    shopName: String,
    widthMm: Int,
    selectedAddress: String,
    onWidthChange: (Int) -> Unit,
    onSelectPrinter: (String) -> Unit,
    onBack: () -> Unit,
    onMessage: (String) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var printers by remember { mutableStateOf<List<BluetoothDevice>>(emptyList()) }
    var bluetoothOn by remember { mutableStateOf(ThermalPrinter.isBluetoothOn(context)) }
    var testing by remember { mutableStateOf(false) }
    val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
        printers = ThermalPrinter.pairedPrinters(context)
    }
    LaunchedEffect(Unit) {
        if (Build.VERSION.SDK_INT >= 31 && ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) {
            permissionLauncher.launch(Manifest.permission.BLUETOOTH_CONNECT)
        }
        printers = ThermalPrinter.pairedPrinters(context)
        bluetoothOn = ThermalPrinter.isBluetoothOn(context)
    }
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Printer", "Bluetooth thermal printer for bills", onBack)
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
            AppCard {
                Column {
                    Text("Paper width", fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        PayChip("58 mm", widthMm == 58) { onWidthChange(58) }
                        PayChip("80 mm", widthMm == 80) { onWidthChange(80) }
                    }
                    Spacer(Modifier.height(12.dp))
                    if (!bluetoothOn) {
                        Text("Bluetooth is off. Turn it on in Android settings.", color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(8.dp))
                        SecondaryButton(
                            text = "Open Bluetooth settings",
                            onClick = { context.startActivity(Intent(Settings.ACTION_BLUETOOTH_SETTINGS)) },
                            modifier = Modifier.fillMaxWidth()
                        )
                    } else if (printers.isEmpty()) {
                        Text("No paired printer found. Pair your printer first:", color = DokanlyColors.Muted)
                        Spacer(Modifier.height(6.dp))
                        Text("1. Turn the printer on\n2. Android Settings → Bluetooth → Pair new device\n3. Come back here and tap Refresh", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        Spacer(Modifier.height(8.dp))
                        SecondaryButton(
                            text = "Open Bluetooth settings",
                            onClick = { context.startActivity(Intent(Settings.ACTION_BLUETOOTH_SETTINGS)) },
                            modifier = Modifier.fillMaxWidth()
                        )
                    } else {
                        Text("Choose your printer", fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(8.dp))
                        printers.forEach { device ->
                            val name = try { device.name ?: device.address } catch (_: SecurityException) { device.address }
                            Row(
                                Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).clickable { onSelectPrinter(device.address) }.padding(vertical = 10.dp, horizontal = 4.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(Icons.Filled.Bluetooth, contentDescription = null, tint = DokanlyColors.Maroon)
                                Spacer(Modifier.width(10.dp))
                                Text(name, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                                if (device.address == selectedAddress) Pill("Selected", DokanlyColors.GreenSoft, DokanlyColors.Green)
                            }
                            DividerLine()
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        SecondaryButton(
                            text = "Refresh",
                            onClick = {
                                printers = ThermalPrinter.pairedPrinters(context)
                                bluetoothOn = ThermalPrinter.isBluetoothOn(context)
                            },
                            modifier = Modifier.weight(1f)
                        )
                        PrimaryButton(
                            text = if (testing) "Printing…" else "Test print",
                            enabled = !testing,
                            onClick = {
                                testing = true
                                scope.launch {
                                    val device = printers.firstOrNull { it.address == selectedAddress } ?: printers.firstOrNull()
                                    when (val r = ThermalPrinter.testPrint(context, device, widthMm, shopName)) {
                                        is PrintResult.Done -> onMessage("Test print done — printer is working")
                                        is PrintResult.Failed -> onMessage(r.message)
                                    }
                                    testing = false
                                }
                            },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}

@Composable
fun HelpScreen(onBack: () -> Unit) {
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Help", "Quick answers", onBack)
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
            val faqs = listOf(
                "How do I make a bill?" to "Tap Sale (bottom middle) or New Bill on Home. Tap items to add them, or tap the scan icon to scan barcodes. Then tap Payment, choose Cash / UPI / Due / Split, and Save Bill.",
                "What is Calc Bill?" to "For loose amounts without items. Type like 3×50 and press + to add each line. The bill saves the same way as a normal bill.",
                "What happens without internet?" to "Bills are saved on your phone with a 'Saved on phone' mark. When internet returns, they sync automatically — no double bills, the server checks each bill's secret code.",
                "How does baki (due) work?" to "Choose Due in Payment and add the customer's mobile number. The due amount goes to Khata. Open Khata → customer → Take payment when they pay.",
                "How do online orders work?" to "Customers order from your store link. You get a notification. Open Online Orders, Accept the order (stock is taken then), then Mark delivered when it reaches the customer. COD money is counted on delivery.",
                "Out of stock items" to "Out-of-stock items always sit at the bottom of item lists, and they hide from your online store automatically. Add stock from Tools → Stock In / Out.",
                "Printing bills" to "Pair a Bluetooth thermal printer in Android settings, choose it in More → Printer, then Print from any bill. You can also Share PDF or WhatsApp the bill.",
                "Money and Cash Book" to "Tools → Money shows payment in, payment out and expenses. Cash Book shows day-by-day balance — tap a day to see its entries. Payment In/Out and expenses also work without internet; they save on the phone and sync later (see Pending Sync in More).",
                "Day Close" to "At night, open Day Close, count your cash with the note counter, and save. Dokanly compares counted cash with expected cash and shows Short / Extra / Perfect match.",
                "Reports and GST" to "Tools → Reports shows sales, profit, busy hours and stock value. GST Report gives GSTR-1, GSTR-3B and HSN summary for your CA. CA Reports has P&L, balance sheet and a CSV export. Turn GST on in Settings → GST Setup first.",
                "GST invoice (A4)" to "With GST on, every bill gets an invoice number. Open the bill and tap A4 Invoice to print or share a proper tax invoice with CGST/SGST split and amount in words.",
                "Returns" to "Open a bill and tap Return items, or Tools → Returns → New Return. Choose items, refund by Cash / Wallet / Bcoin / Exchange. Stock goes back automatically. The return window is set in Settings → Returns.",
                "EMI / Kisti" to "On a due bill, choose EMI months in Payment (3/6/9/12), or open the bill later and tap Make EMI. Tools → EMI / Kisti tracks monthly instalments and reminds you before due dates.",
                "Supplier orders" to "Tools → Supplier Orders makes an order draft. Nothing is sent until you review the full message, tap Send on WhatsApp, and confirm. Restock from low stock builds the draft for you.",
                "Same data as website?" to "Yes. This app and the Dokanly website use the same shop and same data. Anything you do here appears on the website, and the other way round.",
                "More features?" to "App Store, online store design and full settings are in the web app — tap 'Open web app' in More."
            )
            faqs.forEach { (q, a) ->
                AppCard {
                    Column {
                        Text(q, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(4.dp))
                        Text(a, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodyMedium)
                    }
                }
                Spacer(Modifier.height(8.dp))
            }
            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable
fun AboutScreen(versionName: String, onBack: () -> Unit) {
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("About", "", onBack)
        Column(Modifier.padding(horizontal = 14.dp)) {
            AppCard {
                Column {
                    Text("Dokanly", style = MaterialTheme.typography.titleLarge, color = DokanlyColors.Maroon)
                    Spacer(Modifier.height(6.dp))
                    InfoRow("App version", versionName)
                    InfoRow("Made for", "Small shops in India")
                    Spacer(Modifier.height(8.dp))
                    Text(
                        "Dokanly keeps your bills, stock, khata and online orders in one place — on this phone and on the website, always in sync. Your data stays in your own shop account.",
                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodyMedium
                    )
                }
            }
            Spacer(Modifier.height(12.dp))
            AppCard {
                Column {
                    Text("This update (v3.5.0)", fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "Bill designs (5 A4 + 5 thermal), shop stamp and Google review QR on bills, counter poster, combos, sales, abandoned carts, referrals, delivery slots, true product profit with CSV, one-tap dead-stock sale, and auto barcodes for labels. Sale prices apply on the online store only — counter bills keep normal prices.",
                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodyMedium
                    )
                }
            }
        }
    }
}

@Composable
fun SettingToggleRow(title: String, subtitle: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(title, fontWeight = FontWeight.Bold)
            if (subtitle.isNotBlank()) Text(subtitle, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
        }
        Switch(checked = checked, onCheckedChange = onChange, colors = SwitchDefaults.colors(checkedTrackColor = DokanlyColors.Maroon))
    }
}

@Composable
fun NumSettingField(value: String, onChange: (String) -> Unit, label: String) {
    OutlinedTextField(
        value = value,
        onValueChange = { onChange(it.filter { c -> c.isDigit() || c == '.' }.take(10)) },
        label = { Text(label) },
        singleLine = true,
        keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Number),
        modifier = Modifier.fillMaxWidth()
    )
}
