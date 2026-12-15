package com.bagbulshops.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.bagbulshops.app.data.local.ItemEntity
import com.bagbulshops.app.domain.StockRules
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.EmptyState
import com.bagbulshops.app.ui.components.MoneyText
import com.bagbulshops.app.ui.components.Pill
import com.bagbulshops.app.ui.theme.DokanlyColors

@Composable
fun ItemsScreen(
    items: List<ItemEntity>,
    categories: List<String>,
    onItemClick: (Long) -> Unit,
    onAddItem: () -> Unit,
    onBack: () -> Unit,
    showBack: Boolean = true,
    photoBitmaps: Map<Long, android.graphics.Bitmap> = emptyMap()
) {
    var query by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("All") }
    var stockFilter by remember { mutableStateOf("all") }

    val shown = remember(items, query, category, stockFilter) {
        val q = query.trim().lowercase()
        val filtered = items.filter { item ->
            (category == "All" || item.category == category) &&
                (q.isBlank() || item.name.lowercase().contains(q) || (item.barcode ?: "").lowercase().contains(q)) &&
                when (stockFilter) {
                    "low" -> StockRules.isLow(item.effectiveStock, item.lowStock)
                    "out" -> StockRules.isOutOfStock(item.effectiveStock, item.preorderOn)
                    else -> true
                }
        }
        StockRules.sortItems(filtered, { it.effectiveStock }, { it.preorderOn }, { it.name })
    }
    val outCount = items.count { StockRules.isOutOfStock(it.effectiveStock, it.preorderOn) }
    val lowCount = items.count { StockRules.isLow(it.effectiveStock, it.lowStock) }

    Scaffold(
        containerColor = DokanlyColors.Bg,
        floatingActionButton = {
            FloatingActionButton(onClick = onAddItem, containerColor = DokanlyColors.Maroon, contentColor = Color.White) {
                Icon(Icons.Filled.Add, contentDescription = "Add item")
            }
        }
    ) { padding ->
        Column(Modifier.fillMaxSize().padding(padding)) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                if (showBack) IconButton(onClick = onBack) { Icon(Icons.Filled.ArrowBack, contentDescription = "Back") }
                Column(Modifier.weight(1f).padding(start = if (showBack) 0.dp else 10.dp)) {
                    Text("Items / Stock", style = MaterialTheme.typography.titleLarge, color = DokanlyColors.Maroon)
                    Text("${items.size} items · ${StockRules.summaryText(lowCount, outCount)}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                }
            }
            Column(Modifier.padding(horizontal = 14.dp)) {
                OutlinedTextField(
                    value = query,
                    onValueChange = { query = it },
                    placeholder = { Text("Search item or barcode") },
                    leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(Modifier.height(8.dp))
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip("All stock", stockFilter == "all") { stockFilter = "all" }
                    FilterChip("Low stock", stockFilter == "low") { stockFilter = "low" }
                    FilterChip("Out of stock", stockFilter == "out") { stockFilter = "out" }
                    (listOf("All") + categories).forEach { cat ->
                        FilterChip(cat, category == cat) { category = cat }
                    }
                }
            }
            LazyColumn(Modifier.fillMaxSize().padding(horizontal = 14.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (shown.isEmpty()) {
                    item {
                        AppCard {
                            EmptyState(
                                if (items.isEmpty()) "No items yet" else "Nothing matches",
                                if (items.isEmpty()) "Tap + to add your first item with price and stock." else "Try a different search or filter."
                            )
                        }
                    }
                }
                items(shown, key = { it.id }) { item ->
                    val out = StockRules.isOutOfStock(item.effectiveStock, item.preorderOn)
                    val low = StockRules.isLow(item.effectiveStock, item.lowStock)
                    AppCard(onClick = { onItemClick(item.id) }) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            com.bagbulshops.app.ui.components.ProductPhoto(
                                photoId = item.photoId,
                                name = item.name,
                                size = 52.dp,
                                testBitmap = photoBitmaps[item.photoId ?: -1L]
                            )
                            Spacer(Modifier.width(10.dp))
                            Column(Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(item.name, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                                    if (item.active == 0) {
                                        Spacer(Modifier.width(6.dp))
                                        Pill("Hidden", DokanlyColors.Border, DokanlyColors.Muted)
                                    }
                                }
                                Text(
                                    listOfNotNull(item.category.ifBlank { null }, item.barcode?.ifBlank { null }).joinToString(" · "),
                                    color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis
                                )
                                Row(Modifier.padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Pill(
                                        when {
                                            out -> "Out of stock"
                                            item.preorderOn && item.effectiveStock <= 0 -> "Pre-order"
                                            low -> "Low · ${item.effectiveStock} left"
                                            else -> "Stock ${item.effectiveStock}"
                                        },
                                        when {
                                            out -> DokanlyColors.RedSoft
                                            low -> DokanlyColors.OrangeSoft
                                            else -> DokanlyColors.GreenSoft
                                        },
                                        when {
                                            out -> DokanlyColors.Red
                                            low -> DokanlyColors.Orange
                                            else -> DokanlyColors.Green
                                        }
                                    )
                                    if (item.vcount > 0) {
                                        Spacer(Modifier.width(6.dp))
                                        Pill("${item.vcount} variants", DokanlyColors.MaroonSoft, DokanlyColors.Maroon)
                                    }
                                }
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                MoneyText(item.sellPrice)
                                if (item.mrp != null && item.mrp > item.sellPrice) {
                                    Text("MRP ${com.bagbulshops.app.domain.MoneyFmt.rs(item.mrp)}", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                }
                item { Spacer(Modifier.height(70.dp)) }
            }
        }
    }
}
