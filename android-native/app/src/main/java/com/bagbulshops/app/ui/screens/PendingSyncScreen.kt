package com.bagbulshops.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.bagbulshops.app.data.local.PendingActionEntity
import com.bagbulshops.app.data.local.PendingBillEntity
import com.bagbulshops.app.data.repo.KIND_DAY_CLOSE
import com.bagbulshops.app.data.repo.KIND_EMI_CREATE
import com.bagbulshops.app.data.repo.KIND_EMI_PAY
import com.bagbulshops.app.data.repo.KIND_EXPENSE_CREATE
import com.bagbulshops.app.data.repo.KIND_EXPENSE_DELETE
import com.bagbulshops.app.data.repo.KIND_EXPENSE_UPDATE
import com.bagbulshops.app.data.repo.KIND_PARTY_PAY
import com.bagbulshops.app.data.repo.KIND_PURCHASE
import com.bagbulshops.app.data.repo.KIND_RETURN
import com.bagbulshops.app.data.repo.KIND_SUPPLIER_ORDER_CREATE
import com.bagbulshops.app.data.repo.KIND_SUPPLIER_ORDER_SENT
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.domain.QueueState
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.EmptyState
import com.bagbulshops.app.ui.components.MoneyText
import com.bagbulshops.app.ui.components.Pill
import com.bagbulshops.app.ui.components.PrimaryButton
import com.bagbulshops.app.ui.components.SectionTitle
import com.bagbulshops.app.ui.components.fmtDateTime
import com.bagbulshops.app.ui.theme.DokanlyColors

fun actionKindLabel(kind: String): String = when (kind) {
    KIND_EXPENSE_CREATE -> "Expense"
    KIND_EXPENSE_UPDATE -> "Expense edit"
    KIND_EXPENSE_DELETE -> "Expense delete"
    KIND_PURCHASE -> "Purchase"
    KIND_PARTY_PAY -> "Payment"
    KIND_RETURN -> "Return"
    KIND_EMI_CREATE -> "EMI create"
    KIND_EMI_PAY -> "EMI payment"
    KIND_SUPPLIER_ORDER_CREATE -> "Supplier order"
    KIND_SUPPLIER_ORDER_SENT -> "Supplier order sent"
    KIND_DAY_CLOSE -> "Day close"
    else -> "Entry"
}

@Composable
fun PendingSyncScreen(
    pendingBills: List<PendingBillEntity>,
    pendingActions: List<PendingActionEntity>,
    onRetryBill: (String) -> Unit,
    onDiscardBill: (String) -> Unit,
    onRetryAction: (String) -> Unit,
    onDiscardAction: (String) -> Unit,
    onSyncNow: () -> Unit,
    onBack: () -> Unit
) {
    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        ScreenTopBar("Pending Sync", "Saved on this phone — syncs when internet returns", onBack)
        LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            item {
                PrimaryButton(text = "Sync now", onClick = onSyncNow, modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(6.dp))
                Text(
                    "Entries sync automatically when internet is back. Nothing is lost — each entry is checked before sending, so it never applies twice.",
                    color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                )
            }
            if (pendingBills.isEmpty() && pendingActions.isEmpty()) {
                item { AppCard { EmptyState("All synced", "Everything on this phone is saved on the server. Nothing is waiting.") } }
            }
            if (pendingBills.isNotEmpty()) {
                item { SectionTitle("Bills") }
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
                                    Text("Retry", color = DokanlyColors.Maroon, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { onRetryBill(p.clientRef) }.padding(4.dp))
                                    Text("Discard", color = DokanlyColors.Red, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { onDiscardBill(p.clientRef) }.padding(4.dp))
                                }
                            }
                            MoneyText(p.total)
                        }
                    }
                }
            }
            if (pendingActions.isNotEmpty()) {
                item { SectionTitle("Entries") }
                items(pendingActions, key = { it.clientRef }) { a ->
                    AppCard {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.Sync, contentDescription = null, tint = DokanlyColors.Orange)
                            Spacer(Modifier.width(10.dp))
                            Column(Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(a.summary, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                                    Spacer(Modifier.width(6.dp))
                                    Pill(actionKindLabel(a.kind), DokanlyColors.MaroonSoft, DokanlyColors.Maroon)
                                }
                                Text(
                                    when (a.state) {
                                        QueueState.FAILED.name -> a.error ?: "Could not sync — check and retry"
                                        QueueState.SENDING.name -> "Syncing…"
                                        else -> "Saved on phone · ${fmtDateTime(a.createdAt)}"
                                    },
                                    color = if (a.state == QueueState.FAILED.name) DokanlyColors.Red else DokanlyColors.Muted,
                                    style = MaterialTheme.typography.bodySmall, maxLines = 2
                                )
                                Row(Modifier.padding(top = 6.dp), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                                    Text("Retry", color = DokanlyColors.Maroon, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { onRetryAction(a.clientRef) }.padding(4.dp))
                                    Text("Discard", color = DokanlyColors.Red, fontWeight = FontWeight.Bold, modifier = Modifier.clickable { onDiscardAction(a.clientRef) }.padding(4.dp))
                                }
                            }
                        }
                    }
                }
            }
            item { Spacer(Modifier.height(20.dp)) }
        }
    }
}
