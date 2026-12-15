package com.bagbulshops.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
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
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.ui.theme.DokanlyColors
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

fun fmtDateTime(epochMs: Long): String {
    if (epochMs <= 0) return ""
    return SimpleDateFormat("d MMM, h:mm a", Locale.ENGLISH).format(Date(epochMs))
}

fun fmtDate(epochMs: Long): String {
    if (epochMs <= 0) return ""
    return SimpleDateFormat("d MMM yyyy", Locale.ENGLISH).format(Date(epochMs))
}

fun todayKey(): String = SimpleDateFormat("yyyy-MM-dd", Locale.ENGLISH).format(Date())

@Composable
fun MoneyText(amount: Double, modifier: Modifier = Modifier, color: Color = DokanlyColors.Ink, size: Int = 15, bold: Boolean = true) {
    Text(
        MoneyFmt.rs(amount),
        modifier = modifier,
        color = color,
        fontSize = size.sp,
        fontWeight = if (bold) FontWeight.Bold else FontWeight.Normal,
        maxLines = 1
    )
}

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(text, modifier = modifier.padding(top = 14.dp, bottom = 8.dp), style = MaterialTheme.typography.titleMedium, color = DokanlyColors.Ink)
}

@Composable
fun AppCard(modifier: Modifier = Modifier, onClick: (() -> Unit)? = null, content: @Composable () -> Unit) {
    val shape = RoundedCornerShape(14.dp)
    val base = modifier.fillMaxWidth()
    Card(
        modifier = if (onClick != null) base.clickable { onClick() } else base,
        shape = shape,
        colors = CardDefaults.cardColors(containerColor = DokanlyColors.Card),
        border = androidx.compose.foundation.BorderStroke(1.dp, DokanlyColors.Border),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp)
    ) {
        Box(Modifier.padding(14.dp)) { content() }
    }
}

@Composable
fun Pill(text: String, bg: Color, fg: Color, modifier: Modifier = Modifier) {
    Box(
        modifier.clip(RoundedCornerShape(50)).background(bg).padding(horizontal = 9.dp, vertical = 3.dp)
    ) {
        Text(text, color = fg, fontSize = 11.5.sp, fontWeight = FontWeight.Bold, maxLines = 1)
    }
}

@Composable
fun StatusPill(status: String) {
    val (label, bg, fg) = when (status.lowercase()) {
        "placed", "new" -> Triple("NEW", DokanlyColors.GoldSoft, Color(0xFF92400E))
        "confirmed" -> Triple("Confirmed", Color(0xFFDBEAFE), Color(0xFF1D4ED8))
        "shipped" -> Triple("Shipped", Color(0xFFE0E7FF), Color(0xFF4338CA))
        "delivered" -> Triple("Delivered", DokanlyColors.GreenSoft, DokanlyColors.Green)
        "cancelled", "canceled" -> Triple("Cancelled", DokanlyColors.RedSoft, DokanlyColors.Red)
        "void" -> Triple("Void", DokanlyColors.RedSoft, DokanlyColors.Red)
        "ok" -> Triple("Saved", DokanlyColors.GreenSoft, DokanlyColors.Green)
        else -> Triple(status.replaceFirstChar { it.uppercase() }, DokanlyColors.MaroonSoft, DokanlyColors.Maroon)
    }
    Pill(label, bg, fg)
}

@Composable
fun PayModePill(mode: String, due: Double) {
    if (due > 0) Pill("Due ${MoneyFmt.rs(due)}", DokanlyColors.OrangeSoft, DokanlyColors.Orange)
    else Pill(
        when (mode.lowercase()) { "upi" -> "UPI"; "split" -> "Split"; "due" -> "Due"; else -> "Cash" },
        DokanlyColors.GreenSoft, DokanlyColors.Green
    )
}

@Composable
fun EmptyState(title: String, message: String, modifier: Modifier = Modifier) {
    Column(
        modifier.fillMaxWidth().padding(horizontal = 24.dp, vertical = 28.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(title, style = MaterialTheme.typography.titleMedium, color = DokanlyColors.Ink, textAlign = TextAlign.Center)
        Spacer(Modifier.height(6.dp))
        Text(message, style = MaterialTheme.typography.bodyMedium, color = DokanlyColors.Muted, textAlign = TextAlign.Center)
    }
}

@Composable
fun LoadingBox(message: String = "Loading…") {
    Column(Modifier.fillMaxWidth().padding(28.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        CircularProgressIndicator(color = DokanlyColors.Maroon)
        Spacer(Modifier.height(10.dp))
        Text(message, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
fun PrimaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.heightIn(min = 52.dp),
        shape = RoundedCornerShape(12.dp),
        colors = ButtonDefaults.buttonColors(containerColor = DokanlyColors.Maroon, contentColor = Color.White)
    ) { Text(text, fontSize = 16.sp, fontWeight = FontWeight.Bold) }
}

@Composable
fun SecondaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.heightIn(min = 52.dp),
        shape = RoundedCornerShape(12.dp),
        colors = ButtonDefaults.outlinedButtonColors(contentColor = DokanlyColors.Maroon),
        border = androidx.compose.foundation.BorderStroke(1.5.dp, DokanlyColors.Maroon)
    ) { Text(text, fontSize = 15.sp, fontWeight = FontWeight.Bold) }
}

@Composable
fun SheetHeader(title: String, onClose: () -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(title, style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
        IconButton(onClick = onClose) { Icon(Icons.Filled.Close, contentDescription = "Close") }
    }
}

@Composable
fun AvatarCircle(name: String, size: Int = 44) {
    val initial = name.trim().firstOrNull()?.uppercase() ?: "?"
    Box(
        Modifier.size(size.dp).clip(CircleShape).background(DokanlyColors.MaroonSoft),
        contentAlignment = Alignment.Center
    ) {
        Text(initial, color = DokanlyColors.Maroon, fontWeight = FontWeight.Bold, fontSize = (size / 2.2).sp)
    }
}

@Composable
fun TileButton(icon: ImageVector, label: String, bg: Color, fg: Color, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Column(
        modifier.height(84.dp).clip(RoundedCornerShape(14.dp)).background(bg).clickable { onClick() }.padding(vertical = 8.dp, horizontal = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Icon(icon, contentDescription = label, tint = fg, modifier = Modifier.size(26.dp))
        Spacer(Modifier.height(5.dp))
        Text(label, color = DokanlyColors.Ink, fontSize = 12.5.sp, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis, textAlign = TextAlign.Center)
    }
}

@Composable
fun InfoRow(label: String, value: String, valueColor: Color = DokanlyColors.Ink) {
    Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label, color = DokanlyColors.Muted, style = MaterialTheme.typography.bodyMedium)
        Text(value, color = valueColor, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold, maxLines = 1)
    }
}

@Composable
fun DividerLine() {
    Box(Modifier.fillMaxWidth().height(1.dp).background(DokanlyColors.Border))
}

@Composable
fun CountBadge(count: Int, modifier: Modifier = Modifier) {
    if (count <= 0) return
    Box(
        modifier.clip(CircleShape).background(DokanlyColors.Red).padding(horizontal = 6.dp, vertical = 1.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(if (count > 99) "99+" else count.toString(), color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold)
    }
}

@Composable
fun OfflineBanner(text: String = "No internet — showing saved data. New bills will sync when you are back online.") {
    Surface(color = DokanlyColors.GoldSoft, modifier = Modifier.fillMaxWidth()) {
        Text(text, color = Color(0xFF92400E), fontSize = 12.5.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp))
    }
}
