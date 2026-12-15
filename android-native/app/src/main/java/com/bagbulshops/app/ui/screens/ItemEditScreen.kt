package com.bagbulshops.app.ui.screens

import androidx.compose.foundation.background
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.bagbulshops.app.data.api.ItemDetailResponse
import com.bagbulshops.app.data.repo.VariantInput
import com.bagbulshops.app.domain.MoneyFmt
import com.bagbulshops.app.ui.components.AppCard
import com.bagbulshops.app.ui.components.DividerLine
import com.bagbulshops.app.ui.components.InfoRow
import com.bagbulshops.app.ui.components.LoadingBox
import com.bagbulshops.app.ui.components.PrimaryButton
import com.bagbulshops.app.ui.components.SecondaryButton
import com.bagbulshops.app.ui.components.SectionTitle
import com.bagbulshops.app.ui.components.fmtDateTime
import com.bagbulshops.app.ui.findActivity
import com.bagbulshops.app.ui.theme.DokanlyColors

data class VariantForm(
    val id: Long? = null,
    val name: String = "",
    val priceText: String = "",
    val mrpText: String = "",
    val buyText: String = "",
    val stockText: String = "0",
    val barcode: String = ""
)

data class ItemFormData(
    val name: String,
    val category: String,
    val sellPrice: Double,
    val buyPrice: Double,
    val mrp: Double?,
    val stock: Int?,
    val lowStock: Int,
    val barcode: String,
    val unit: String,
    val description: String,
    val photos: List<Long>,
    val variants: List<VariantInput>?,
    val active: Boolean,
    val hsn: String = ""
)

@Composable
fun ItemEditScreen(
    itemId: Long,
    detail: ItemDetailResponse?,
    loading: Boolean,
    saving: Boolean,
    onSave: (ItemFormData) -> Unit,
    onDelete: () -> Unit,
    onStockInOut: () -> Unit,
    onBack: () -> Unit,
    onUploadPhoto: (android.net.Uri, (Long, String?) -> Unit) -> Unit = { _, done -> done(0, "Photo upload is not ready") },
    photoUploading: Boolean = false,
    photoBitmaps: Map<Long, android.graphics.Bitmap> = emptyMap()
) {
    val isNew = itemId == 0L
    var name by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("") }
    var sellText by remember { mutableStateOf("") }
    var buyText by remember { mutableStateOf("") }
    var mrpText by remember { mutableStateOf("") }
    var stockText by remember { mutableStateOf("0") }
    var lowText by remember { mutableStateOf("3") }
    var barcode by remember { mutableStateOf("") }
    var hsn by remember { mutableStateOf("") }
    var unit by remember { mutableStateOf("piece") }
    var description by remember { mutableStateOf("") }
    var active by remember { mutableStateOf(true) }
    var useVariants by remember { mutableStateOf(false) }
    var variants by remember { mutableStateOf<List<VariantForm>>(emptyList()) }
    var error by remember { mutableStateOf<String?>(null) }
    var confirmDelete by remember { mutableStateOf(false) }
    var loaded by remember { mutableStateOf(isNew) }
    var photos by remember { mutableStateOf<List<Long>>(emptyList()) }
    var photoError by remember { mutableStateOf<String?>(null) }
    var captureUri by remember { mutableStateOf<android.net.Uri?>(null) }
    val context = androidx.compose.ui.platform.LocalContext.current

    fun handlePhotoUri(uri: android.net.Uri) {
        photoError = null
        onUploadPhoto(uri) { id, err ->
            if (id > 0) {
                if (photos.size < com.bagbulshops.app.data.photo.PhotoUpload.MAX_PHOTOS && id !in photos) photos = photos + id
            } else {
                photoError = err ?: "Photo could not be uploaded. Check internet and try again."
            }
        }
    }

    val activity = remember(context) { context.findActivity() }
    val galleryLauncher = if (activity != null) {
        androidx.activity.compose.rememberLauncherForActivityResult(
            androidx.activity.result.contract.ActivityResultContracts.GetContent()
        ) { uri -> if (uri != null) handlePhotoUri(uri) }
    } else null
    val cameraLauncher = if (activity != null) {
        androidx.activity.compose.rememberLauncherForActivityResult(
            androidx.activity.result.contract.ActivityResultContracts.TakePicture()
        ) { success ->
            val uri = captureUri
            if (success && uri != null) handlePhotoUri(uri)
        }
    } else null

    LaunchedEffect(detail) {
        val item = detail?.item
        if (item != null && !loaded) {
            name = item.name
            category = item.category
            sellText = trimNum(item.sellPrice)
            buyText = trimNum(item.buyPrice)
            mrpText = item.mrp?.let { trimNum(it) } ?: ""
            stockText = item.stock.toString()
            lowText = item.lowStock.toString()
            barcode = item.barcode ?: ""
            hsn = item.hsn ?: ""
            unit = item.unit ?: "piece"
            description = item.description ?: ""
            active = item.active == 1
            photos = item.photos
            if (item.variants.isNotEmpty()) {
                useVariants = true
                variants = item.variants.map {
                    VariantForm(it.id, it.name, trimNum(it.price), it.mrp?.let { m -> trimNum(m) } ?: "", it.buyPrice?.let { b -> trimNum(b) } ?: "", it.stock.toString(), it.barcode ?: "")
                }
            }
            loaded = true
        }
    }

    Column(Modifier.fillMaxSize().background(DokanlyColors.Bg)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onBack) { Icon(Icons.Filled.ArrowBack, contentDescription = "Back") }
            Text(if (isNew) "Add Item" else "Item", style = MaterialTheme.typography.titleLarge, color = DokanlyColors.Maroon, modifier = Modifier.weight(1f))
            if (!isNew) {
                Text("Stock in/out", color = DokanlyColors.Maroon, fontWeight = FontWeight.Bold, modifier = Modifier.padding(8.dp).let { it })
                IconButton(onClick = onStockInOut) { Icon(Icons.Filled.Add, contentDescription = "Stock in or out", tint = DokanlyColors.Maroon) }
            }
        }
        if (loading && !isNew) {
            LoadingBox("Loading item…")
            return@Column
        }
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 14.dp)) {
            AppCard {
                Column {
                    OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Item name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(value = category, onValueChange = { category = it }, label = { Text("Category (e.g. Cable, Saree)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedTextField(value = sellText, onValueChange = { sellText = it }, label = { Text("Sell price ₹ *") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(1f))
                        OutlinedTextField(value = mrpText, onValueChange = { mrpText = it }, label = { Text("MRP ₹") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(1f))
                    }
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedTextField(value = buyText, onValueChange = { buyText = it }, label = { Text("Buy price ₹") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(1f))
                        OutlinedTextField(value = unit, onValueChange = { unit = it }, label = { Text("Unit") }, singleLine = true, modifier = Modifier.weight(1f))
                    }
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedTextField(value = stockText, onValueChange = { stockText = it.filter { c -> c.isDigit() } }, label = { Text(if (useVariants) "Stock (from variants)" else "Stock") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), enabled = !useVariants, modifier = Modifier.weight(1f))
                        OutlinedTextField(value = lowText, onValueChange = { lowText = it.filter { c -> c.isDigit() } }, label = { Text("Low stock at") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                    }
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(value = barcode, onValueChange = { barcode = it }, label = { Text("Barcode (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = hsn,
                        onValueChange = { hsn = it.uppercase().filter { c -> c.isLetterOrDigit() }.take(12) },
                        label = { Text("HSN code (for GST invoice, optional)") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(value = description, onValueChange = { description = it }, label = { Text("Description (optional)") }, modifier = Modifier.fillMaxWidth())
                    Spacer(Modifier.height(8.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Show in shop", fontWeight = FontWeight.Bold)
                            Text("Off hides the item from billing and store.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        }
                        Switch(checked = active, onCheckedChange = { active = it }, colors = SwitchDefaults.colors(checkedTrackColor = DokanlyColors.Maroon))
                    }
                }
            }
            SectionTitle("Item photos")
            AppCard {
                Column {
                    Text(
                        "Photos show in Items, New Bill and your online store. The first photo is the main photo. Up to ${com.bagbulshops.app.data.photo.PhotoUpload.MAX_PHOTOS} photos.",
                        color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall
                    )
                    Spacer(Modifier.height(10.dp))
                    if (photos.isEmpty()) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            com.bagbulshops.app.ui.components.ProductPhoto(photoId = null, name = name.ifBlank { "Item" }, size = 72.dp)
                            Spacer(Modifier.width(10.dp))
                            Text("No photo yet — tap Camera or Gallery to add one.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        }
                    } else {
                        Row(
                            Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            photos.forEachIndexed { index, pid ->
                                Box {
                                    com.bagbulshops.app.ui.components.ProductPhoto(
                                        photoId = pid,
                                        name = name.ifBlank { "Item" },
                                        size = 76.dp,
                                        testBitmap = photoBitmaps[pid]
                                    )
                                    IconButton(
                                        onClick = { photos = photos.filterIndexed { i, _ -> i != index } },
                                        modifier = Modifier
                                            .align(Alignment.TopEnd)
                                            .padding(2.dp)
                                            .size(26.dp)
                                            .background(DokanlyColors.Red, CircleShape)
                                    ) {
                                        Icon(Icons.Filled.Close, contentDescription = "Remove photo", tint = androidx.compose.ui.graphics.Color.White, modifier = Modifier.size(16.dp))
                                    }
                                    if (index == 0) {
                                        com.bagbulshops.app.ui.components.Pill(
                                            "Main", DokanlyColors.Maroon, androidx.compose.ui.graphics.Color.White,
                                            Modifier.align(Alignment.BottomStart).padding(4.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                    if (photoUploading) {
                        Spacer(Modifier.height(8.dp))
                        Text("Uploading photo…", color = DokanlyColors.Maroon, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall)
                    }
                    if (photoError != null) {
                        Spacer(Modifier.height(8.dp))
                        Text(photoError!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall)
                    }
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        SecondaryButton(
                            text = "Camera",
                            enabled = !photoUploading && photos.size < com.bagbulshops.app.data.photo.PhotoUpload.MAX_PHOTOS,
                            onClick = {
                                try {
                                    val dir = java.io.File(context.cacheDir, "shared").apply { mkdirs() }
                                    val file = java.io.File(dir, "item-photo-" + System.currentTimeMillis() + ".jpg")
                                    val uri = androidx.core.content.FileProvider.getUriForFile(context, "com.bagbulshops.app.fileprovider", file)
                                    captureUri = uri
                                    cameraLauncher?.launch(uri) ?: run { photoError = "Camera is not available here. Use Gallery." }
                                } catch (_: Exception) {
                                    photoError = "Camera could not open. Use Gallery instead."
                                }
                            },
                            modifier = Modifier.weight(1f)
                        )
                        SecondaryButton(
                            text = "Gallery",
                            enabled = !photoUploading && photos.size < com.bagbulshops.app.data.photo.PhotoUpload.MAX_PHOTOS,
                            onClick = { galleryLauncher?.launch("image/*") ?: run { photoError = "Gallery is not available here." } },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }
            SectionTitle("Variants (size / colour / type)")
            AppCard {
                Column {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("This item has variants", fontWeight = FontWeight.Bold)
                            Text("Example: Data Cable — Type-C, V8. Each variant has its own price and stock.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                        }
                        Switch(
                            checked = useVariants,
                            onCheckedChange = {
                                useVariants = it
                                if (it && variants.isEmpty()) variants = listOf(VariantForm())
                            },
                            colors = SwitchDefaults.colors(checkedTrackColor = DokanlyColors.Maroon)
                        )
                    }
                    if (useVariants) {
                        Spacer(Modifier.height(10.dp))
                        variants.forEachIndexed { index, v ->
                            Column(Modifier.fillMaxWidth()) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text("Variant ${index + 1}", fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                                    IconButton(onClick = { variants = variants.filterIndexed { i, _ -> i != index } }) {
                                        Icon(Icons.Filled.Close, contentDescription = "Remove variant", tint = DokanlyColors.Red)
                                    }
                                }
                                OutlinedTextField(value = v.name, onValueChange = { t -> variants = variants.mapIndexed { i, x -> if (i == index) x.copy(name = t) else x } }, label = { Text("Variant name *") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                Spacer(Modifier.height(8.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    OutlinedTextField(value = v.priceText, onValueChange = { t -> variants = variants.mapIndexed { i, x -> if (i == index) x.copy(priceText = t) else x } }, label = { Text("Price ₹ *") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(1f))
                                    OutlinedTextField(value = v.stockText, onValueChange = { t -> variants = variants.mapIndexed { i, x -> if (i == index) x.copy(stockText = t.filter { c -> c.isDigit() }) else x } }, label = { Text("Stock") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                                }
                                Spacer(Modifier.height(8.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    OutlinedTextField(value = v.mrpText, onValueChange = { t -> variants = variants.mapIndexed { i, x -> if (i == index) x.copy(mrpText = t) else x } }, label = { Text("MRP ₹") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(1f))
                                    OutlinedTextField(value = v.buyText, onValueChange = { t -> variants = variants.mapIndexed { i, x -> if (i == index) x.copy(buyText = t) else x } }, label = { Text("Buy ₹") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(1f))
                                }
                                Spacer(Modifier.height(8.dp))
                                OutlinedTextField(value = v.barcode, onValueChange = { t -> variants = variants.mapIndexed { i, x -> if (i == index) x.copy(barcode = t) else x } }, label = { Text("Barcode (optional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                Spacer(Modifier.height(6.dp))
                                DividerLine()
                                Spacer(Modifier.height(6.dp))
                            }
                        }
                        SecondaryButton(text = "Add variant", onClick = { variants = variants + VariantForm() }, modifier = Modifier.fillMaxWidth())
                    }
                }
            }
            if (!isNew && detail != null && detail.moves.isNotEmpty()) {
                SectionTitle("Stock history")
                AppCard {
                    Column {
                        detail.moves.take(12).forEach { m ->
                            InfoRow(
                                "${m.kind} ${if (m.delta >= 0) "+" else ""}${m.delta} · ${fmtDateTime(m.at)}",
                                m.stockAfter?.let { "Stock $it" } ?: ""
                            )
                        }
                    }
                }
            }
            if (error != null) {
                Spacer(Modifier.height(10.dp))
                Text(error!!, color = DokanlyColors.Red, fontWeight = FontWeight.Bold)
            }
            Spacer(Modifier.height(14.dp))
            PrimaryButton(
                text = if (saving) "Saving…" else if (isNew) "Add Item" else "Save Item",
                enabled = !saving,
                onClick = {
                    val sell = MoneyFmt.parse(sellText)
                    val variantInputs: List<VariantInput>? = if (!useVariants) null else variants.mapNotNull { v ->
                        val price = MoneyFmt.parse(v.priceText)
                        if (v.name.isBlank() || price == null) null
                        else VariantInput(v.id, v.name.trim(), price, MoneyFmt.parse(v.mrpText), MoneyFmt.parse(v.buyText), v.stockText.toIntOrNull() ?: 0, v.barcode.trim())
                    }
                    error = when {
                        name.trim().length < 2 -> "Item name needs at least 2 letters"
                        sell == null || sell <= 0 -> "Enter a sell price above ₹0"
                        MoneyFmt.parse(mrpText) != null && sell != null && MoneyFmt.parse(mrpText)!! < sell -> "Sell price cannot be more than MRP"
                        useVariants && (variantInputs == null || variantInputs.size != variants.size || variantInputs.isEmpty()) -> "Every variant needs a name and price"
                        useVariants && variantInputs != null && variantInputs.map { it.name.lowercase() }.distinct().size != variantInputs.size -> "Variant names must be different"
                        else -> null
                    }
                    if (error == null && sell != null) {
                        onSave(
                            ItemFormData(
                                name = name.trim(),
                                category = category.trim(),
                                sellPrice = sell,
                                buyPrice = MoneyFmt.parse(buyText) ?: 0.0,
                                mrp = MoneyFmt.parse(mrpText),
                                stock = if (useVariants) null else (stockText.toIntOrNull() ?: 0),
                                lowStock = lowText.toIntOrNull() ?: 3,
                                barcode = barcode.trim(),
                                unit = unit.trim().ifBlank { "piece" },
                                description = description.trim(),
                                photos = photos,
                                variants = variantInputs,
                                active = active,
                                hsn = hsn.trim().uppercase()
                            )
                        )
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )
            if (!isNew) {
                Spacer(Modifier.height(10.dp))
                SecondaryButton(text = "Delete item", onClick = { confirmDelete = true }, modifier = Modifier.fillMaxWidth())
                Text("Deleted items go to the recycle bin on the website.", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 6.dp))
            }
            Spacer(Modifier.height(24.dp))
        }
    }
    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text("Delete this item?") },
            text = { Text("The item will move to the recycle bin. Old bills stay safe.") },
            confirmButton = { PrimaryButton(text = "Yes, delete", onClick = { confirmDelete = false; onDelete() }) },
            dismissButton = { SecondaryButton(text = "Keep item", onClick = { confirmDelete = false }) }
        )
    }
}

private fun trimNum(v: Double): String = if (v % 1.0 == 0.0) v.toLong().toString() else v.toString()
