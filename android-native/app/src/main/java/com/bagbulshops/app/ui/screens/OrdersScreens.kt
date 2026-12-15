package com.bagbulshops.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.ShoppingBag
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.bagbulshops.app.data.api.OrderActionRequest
import com.bagbulshops.app.data.api.OrderDto
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.print.ReceiptPdf
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.DividerLine
import com.bagbulshops.app.ui.components.EmptyState
import com.bagbulshops.app.ui.components.InfoRow
import com.bagbulshops.app.ui.components.MoneyText
import com.bagbulshops.app.ui.components.Pill
import com.bagbulshops.app.ui.components.PrimaryButton
import com.bagbulshops.app.ui.components.SecondaryButton
import com.bagbulshops.app.ui.components.StatusPill
import com.bagbulshops.app.ui.components.fmtDateTime
import com.bagbulshops.app.ui.theme.DokanlyColors

@Composable
fun OrdersScreen(
    orders: List<OrderDto>,
    onOrderClick: (Long) -> Unit,
    onBack: () -> Unit
) {
    var filter by remember { mutableStateOf("new") }
    val shown = when (filter) {
        "new" -> orders.filter { it.status == "placed" }
        "active" -> orders.filter { it.status in listOf("confirmed", "shipped") }
        "done" -> orders.filter { it.status == "delivered" }
        else -> orders
    }
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) { Icon(Icons.Filled.ArrowBack, contentDescription = "Back") }
            Column(Modifier.weight(1f)) {
                Text("Online Orders", style = MaterialTheme.typography.titleLarge, color = DokanlyColors.Maroon)
                Text("${orders.count { it.status == "placed" }} new · ${orders.size} total", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
            }
        }
        Row(Modifier.padding(horizontal = 14.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip("New", filter == "new") { filter = "new" }
            FilterChip("In progress", filter == "active") { filter = "active" }
            FilterChip("Delivered", filter == "done") { filter = "done" }
            FilterChip("All", filter == "all") { filter = "all" }
        }
        Spacer(Modifier.height(10.dp))
        LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (shown.isEmpty()) {
                item {
                    AppCard {
                        EmptyState(
                            when (filter) {
                                "new" -> "No new orders"
                                "active" -> "Nothing in progress"
                                "done" -> "No delivered orders yet"
                                else -> "No orders yet"
                            },
                            "Orders from your online store will appear here. You will get a notification for each new order."
                        )
                    }
                }
            }
            items(shown, key = { it.id }) { order ->
                AppCard(onClick = { onOrderClick(order.id) }) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Filled.ShoppingBag, contentDescription = null, tint = DokanlyColors.Maroon)
                        Spacer(Modifier.width(10.dp))
                        Column(Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("Order ${order.no}", fontWeight = FontWeight.Bold)
                                Spacer(Modifier.width(6.dp))
                                StatusPill(order.status)
                                if (order.vip) {
                                    Spacer(Modifier.width(6.dp))
                                    Pill("VIP", DokanlyColors.GoldSoft, androidx.compose.ui.graphics.Color(0xFF92400E))
                                }
                            }
                            Text(
                                listOfNotNull(order.name?.ifBlank { null }, fmtDateTime(order.createdAt)).joinToString(" · "),
                                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                order.items.joinToString(", ") { "${it.name} ×${it.qty}" },
                                color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis
                            )
                            order.slotText?.let { slot ->
                                Spacer(Modifier.height(4.dp))
                                Pill("Delivery slot: $slot", DokanlyColors.BlueSoft, DokanlyColors.Blue)
                            }
                        }
                        Column(horizontalAlignment = Alignment.End) {
                            MoneyText(order.total)
                            Pill(
                                when (order.payStatus.lowercase()) {
                                    "paid" -> "Paid"
                                    "cod" -> "COD"
                                    "awaiting" -> "UPI pending"
                                    "pending" -> "UPI check"
                                    "rejected" -> "Payment rejected"
                                    else -> order.payMethod.uppercase()
                                },
                                if (order.payStatus == "paid") DokanlyColors.GreenSoft else DokanlyColors.GoldSoft,
                                if (order.payStatus == "paid") DokanlyColors.Green else androidx.compose.ui.graphics.Color(0xFF92400E)
                            )
                        }
                    }
                }
            }
            item { Spacer(Modifier.height(20.dp)) }
        }
    }
}

@Composable
fun OrderDetailScreen(
    order: OrderDto?,
    shopName: String,
    acting: Boolean,
    onAction: (OrderActionRequest) -> Unit,
    onBack: () -> Unit,
    onCollectPayment: () -> Unit = {}
) {
    val context = LocalContext.current
    var confirmCancel by remember { mutableStateOf(false) }
    var showShip by remember { mutableStateOf(false) }
    var courier by remember { mutableStateOf("") }
    var tracking by remember { mutableStateOf("") }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) { Icon(Icons.Filled.ArrowBack, contentDescription = "Back") }
            Text("Order", style = MaterialTheme.typography.titleLarge, color = DokanlyColors.Maroon, modifier = Modifier.weight(1f))
            order?.let { StatusPill(it.status) }
        }
        if (order == null) {
            AppCard(Modifier.padding(14.dp)) { EmptyState("Order not found", "This order could not be loaded. Go back and try again.") }
            return@Column
        }
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
            AppCard {
                Column {
                    Text("Order ${order.no}", style = MaterialTheme.typography.titleMedium)
                    Text(fmtDateTime(order.createdAt), color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                    order.slotText?.let { slot ->
                        Spacer(Modifier.height(6.dp))
                        Pill("Delivery slot: $slot", DokanlyColors.BlueSoft, DokanlyColors.Blue)
                    }
                    Spacer(Modifier.height(10.dp))
                    DividerLine()
                    Spacer(Modifier.height(8.dp))
                    order.items.forEach { item ->
                        Row(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                            Column(Modifier.weight(1f)) {
                                Text(item.name + (item.variantName?.let { " ($it)" } ?: ""), fontWeight = FontWeight.Bold)
                                Text("${item.qty} × ${MoneyFmt.rs(item.price)}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                            }
                            MoneyText(MoneyFmt.r2(item.qty * item.price))
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    DividerLine()
                    Spacer(Modifier.height(8.dp))
                    order.slotText?.let { InfoRow("Delivery slot", it) }
                    InfoRow("Items total", MoneyFmt.rs(order.itemsTotal))
                    if (order.shipFee > 0) InfoRow("Delivery", MoneyFmt.rs(order.shipFee))
                    if (order.codFee > 0) InfoRow("COD fee", MoneyFmt.rs(order.codFee))
                    if (order.discount > 0) InfoRow("Discount", "−" + MoneyFmt.rs(order.discount), DokanlyColors.Green)
                    InfoRow("Total", MoneyFmt.rs(order.total))
                    InfoRow(
                        "Payment",
                        when (order.payStatus.lowercase()) {
                            "paid" -> "Paid"
                            "cod" -> "Cash on delivery"
                            "awaiting" -> "Waiting for UPI payment"
                            "pending" -> "UPI payment to check"
                            "rejected" -> "Payment rejected"
                            else -> order.payMethod.uppercase()
                        }
                    )
                }
            }
            Spacer(Modifier.height(12.dp))
            AppCard {
                Column {
                    Text("Customer", style = MaterialTheme.typography.titleMedium)
                    Spacer(Modifier.height(6.dp))
                    Text(order.name ?: "No name", fontWeight = FontWeight.Bold)
                    if (!order.phone.isNullOrBlank()) Text(order.phone, color = DokanlyColors.Muted)
                    val address = listOfNotNull(order.address?.ifBlank { null }, order.city?.ifBlank { null }, order.state?.ifBlank { null }, order.pin?.ifBlank { null }).joinToString(", ")
                    if (address.isNotBlank()) Text(address, color = DokanlyColors.Muted)
                    if (!order.note.isNullOrBlank()) {
                        Spacer(Modifier.height(6.dp))
                        Text("Note: ${order.note}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                    }
                    if (!order.courier.isNullOrBlank() || !order.trackingNo.isNullOrBlank()) {
                        Spacer(Modifier.height(6.dp))
                        Text(listOfNotNull(order.courier?.ifBlank { null }, order.trackingNo?.ifBlank { null }).joinToString(" · "), color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                    }
                    if (!order.phone.isNullOrBlank()) {
                        Spacer(Modifier.height(10.dp))
                        SecondaryButton(
                            text = "WhatsApp customer",
                            onClick = {
                                ReceiptPdf.whatsappText(
                                    context, order.phone,
                                    "Namaste ${order.name ?: ""}, about your order ${order.no} at $shopName (${MoneyFmt.rs(order.total)}): "
                                )
                            },
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }
            }
            if (com.bagbulshops.app.domain.PayFmt.orderCollectable(order.status, order.payMethod, order.payStatus)) {
                Spacer(Modifier.height(12.dp))
                AppCard {
                    Column {
                        Text("Collect UPI payment", style = MaterialTheme.typography.titleMedium)
                        Spacer(Modifier.height(4.dp))
                        Text(
                            "This order is waiting for UPI payment of ${MoneyFmt.rs(order.total)}. Make a payment QR — with Free QR, PhonePe or Paytm it confirms automatically.",
                            color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                        )
                        Spacer(Modifier.height(10.dp))
                        PrimaryButton(text = "Collect UPI payment", onClick = onCollectPayment, modifier = Modifier.fillMaxWidth())
                    }
                }
            }
            Spacer(Modifier.height(14.dp))
            when (order.status) {
                "placed" -> {
                    if (order.payStatus == "pending" || order.payStatus == "awaiting") {
                        PrimaryButton(
                            text = if (acting) "Working…" else "Approve UPI payment & accept",
                            enabled = !acting,
                            onClick = { onAction(OrderActionRequest("approve")) },
                            modifier = Modifier.fillMaxWidth()
                        )
                        Spacer(Modifier.height(8.dp))
                        SecondaryButton(
                            text = "Reject payment",
                            enabled = !acting,
                            onClick = { onAction(OrderActionRequest("reject")) },
                            modifier = Modifier.fillMaxWidth()
                        )
                    } else {
                        PrimaryButton(
                            text = if (acting) "Working…" else "Accept order",
                            enabled = !acting,
                            onClick = { onAction(OrderActionRequest("confirm")) },
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    SecondaryButton(text = "Cancel order", enabled = !acting, onClick = { confirmCancel = true }, modifier = Modifier.fillMaxWidth())
                }
                "confirmed" -> {
                    PrimaryButton(text = "Mark shipped", enabled = !acting, onClick = { showShip = true }, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(8.dp))
                    SecondaryButton(
                        text = if (acting) "Working…" else "Mark delivered",
                        enabled = !acting,
                        onClick = { onAction(OrderActionRequest("deliver")) },
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(8.dp))
                    SecondaryButton(text = "Cancel order", enabled = !acting, onClick = { confirmCancel = true }, modifier = Modifier.fillMaxWidth())
                }
                "shipped" -> {
                    PrimaryButton(
                        text = if (acting) "Working…" else "Mark delivered",
                        enabled = !acting,
                        onClick = { onAction(OrderActionRequest("deliver")) },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
                "delivered" -> {
                    AppCard { Text("This order is delivered. Payment: ${if (order.payStatus == "paid") "received" else order.payStatus}.", color = DokanlyColors.Green, fontWeight = FontWeight.Bold) }
                }
                "cancelled" -> {
                    AppCard { Text("This order was cancelled.", color = DokanlyColors.Red, fontWeight = FontWeight.Bold) }
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }
    if (showShip) {
        AlertDialog(
            onDismissRequest = { showShip = false },
            title = { Text("Mark shipped") },
            text = {
                Column {
                    OutlinedTextField(value = courier, onValueChange = { courier = it }, label = { Text("Courier / delivery by") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(value = tracking, onValueChange = { tracking = it }, label = { Text("Tracking number (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                }
            },
            confirmButton = {
                PrimaryButton(text = "Ship order", onClick = {
                    showShip = false
                    onAction(OrderActionRequest("ship", courier.trim().ifBlank { null }, tracking.trim().ifBlank { null }))
                })
            },
            dismissButton = { SecondaryButton(text = "Not yet", onClick = { showShip = false }) }
        )
    }
    if (confirmCancel) {
        AlertDialog(
            onDismissRequest = { confirmCancel = false },
            title = { Text("Cancel this order?") },
            text = { Text("Stock will go back. The customer will see the order as cancelled.") },
            confirmButton = {
                PrimaryButton(text = "Yes, cancel order", onClick = {
                    confirmCancel = false
                    onAction(OrderActionRequest("cancel"))
                })
            },
            dismissButton = { SecondaryButton(text = "Keep order", onClick = { confirmCancel = false }) }
        )
    }
}
