package com.bagbulshops.app.ui.screens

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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AssignmentReturn
import androidx.compose.material.icons.filled.Assessment
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Book
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.FileDownload
import androidx.compose.material.icons.filled.Inventory
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.LocalOffer
import androidx.compose.material.icons.filled.LocalShipping
import androidx.compose.material.icons.filled.MenuBook
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material.icons.filled.People
import androidx.compose.material.icons.filled.PointOfSale
import androidx.compose.material.icons.filled.ReceiptLong
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material.icons.filled.Summarize
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material.icons.filled.Toll
import androidx.compose.material.icons.filled.TrendingUp
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bagbulshops.app.data.api.CrowdResponse
import com.bagbulshops.app.data.api.DashboardResponse
import com.bagbulshops.app.data.api.MeResponse
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.domain.StockRules
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.CountBadge
import com.bagbulshops.app.ui.components.LoadingBox
import com.bagbulshops.app.ui.components.MoneyText
import com.bagbulshops.app.ui.components.OfflineBanner
import com.bagbulshops.app.ui.components.Pill
import com.bagbulshops.app.ui.theme.DokanlyColors

/**
 * Home per Bagbul's saved design (2026-12-08): compact one-screen layout,
 * Maroon Gold theme with the pastel tile colors he asked to keep.
 * Calc Bill lives inside New Bill (Item · Calc · Scan); Money is one place;
 * no Today's Bills / Recent Transactions on Home.
 */
@Composable
fun HomeScreen(
    me: MeResponse?,
    dashboard: DashboardResponse?,
    crowd: CrowdResponse? = null,
    newOrderCount: Int,
    pendingSyncCount: Int,
    online: Boolean,
    onSwitchBusiness: () -> Unit,
    onOpenOrders: () -> Unit,
    onNewBill: () -> Unit,
    onPurchase: () -> Unit,
    onAddItem: () -> Unit,
    onOpenKhata: () -> Unit,
    onOpenKhataSuppliers: () -> Unit = onOpenKhata,
    onOpenLowStock: () -> Unit,
    onOpenItems: () -> Unit = onOpenLowStock,
    onUsers: () -> Unit = {},
    onQuotation: () -> Unit = {},
    onMoney: () -> Unit = {},
    onReturn: () -> Unit = {},
    onBcoin: () -> Unit = {},
    onAiTools: () -> Unit = {},
    onCoupons: () -> Unit = {},
    onCouponCreate: () -> Unit = onCoupons,
    onGstSection: (String) -> Unit = {},
    onCaSection: (String) -> Unit = {},
    onStockReport: () -> Unit = onOpenItems,
    onOnlineStore: () -> Unit = onOpenOrders,
    onSettings: () -> Unit = {},
    onSyncNow: () -> Unit,
    onOpenPendingSync: () -> Unit = {},
    deadStockCount: Int = 0,
    deadStockStuck: Double = 0.0,
    onDeadStock: () -> Unit = {}
) {
    val gstOn = me?.setting("gst_on") == "1"
    val gstin = me?.setting("gstin")?.trim().orEmpty()
    val coinValue = me?.setting("coin_value")?.toDoubleOrNull()?.takeIf { it > 0 } ?: 0.5
    val coinName = me?.setting("coin_name")?.ifBlank { "Bcoin" } ?: "Bcoin"

    LazyColumn(Modifier.fillMaxSize().background(DokanlyColors.Bg).padding(horizontal = 14.dp)) {
        item {
            Row(Modifier.fillMaxWidth().padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Dokanly", color = DokanlyColors.Maroon, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Text(
                        me?.shop?.name ?: "Dokanly",
                        style = MaterialTheme.typography.titleLarge,
                        color = DokanlyColors.Ink,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Box(
                    Modifier.clip(RoundedCornerShape(999.dp))
                        .background(if (gstOn && gstin.isNotBlank()) DokanlyColors.GreenSoft else DokanlyColors.GoldSoft)
                        .clickable { onSettings() }
                        .padding(horizontal = 10.dp, vertical = 5.dp)
                ) {
                    Text(
                        when {
                            gstOn && gstin.isNotBlank() -> "GST Ready"
                            gstOn -> "GST: add GSTIN"
                            else -> "GST off"
                        },
                        color = if (gstOn && gstin.isNotBlank()) DokanlyColors.Green else DokanlyColors.GoldDark,
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp
                    )
                }
                Box {
                    IconButton(onClick = onOpenOrders) {
                        Icon(Icons.Filled.Notifications, contentDescription = "Online orders", tint = DokanlyColors.Maroon)
                    }
                    CountBadge(newOrderCount, Modifier.align(Alignment.TopEnd))
                }
                Box(
                    Modifier.size(42.dp).clip(CircleShape).background(DokanlyColors.Maroon).clickable { onSwitchBusiness() },
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        (me?.shop?.name?.trim()?.firstOrNull()?.uppercase() ?: "D"),
                        color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp
                    )
                }
            }
            Spacer(Modifier.height(8.dp))
        }
        if (!online) {
            item { OfflineBanner(); Spacer(Modifier.height(8.dp)) }
        }
        if (pendingSyncCount > 0) {
            item {
                AppCard(onClick = onOpenPendingSync) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.Sync, contentDescription = null, tint = DokanlyColors.Orange)
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Text("$pendingSyncCount item(s) saved on phone", fontWeight = FontWeight.Bold, color = DokanlyColors.Ink)
                            Text("They will sync when internet is back. Tap to see them.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        }
                        Text("Sync now", color = DokanlyColors.Maroon, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { onSyncNow() }.padding(8.dp))
                    }
                }
                Spacer(Modifier.height(8.dp))
            }
        }
        item {
            CompactTitle("Ajker Hishab")
            if (dashboard == null) {
                LoadingBox("Loading today's account…")
            } else {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    KpiCard("Today Sales", dashboard.today.sales, "Profit ${MoneyFmt.rs(dashboard.today.netProfit)}", DokanlyColors.Maroon, Modifier.weight(1f))
                    KpiCard("To Collect", dashboard.dues.collect, "${dashboard.collectCount} customers", DokanlyColors.Orange, Modifier.weight(1f), onClick = onOpenKhata)
                }
                Spacer(Modifier.height(8.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    KpiCard("To Pay", dashboard.dues.pay, "${dashboard.payCount} suppliers", DokanlyColors.Blue, Modifier.weight(1f), onClick = onOpenKhataSuppliers)
                    KpiCard("Cash + Bank", dashboard.cashBank.total, "Cash ${MoneyFmt.rs(dashboard.cashBank.cash)} · UPI ${MoneyFmt.rs(dashboard.cashBank.upi)}", DokanlyColors.Green, Modifier.weight(1f))
                }
            }
        }
        item {
            Spacer(Modifier.height(8.dp))
            if (dashboard == null) {
                LoadingBox("Loading stock…")
            } else {
                AppCard(onClick = onOpenLowStock) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.Warning, contentDescription = null, tint = DokanlyColors.Orange)
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("Stock Value ", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                MoneyText(dashboard.stockValue.sellValue, size = 15)
                            }
                            Text(
                                StockRules.summaryText(dashboard.lowTotal, dashboard.outOfStockTotal) + " · ${dashboard.stockValue.items} items",
                                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall,
                                maxLines = 1, overflow = TextOverflow.Ellipsis
                            )
                        }
                        Box(
                            Modifier.clip(RoundedCornerShape(10.dp)).background(DokanlyColors.Maroon)
                                .clickable { onOpenItems() }.padding(horizontal = 14.dp, vertical = 8.dp)
                        ) {
                            Text("Items", color = Color.White, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
        if (deadStockCount > 0) {
            item {
                Spacer(Modifier.height(8.dp))
                AppCard(onClick = onDeadStock) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.Warning, contentDescription = null, tint = DokanlyColors.Red)
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Text("Dead stock: $deadStockCount item(s)", fontWeight = FontWeight.Bold, color = DokanlyColors.Ink)
                            Text(
                                "${MoneyFmt.rs(deadStockStuck)} stuck in items that are not selling. Tap to put them on sale.",
                                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                            )
                        }
                        Text("›", color = DokanlyColors.Muted)
                    }
                }
            }
        }
        item {
            Spacer(Modifier.height(8.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                MiniCard(
                    icon = Icons.Filled.Toll, title = coinName,
                    line1 = if (dashboard == null) "…" else "${dashboard.coinsOutstanding} coins",
                    line2 = if (dashboard == null) "" else "worth ${MoneyFmt.rs(dashboard.coinsOutstanding * coinValue)}",
                    action = "Coins", bg = DokanlyColors.GoldSoft, fg = DokanlyColors.GoldDark,
                    onClick = onBcoin, modifier = Modifier.weight(1f)
                )
                MiniCard(
                    icon = Icons.Filled.AutoAwesome, title = "AI Tools",
                    line1 = "Smart sale", line2 = "ideas & offers",
                    action = "Open", bg = DokanlyColors.TealSoft, fg = DokanlyColors.Teal,
                    onClick = onAiTools, modifier = Modifier.weight(1f)
                )
                MiniCard(
                    icon = Icons.Filled.LocalOffer, title = "Coupons",
                    line1 = if (dashboard == null) "…" else "${dashboard.couponsActive} active",
                    line2 = "offers & codes",
                    action = "Create", bg = DokanlyColors.MaroonSoft, fg = DokanlyColors.Maroon,
                    onClick = onCouponCreate, onCardClick = onCoupons, modifier = Modifier.weight(1f)
                )
            }
        }
        item {
            CompactTitle("Quick Create")
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CompactTile(Icons.Filled.PointOfSale, "New Bill", "Item · Calc · Scan", DokanlyColors.MaroonSoft, DokanlyColors.Maroon, onNewBill, Modifier.weight(1f))
                CompactTile(Icons.Filled.Inventory2, "Purchase", "", DokanlyColors.BlueSoft, DokanlyColors.Blue, onPurchase, Modifier.weight(1f))
                CompactTile(Icons.Filled.People, "Users", "", DokanlyColors.GoldSoft, DokanlyColors.GoldDark, onUsers, Modifier.weight(1f))
                CompactTile(Icons.Filled.MenuBook, "Khata", "", DokanlyColors.GreenSoft, DokanlyColors.Green, onOpenKhata, Modifier.weight(1f))
            }
            Spacer(Modifier.height(8.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CompactTile(Icons.Filled.Description, "Quotation", "", DokanlyColors.TealSoft, DokanlyColors.Teal, onQuotation, Modifier.weight(1f))
                CompactTile(Icons.Filled.Payments, "Money", "", DokanlyColors.GreenSoft, DokanlyColors.Green, onMoney, Modifier.weight(1f))
                CompactTile(Icons.Filled.AssignmentReturn, "Return", "", DokanlyColors.OrangeSoft, DokanlyColors.Orange, onReturn, Modifier.weight(1f))
                CompactTile(Icons.Filled.Add, "Add Item", "", DokanlyColors.BlueSoft, DokanlyColors.Blue, onAddItem, Modifier.weight(1f))
            }
        }
        item {
            CompactTitle("GST & Reports")
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CompactTile(Icons.Filled.ReceiptLong, "E-Invoice", "", DokanlyColors.MaroonSoft, DokanlyColors.Maroon, { onGstSection("einvoice") }, Modifier.weight(1f))
                CompactTile(Icons.Filled.LocalShipping, "E-Way", "", DokanlyColors.BlueSoft, DokanlyColors.Blue, { onGstSection("eway") }, Modifier.weight(1f))
                CompactTile(Icons.Filled.Summarize, "GSTR-1", "", DokanlyColors.GoldSoft, DokanlyColors.GoldDark, { onGstSection("gstr1") }, Modifier.weight(1f))
                CompactTile(Icons.Filled.Assessment, "GSTR-3B", "", DokanlyColors.GreenSoft, DokanlyColors.Green, { onGstSection("gstr3b") }, Modifier.weight(1f))
            }
            Spacer(Modifier.height(8.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                CompactTile(Icons.Filled.Book, "Day Book", "", DokanlyColors.TealSoft, DokanlyColors.Teal, { onCaSection("daybook") }, Modifier.weight(1f))
                CompactTile(Icons.Filled.TrendingUp, "P&L", "", DokanlyColors.GreenSoft, DokanlyColors.Green, { onCaSection("pl") }, Modifier.weight(1f))
                CompactTile(Icons.Filled.Inventory, "Stock Report", "", DokanlyColors.OrangeSoft, DokanlyColors.Orange, onStockReport, Modifier.weight(1f))
                CompactTile(Icons.Filled.FileDownload, "CA Export", "", DokanlyColors.MaroonSoft, DokanlyColors.Maroon, { onCaSection("export") }, Modifier.weight(1f))
            }
        }
        item {
            Spacer(Modifier.height(8.dp))
            AppCard(onClick = onOnlineStore) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(44.dp).clip(RoundedCornerShape(12.dp)).background(DokanlyColors.GoldSoft), contentAlignment = Alignment.Center) {
                        Icon(Icons.Filled.Storefront, contentDescription = null, tint = DokanlyColors.GoldDark)
                    }
                    Spacer(Modifier.width(10.dp))
                    Column(Modifier.weight(1f)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("Online Store", style = MaterialTheme.typography.titleMedium)
                            if (newOrderCount > 0) {
                                Spacer(Modifier.width(8.dp))
                                Pill("NEW $newOrderCount", DokanlyColors.Red, Color.White)
                            }
                        }
                        Text(
                            if (dashboard == null) "Loading store…"
                            else "Orders today ${dashboard.todayOrders} · Open ${dashboard.pending} · ${MoneyFmt.rs(dashboard.todayOrdersAmount)}" +
                                (if (crowd != null) " · Live now ${crowd.liveCustomers}" else ""),
                            color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall,
                            maxLines = 2, overflow = TextOverflow.Ellipsis
                        )
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Box(
                            Modifier.clip(RoundedCornerShape(10.dp)).background(DokanlyColors.Maroon)
                                .clickable { onOnlineStore() }.padding(horizontal = 12.dp, vertical = 7.dp)
                        ) {
                            Text("Manage", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        }
                        Spacer(Modifier.height(4.dp))
                        Text("Orders ›", color = DokanlyColors.Maroon, fontWeight = FontWeight.Bold, fontSize = 13.sp, modifier = Modifier.clickable { onOpenOrders() }.padding(horizontal = 6.dp, vertical = 8.dp))
                    }
                }
            }
            Spacer(Modifier.height(20.dp))
        }
    }
}

@Composable
private fun CompactTitle(text: String) {
    Text(text, modifier = Modifier.padding(top = 10.dp, bottom = 6.dp), style = MaterialTheme.typography.titleMedium, color = DokanlyColors.Ink)
}

@Composable
private fun KpiCard(label: String, amount: Double, sub: String, accent: Color, modifier: Modifier = Modifier, onClick: (() -> Unit)? = null) {
    val shape = RoundedCornerShape(14.dp)
    var m = modifier.clip(shape).background(Color.White).border(1.dp, DokanlyColors.Border, shape)
    if (onClick != null) m = m.clickable { onClick() }
    Box(m.padding(horizontal = 12.dp, vertical = 10.dp)) {
        Column {
            Text(label, color = DokanlyColors.Muted, style = MaterialTheme.typography.labelMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(3.dp))
            MoneyText(amount, color = accent, size = 18)
            Spacer(Modifier.height(1.dp))
            Text(sub, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
private fun MiniCard(
    icon: ImageVector,
    title: String,
    line1: String,
    line2: String,
    action: String,
    bg: Color,
    fg: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    onCardClick: (() -> Unit)? = null
) {
    val shape = RoundedCornerShape(14.dp)
    Box(
        modifier.clip(shape).background(Color.White).border(1.dp, DokanlyColors.Border, shape)
            .clickable { (onCardClick ?: onClick)() }.padding(horizontal = 10.dp, vertical = 9.dp)
    ) {
        Column {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(28.dp).clip(RoundedCornerShape(8.dp)).background(bg), contentAlignment = Alignment.Center) {
                    Icon(icon, contentDescription = title, tint = fg, modifier = Modifier.size(17.dp))
                }
                Spacer(Modifier.width(6.dp))
                Text(title, fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Spacer(Modifier.height(5.dp))
            Text(line1, fontWeight = FontWeight.Bold, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(line2, color = DokanlyColors.Muted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(5.dp))
            Text(action, color = DokanlyColors.Maroon, fontWeight = FontWeight.Bold, fontSize = 13.sp, modifier = Modifier.clickable { onClick() }.padding(vertical = 2.dp))
        }
    }
}

@Composable
private fun CompactTile(icon: ImageVector, label: String, hint: String, bg: Color, fg: Color, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Column(
        modifier.height(66.dp).clip(RoundedCornerShape(14.dp)).background(bg).clickable { onClick() }.padding(vertical = 6.dp, horizontal = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Icon(icon, contentDescription = label, tint = fg, modifier = Modifier.size(23.dp))
        Spacer(Modifier.height(3.dp))
        Text(label, color = DokanlyColors.Ink, fontSize = 12.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center)
        if (hint.isNotBlank()) {
            Text(hint, color = DokanlyColors.Muted, fontSize = 9.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center)
        }
    }
}
