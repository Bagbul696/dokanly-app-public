package com.bagbulshops.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

object DokanlyColors {
    val Maroon = Color(0xFF7F1D2D)
    val MaroonDark = Color(0xFF5F1420)
    val MaroonSoft = Color(0xFFF7E8EB)
    val Gold = Color(0xFFF59E0B)
    val GoldSoft = Color(0xFFFEF3C7)
    val Ink = Color(0xFF111827)
    val Muted = Color(0xFF5B6B82)
    val Bg = Color(0xFFF3F5F9)
    val Card = Color(0xFFFFFFFF)
    val Border = Color(0xFFD9E1EC)
    val Green = Color(0xFF15803D)
    val GreenSoft = Color(0xFFDCFCE7)
    val Red = Color(0xFFB91C1C)
    val RedSoft = Color(0xFFFEE2E2)
    val Orange = Color(0xFFEA580C)
    val OrangeSoft = Color(0xFFFFEDD5)
    val Blue = Color(0xFF1D4ED8)
    val BlueSoft = Color(0xFFDBEAFE)
    val GoldDark = Color(0xFF92400E)
    val Teal = Color(0xFF0F766E)
    val TealSoft = Color(0xFFCCFBF1)
    val Navy = Color(0xFF0F172A)
}

private val DokanlyScheme = lightColorScheme(
    primary = DokanlyColors.Maroon,
    onPrimary = Color.White,
    primaryContainer = DokanlyColors.MaroonSoft,
    onPrimaryContainer = DokanlyColors.MaroonDark,
    secondary = DokanlyColors.Gold,
    onSecondary = DokanlyColors.Ink,
    secondaryContainer = DokanlyColors.GoldSoft,
    onSecondaryContainer = DokanlyColors.Ink,
    background = DokanlyColors.Bg,
    onBackground = DokanlyColors.Ink,
    surface = DokanlyColors.Card,
    onSurface = DokanlyColors.Ink,
    surfaceVariant = Color(0xFFEEF2F7),
    onSurfaceVariant = DokanlyColors.Muted,
    outline = DokanlyColors.Border,
    error = DokanlyColors.Red,
    onError = Color.White,
    errorContainer = DokanlyColors.RedSoft,
    onErrorContainer = DokanlyColors.Red
)

private val DokanlyTypography = Typography(
    headlineSmall = TextStyle(fontSize = 22.sp, fontWeight = FontWeight.Bold),
    titleLarge = TextStyle(fontSize = 20.sp, fontWeight = FontWeight.Bold),
    titleMedium = TextStyle(fontSize = 17.sp, fontWeight = FontWeight.Bold),
    titleSmall = TextStyle(fontSize = 15.sp, fontWeight = FontWeight.Bold),
    bodyLarge = TextStyle(fontSize = 16.sp),
    bodyMedium = TextStyle(fontSize = 14.sp),
    bodySmall = TextStyle(fontSize = 12.5.sp),
    labelLarge = TextStyle(fontSize = 15.sp, fontWeight = FontWeight.Bold),
    labelMedium = TextStyle(fontSize = 13.sp, fontWeight = FontWeight.Bold),
    labelSmall = TextStyle(fontSize = 11.5.sp, fontWeight = FontWeight.Bold)
)

@Composable
fun DokanlyTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = DokanlyScheme, typography = DokanlyTypography, content = content)
}
