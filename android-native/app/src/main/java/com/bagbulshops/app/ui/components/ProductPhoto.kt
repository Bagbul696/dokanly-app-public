package com.bagbulshops.app.ui.components

import android.graphics.Bitmap
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import coil.request.ImageRequest
import com.bagbulshops.app.data.api.BASE_URL
import com.bagbulshops.app.ui.theme.DokanlyColors

/** Pastel placeholder tints (same family as the Home tiles Bagbul likes). */
private val PHOTO_TINTS = listOf(
    DokanlyColors.MaroonSoft to DokanlyColors.Maroon,
    DokanlyColors.GoldSoft to DokanlyColors.GoldDark,
    DokanlyColors.BlueSoft to DokanlyColors.Blue,
    DokanlyColors.GreenSoft to DokanlyColors.Green,
    DokanlyColors.OrangeSoft to DokanlyColors.Orange,
    DokanlyColors.TealSoft to DokanlyColors.Teal
)

fun photoTintFor(name: String): Pair<Color, Color> {
    val h = name.trim().lowercase().fold(0) { acc, c -> acc * 31 + c.code }
    return PHOTO_TINTS[((h % PHOTO_TINTS.size) + PHOTO_TINTS.size) % PHOTO_TINTS.size]
}

fun productPhotoUrl(photoId: Long?): String? =
    if (photoId != null && photoId > 0) BASE_URL + "img/" + photoId else null

/**
 * Item photo thumbnail. Loads the shop's /img/{id} (immutable + Coil cache, so
 * slow-net lists stay fast) decoded at thumbnail size; shows a pastel
 * placeholder with the item initial instantly when there is no photo.
 * [testBitmap] is only for Paparazzi screenshots (no network there).
 */
@Composable
fun ProductPhoto(
    photoId: Long?,
    name: String,
    modifier: Modifier = Modifier,
    size: Dp = 48.dp,
    corner: Dp = 10.dp,
    testBitmap: Bitmap? = null
) {
    val shape = RoundedCornerShape(corner)
    val url = productPhotoUrl(photoId)
    Box(
        modifier
            .size(size)
            .clip(shape)
            .border(1.dp, DokanlyColors.Border, shape),
        contentAlignment = Alignment.Center
    ) {
        when {
            testBitmap != null -> Image(
                bitmap = testBitmap.asImageBitmap(),
                contentDescription = name,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize()
            )
            url != null -> {
                val px = with(LocalDensity.current) { size.roundToPx().coerceAtLeast(48) }
                AsyncImage(
                    model = ImageRequest.Builder(LocalContext.current)
                        .data(url)
                        .size(px)
                        .crossfade(true)
                        .build(),
                    contentDescription = name,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize()
                )
            }
            else -> PhotoPlaceholder(name, size)
        }
    }
}

@Composable
private fun PhotoPlaceholder(name: String, size: Dp) {
    val (bg, fg) = photoTintFor(name)
    Box(Modifier.fillMaxSize().background(bg), contentAlignment = Alignment.Center) {
        if (size >= 56.dp) {
            Icon(
                Icons.Filled.Inventory2,
                contentDescription = null,
                tint = fg.copy(alpha = 0.55f),
                modifier = Modifier.size(size * 0.42f)
            )
        } else {
            Text(
                name.trim().firstOrNull()?.uppercase() ?: "•",
                color = fg,
                fontWeight = FontWeight.Bold,
                fontSize = (size.value * 0.38f).sp
            )
        }
    }
}
