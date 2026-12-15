package com.bagbulshops.app.ui.screens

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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ReceiptLong
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.bagbulshops.app.data.local.BillEntity
import com.bagbulshops.app.data.local.PendingBillEntity
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.domain.QueueState
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.EmptyState
import com.bagbulshops.app.ui.components.MoneyText
import com.bagbulshops.app.ui.components.PayModePill
import com.bagbulshops.app.ui.components.Pill
import com.bagbulshops.app.ui.components.fmtDate
import com.bagbulshops.app.ui.components.fmtDateTime
import com.bagbulshops.app.ui.components.todayKey
import com.bagbulshops.app.ui.theme.DokanlyColors
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private fun dayKey(epochMs: Long): String = SimpleDateFormat("yyyy-MM-dd", Locale.ENGLISH).format(Date(epochMs))

@Composable
fun BillsScreen(
    bills: List<BillEntity>,
    pendingBills: List<PendingBillEntity>,
    onBillClick: (Long) -> Unit,
    onRetryPending: (String) -> Unit,
    onDiscardPending: (String) -> Unit
) {
    var filter by remember { mutableStateOf("today") }
    val today = todayKey()
    val shown = when (filter) {
        "today" -> bills.filter { dayKey(it.createdAt) == today }
        "due" -> bills.filter { it.due > 0 && it.status == "ok" }
        else -> bills
    }
    val totalShown = shown.filter { it.status == "ok" }.sumOf { it.total }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        Column(Modifier.padding(horizontal = 14.dp, vertical = 12.dp)) {
            Text("Bills", style = MaterialTheme.typography.titleLarge, color = DokanlyColors.Maroon)
            Text("${shown.size} bills · ${MoneyFmt.rs(totalShown)}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip("Today", filter == "today") { filter = "today" }
                FilterChip("All", filter == "all") { filter = "all" }
                FilterChip("Due (Baki)", filter == "due") { filter = "due" }
            }
        }
        LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (pendingBills.isNotEmpty()) {
                item {
                    Text("Saved on phone — not synced yet", style = MaterialTheme.typography.titleSmall, color = DokanlyColors.Orange, modifier = Modifier.padding(top = 4.dp, bottom = 2.dp))
                }
                items(pendingBills, key = { it.clientRef }) { p ->
                    AppCard {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.Sync, contentDescription = null, tint = DokanlyColors.Orange)
                            Spacer(Modifier.width(10.dp))
                            Column(Modifier.weight(1f)) {
                                Text(p.summary.ifBlank { "Bill" }, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(
                                    when (p.state) {
                                        QueueState.FAILED.name -> p.error ?: "Could not sync"
                                        QueueState.SENDING.name -> "Syncing…"
                                        else -> "Saved on phone · ${fmtDateTime(p.createdAt)}"
                                    },
                                    color = if (p.state == QueueState.FAILED.name) DokanlyColors.Red else DokanlyColors.Muted,
                                    style = MaterialTheme.typography.bodySmall, maxLines = 2
                                )
                                Row(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                                    Text("Retry", color = DokanlyColors.Maroon, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { onRetryPending(p.clientRef) }.padding(4.dp))
                                    Text("Discard", color = DokanlyColors.Red, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { onDiscardPending(p.clientRef) }.padding(4.dp))
                                }
                            }
                            MoneyText(p.total)
                        }
                    }
                }
            }
            if (shown.isEmpty()) {
                item {
                    AppCard {
                        EmptyState(
                            when (filter) {
                                "today" -> "No bills today"
                                "due" -> "No due bills"
                                else -> "No bills yet"
                            },
                            when (filter) {
                                "today" -> "Bills you make today will appear here."
                                "due" -> "Bills with baki (due) will appear here."
                                else -> "Make a bill with New Bill or Calc Bill."
                            }
                        )
                    }
                }
            } else {
                items(shown, key = { it.id }) { bill ->
                    AppCard(onClick = { onBillClick(bill.id) }) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.ReceiptLong, contentDescription = null, tint = if (bill.status == "void") DokanlyColors.Muted else DokanlyColors.Maroon)
                            Spacer(Modifier.width(10.dp))
                            Column(Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text("Bill #${bill.no}", fontWeight = FontWeight.Bold)
                                    if (bill.channel == "calc") {
                                        Spacer(Modifier.width(6.dp))
                                        Pill("CALC", DokanlyColors.GoldSoft, DokanlyColors.Orange)
                                    }
                                    if (bill.status == "void") {
                                        Spacer(Modifier.width(6.dp))
                                        Pill("VOID", DokanlyColors.RedSoft, DokanlyColors.Red)
                                    }
                                }
                                Text(
                                    listOfNotNull(bill.customerName.ifBlank { null }, fmtDateTime(bill.createdAt)).joinToString(" · "),
                                    color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis
                                )
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                MoneyText(bill.total, color = if (bill.status == "void") DokanlyColors.Muted else DokanlyColors.Ink)
                                if (bill.status != "void") PayModePill(bill.payMode, bill.due)
                            }
                        }
                    }
                }
            }
            item { Spacer(Modifier.height(20.dp)) }
        }
    }
}

@Composable
fun FilterChip(label: String, selected: Boolean, onClick: () -> Unit) {
    Box(
        Modifier.clip(RoundedCornerShape(50))
            .background(if (selected) DokanlyColors.Maroon else DokanlyColors.Card)
            .clickable { onClick() }
            .padding(horizontal = 14.dp, vertical = 8.dp)
    ) {
        Text(label, color = if (selected) androidx.compose.ui.graphics.Color.White else DokanlyColors.Ink, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelMedium)
    }
}
