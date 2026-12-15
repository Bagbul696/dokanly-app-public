package com.bagbulshops.app.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val Navy = Color(0xFF102A56)
private val Gold = Color(0xFFD4A437)
private val Teal = Color(0xFF14B8A6)

/**
 * Splash: logo pieces fly in from four sides and assemble into the final mark.
 * Receipt body from top, bill lines from left, gold coin from bottom-right,
 * then the app name fades up. Total ~1.5s.
 */
@Composable
fun SplashScreen(onDone: () -> Unit) {
    val receipt = remember { Animatable(0f) }
    val lines = remember { Animatable(0f) }
    val coin = remember { Animatable(0f) }
    val name = remember { Animatable(0f) }

    LaunchedEffect(Unit) {
        launch { receipt.animateTo(1f, tween(550, easing = FastOutSlowInEasing)) }
        launch { delay(180); lines.animateTo(1f, tween(500, easing = FastOutSlowInEasing)) }
        launch { delay(320); coin.animateTo(1f, tween(550, easing = FastOutSlowInEasing)) }
        launch { delay(650); name.animateTo(1f, tween(450, easing = FastOutSlowInEasing)) }
        delay(1550)
        onDone()
    }

    Box(Modifier.fillMaxSize().background(Navy), contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Canvas(Modifier.size(190.dp)) {
                val w = size.width
                val h = size.height
                // Receipt body: drops in from top
                val ry = -h * 0.55f * (1f - receipt.value)
                val receiptW = w * 0.52f
                val receiptH = h * 0.78f
                val rx = w * 0.22f
                val rTop = h * 0.08f + ry
                drawRoundRect(
                    color = Color.White,
                    topLeft = Offset(rx, rTop),
                    size = Size(receiptW, receiptH),
                    cornerRadius = CornerRadius(18f, 18f),
                    alpha = receipt.value
                )
                // Zigzag bottom edge
                val zig = Path().apply {
                    val zy = rTop + receiptH
                    moveTo(rx, zy)
                    val step = receiptW / 6f
                    for (i in 0 until 6) {
                        lineTo(rx + step * i + step / 2f, zy + h * 0.045f)
                        lineTo(rx + step * (i + 1), zy)
                    }
                    close()
                }
                drawPath(zig, Color.White, alpha = receipt.value)
                // Bill lines: slide in from left
                val lx = -w * 0.4f * (1f - lines.value)
                val lineColors = listOf(Navy, Navy, Teal)
                lineColors.forEachIndexed { i, c ->
                    drawRoundRect(
                        color = c,
                        topLeft = Offset(rx + receiptW * 0.18f + lx, rTop + receiptH * (0.22f + i * 0.18f)),
                        size = Size(receiptW * 0.64f, h * 0.045f),
                        cornerRadius = CornerRadius(20f, 20f),
                        alpha = lines.value
                    )
                }
                // Gold coin: flies in from bottom-right with a slight overshoot scale
                val cx = w * 0.68f + w * 0.45f * (1f - coin.value)
                val cy = h * 0.72f + h * 0.45f * (1f - coin.value)
                val cr = w * 0.20f * (0.6f + 0.4f * coin.value)
                drawCircle(Gold, radius = cr, center = Offset(cx, cy), alpha = coin.value)
                drawCircle(
                    Navy, radius = cr * 0.82f, center = Offset(cx, cy),
                    style = Stroke(width = cr * 0.07f), alpha = coin.value * 0.35f
                )
            }
            Spacer(Modifier.height(18.dp))
            Text(
                "Dokanly",
                color = Color.White,
                fontSize = 30.sp,
                fontWeight = FontWeight.Bold,
                modifier = Modifier.graphicsLayer {
                    alpha = name.value
                    translationY = 24f * (1f - name.value)
                }
            )
            Text(
                "Bill • Khata • Stock",
                color = Gold,
                fontSize = 13.sp,
                modifier = Modifier.graphicsLayer { alpha = name.value }
            )
        }
    }
}
