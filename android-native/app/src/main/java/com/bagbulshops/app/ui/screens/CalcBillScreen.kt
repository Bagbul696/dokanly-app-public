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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bagbulshops.app.domain.CalcEval
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.ui.BillingState
import com.bagbulshops.app.ui.PayMode
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.EmptyState
import com.bagbulshops.app.ui.components.MoneyText
import com.bagbulshops.app.ui.components.PrimaryButton
import com.bagbulshops.app.ui.theme.DokanlyColors

/**
 * Calc entry area (lines + display + keypad). Since v3.4.0 this lives inside
 * New Bill as the Calc tab; [CalcBillScreen] remains as a thin legacy wrapper.
 */
@Composable
fun CalcBillContent(
    state: BillingState,
    onKey: (String) -> Unit,
    onRemoveLine: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    val currentValue = CalcEval.eval(state.calcInput)
    Column(modifier) {
        LazyColumn(Modifier.weight(1f).padding(horizontal = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (state.calcLines.isEmpty()) {
                item {
                    AppCard { EmptyState("No amounts yet", "Type an amount below and press + . Example: 3×50 means 3 pieces at ₹50.") }
                }
            } else {
                itemsIndexed(state.calcLines) { index, line ->
                    AppCard {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(line.label, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                            MoneyText(line.amount)
                            IconButton(onClick = { onRemoveLine(index) }) {
                                Icon(Icons.Filled.Close, contentDescription = "Remove line", tint = DokanlyColors.Red)
                            }
                        }
                    }
                }
            }
            item { Spacer(Modifier.height(4.dp)) }
        }
        Column(Modifier.fillMaxWidth().background(DokanlyColors.Card).padding(horizontal = 14.dp, vertical = 10.dp)) {
            Box(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(DokanlyColors.Bg).padding(horizontal = 14.dp, vertical = 12.dp)
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        state.calcInput.ifBlank { "0" }.replace("*", "×").replace("x", "×"),
                        fontSize = 26.sp, fontWeight = FontWeight.Bold, color = DokanlyColors.Ink,
                        modifier = Modifier.weight(1f), textAlign = TextAlign.End, maxLines = 1
                    )
                    if (currentValue != null && state.calcInput.isNotBlank()) {
                        Spacer(Modifier.size(10.dp))
                        Text("= ${MoneyFmt.rs(currentValue)}", color = DokanlyColors.Green, fontWeight = FontWeight.Bold, fontSize = 16.sp)
                    }
                }
            }
            Spacer(Modifier.height(10.dp))
            val rows = listOf(
                listOf("7", "8", "9", "×"),
                listOf("4", "5", "6", "−"),
                listOf("1", "2", "3", "+"),
                listOf("C", "0", ".", "⌫")
            )
            rows.forEach { row ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    row.forEach { key ->
                        CalcKey(key, Modifier.weight(1f)) { onKey(if (key == "×") "×" else if (key == "−") "-" else key) }
                    }
                }
                Spacer(Modifier.height(8.dp))
            }
        }
    }
}

@Composable
fun CalcBillScreen(
    state: BillingState,
    onKey: (String) -> Unit,
    onRemoveLine: (Int) -> Unit,
    onDiscount: (String) -> Unit,
    onPayMode: (PayMode) -> Unit,
    onPaid: (String) -> Unit,
    onSplitCash: (String) -> Unit,
    onSplitUpi: (String) -> Unit,
    onCustomer: (String) -> Unit,
    onPhone: (String) -> Unit,
    onNote: (String) -> Unit,
    onSave: () -> Unit,
    onBack: () -> Unit,
    onEmiMonths: (Int) -> Unit = {}
) {
    var showPayment by remember { mutableStateOf(false) }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) { Icon(Icons.Filled.ArrowBack, contentDescription = "Back") }
            Column(Modifier.weight(1f)) {
                Text("Calc Bill", style = MaterialTheme.typography.titleLarge, color = DokanlyColors.Maroon)
                Text("Type amounts like 3×50, press + to add each line", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
            }
        }
        CalcBillContent(state, onKey, onRemoveLine, Modifier.weight(1f))
        Row(
            Modifier.fillMaxWidth().background(DokanlyColors.Card).padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(Modifier.weight(1f)) {
                Text("Total", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                MoneyText(state.effectiveTotal, size = 20)
            }
            PrimaryButton(text = "Payment ›", onClick = { showPayment = true }, enabled = state.hasLines)
        }
    }
    if (showPayment) {
        PaymentSheet(
            state = state,
            onClose = { showPayment = false },
            onDiscount = onDiscount,
            onPayMode = onPayMode,
            onPaid = onPaid,
            onSplitCash = onSplitCash,
            onSplitUpi = onSplitUpi,
            onCustomer = onCustomer,
            onPhone = onPhone,
            onNote = onNote,
            onEmiMonths = onEmiMonths,
            onSave = { showPayment = false; onSave() }
        )
    }
}

@Composable
private fun CalcKey(label: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val isOp = label in listOf("×", "−", "+", "C", "⌫")
    val isPlus = label == "+"
    Box(
        modifier.height(54.dp).clip(RoundedCornerShape(12.dp))
            .background(if (isPlus) DokanlyColors.Maroon else if (isOp) DokanlyColors.MaroonSoft else DokanlyColors.Bg)
            .clickable { onClick() },
        contentAlignment = Alignment.Center
    ) {
        Text(
            label,
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold,
            color = if (isPlus) Color.White else if (isOp) DokanlyColors.Maroon else DokanlyColors.Ink
        )
    }
}
