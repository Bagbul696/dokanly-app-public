package com.bagbulshops.app.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AlternateEmail
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bagbulshops.app.R
import com.bagbulshops.app.ui.GoogleTokenResult
import com.bagbulshops.app.ui.findActivity
import com.bagbulshops.app.ui.requestGoogleIdToken
import com.bagbulshops.app.ui.theme.DokanlyColors
import kotlinx.coroutines.launch

private val NavyTop = Color(0xFF102A56)
private val NavyBottom = Color(0xFF0B1B38)
private val GoldAccent = Color(0xFFD4A437)

/**
 * Premium two-option login: (1) Email or mobile number + password, (2) Continue with Google.
 * Navy brand header carries the final receipt+coin logo (same branding as the splash animation);
 * the form sits in a raised white card. Big 56dp touch targets for low-cost phones.
 */
@Composable
fun LoginScreen(
    initialMobile: String,
    busy: Boolean,
    error: String?,
    googleClientId: String = "",
    onLogin: (String, String) -> Unit,
    onGoogleToken: (String) -> Unit = {},
    onGoogleError: (String) -> Unit = {},
    onCreateAccount: () -> Unit = {}
) {
    var identifier by remember(initialMobile) { mutableStateOf(initialMobile) }
    var password by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var localError by remember { mutableStateOf<String?>(null) }
    var googleBusy by remember { mutableStateOf(false) }
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val shownError = localError ?: error
    val fieldShape = RoundedCornerShape(14.dp)
    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = DokanlyColors.Maroon,
        unfocusedBorderColor = DokanlyColors.Border,
        focusedLabelColor = DokanlyColors.Maroon,
        cursorColor = DokanlyColors.Maroon,
        focusedContainerColor = Color.White,
        unfocusedContainerColor = Color.White
    )

    Column(
        Modifier.fillMaxSize().background(DokanlyColors.Bg).verticalScroll(rememberScrollState())
    ) {
        // ---- Brand header ----
        Box(
            Modifier.fillMaxWidth()
                .background(Brush.verticalGradient(listOf(NavyTop, NavyBottom)))
                .padding(top = 44.dp, bottom = 64.dp, start = 24.dp, end = 24.dp),
            contentAlignment = Alignment.Center
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Box(
                    Modifier.size(104.dp)
                        .shadow(16.dp, RoundedCornerShape(28.dp))
                        .clip(RoundedCornerShape(28.dp))
                        .background(NavyTop)
                        .border(1.dp, Color.White.copy(alpha = 0.14f), RoundedCornerShape(28.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    Image(
                        painter = painterResource(R.drawable.ic_launcher_foreground),
                        contentDescription = "Dokanly logo",
                        modifier = Modifier.size(140.dp)
                    )
                }
                Spacer(Modifier.height(18.dp))
                Text("Dokanly", color = Color.White, fontSize = 32.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.5.sp)
                Spacer(Modifier.height(6.dp))
                Text("Bill  •  Khata  •  Stock", color = GoldAccent, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 1.2.sp)
                Spacer(Modifier.height(8.dp))
                Text(
                    "Your shop, in your pocket.",
                    color = Color.White.copy(alpha = 0.72f),
                    style = MaterialTheme.typography.bodyMedium,
                    textAlign = TextAlign.Center
                )
            }
        }

        // ---- Login card ----
        Surface(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp).offset(y = (-36).dp)
                .shadow(14.dp, RoundedCornerShape(24.dp)),
            shape = RoundedCornerShape(24.dp),
            color = Color.White
        ) {
            Column(Modifier.padding(24.dp)) {
                Text("Welcome back", color = DokanlyColors.Ink, fontSize = 22.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(4.dp))
                Text("Log in to your shop", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodyMedium)
                Spacer(Modifier.height(22.dp))

                OutlinedTextField(
                    value = identifier,
                    onValueChange = { identifier = it.trimStart().take(80); localError = null },
                    label = { Text("Email or mobile number") },
                    placeholder = { Text("you@example.com or 98XXXXXXXX") },
                    leadingIcon = { Icon(Icons.Filled.AlternateEmail, contentDescription = null, tint = DokanlyColors.Muted) },
                    singleLine = true,
                    isError = shownError != null,
                    shape = fieldShape,
                    colors = fieldColors,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                    modifier = Modifier.fillMaxWidth().height(64.dp)
                )
                Spacer(Modifier.height(14.dp))
                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it; localError = null },
                    label = { Text("Password") },
                    leadingIcon = { Icon(Icons.Filled.Lock, contentDescription = null, tint = DokanlyColors.Muted) },
                    singleLine = true,
                    isError = shownError != null,
                    shape = fieldShape,
                    colors = fieldColors,
                    visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                    trailingIcon = {
                        IconButton(onClick = { showPassword = !showPassword }) {
                            Icon(
                                if (showPassword) Icons.Filled.VisibilityOff else Icons.Filled.Visibility,
                                contentDescription = if (showPassword) "Hide password" else "Show password",
                                tint = DokanlyColors.Muted
                            )
                        }
                    },
                    modifier = Modifier.fillMaxWidth().height(64.dp)
                )

                if (shownError != null) {
                    Spacer(Modifier.height(14.dp))
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(DokanlyColors.RedSoft).padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Filled.ErrorOutline, contentDescription = null, tint = DokanlyColors.Red, modifier = Modifier.size(20.dp))
                        Spacer(Modifier.size(8.dp))
                        Text(shownError, color = DokanlyColors.Red, style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Medium)
                    }
                }

                Spacer(Modifier.height(22.dp))
                val anyBusy = busy || googleBusy
                Box(
                    Modifier.fillMaxWidth().height(56.dp)
                        .shadow(if (anyBusy) 0.dp else 6.dp, RoundedCornerShape(14.dp))
                        .clip(RoundedCornerShape(14.dp))
                        .background(if (anyBusy) DokanlyColors.Maroon.copy(alpha = 0.65f) else DokanlyColors.Maroon)
                        .clickable(enabled = !anyBusy) {
                            val id = identifier.trim()
                            when {
                                id.isEmpty() -> localError = "Enter your email or mobile number"
                                id.contains('@') && !id.contains('.') -> localError = "Write a correct email"
                                !id.contains('@') && id.filter { it.isDigit() }.length < 10 -> localError = "Enter your 10-digit mobile number"
                                password.isEmpty() -> localError = "Enter your password"
                                else -> onLogin(id, password)
                            }
                        },
                    contentAlignment = Alignment.Center
                ) {
                    if (busy) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CircularProgressIndicator(color = Color.White, modifier = Modifier.size(22.dp), strokeWidth = 2.5.dp)
                            Spacer(Modifier.size(10.dp))
                            Text("Logging in…", color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                        }
                    } else {
                        Text("Log in", color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                    }
                }

                if (googleClientId.isNotBlank()) {
                    Spacer(Modifier.height(20.dp))
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.weight(1f).height(1.dp).background(DokanlyColors.Border))
                        Text("  or  ", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Medium)
                        Box(Modifier.weight(1f).height(1.dp).background(DokanlyColors.Border))
                    }
                    Spacer(Modifier.height(20.dp))
                    Box(
                        Modifier.fillMaxWidth().height(56.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .background(Color.White)
                            .border(1.5.dp, DokanlyColors.Border, RoundedCornerShape(14.dp))
                            .clickable(enabled = !anyBusy) {
                                val activity = context.findActivity()
                                if (activity == null) {
                                    onGoogleError("Google sign-in failed. Try again.")
                                } else {
                                    googleBusy = true
                                    scope.launch {
                                        when (val r = requestGoogleIdToken(activity, googleClientId)) {
                                            is GoogleTokenResult.Ok -> onGoogleToken(r.idToken)
                                            is GoogleTokenResult.Cancelled -> onGoogleError(r.message)
                                            is GoogleTokenResult.Failed -> onGoogleError(r.message)
                                        }
                                        googleBusy = false
                                    }
                                }
                            },
                        contentAlignment = Alignment.Center
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            if (googleBusy) {
                                CircularProgressIndicator(color = DokanlyColors.Maroon, modifier = Modifier.size(22.dp), strokeWidth = 2.5.dp)
                                Spacer(Modifier.size(10.dp))
                                Text("Connecting…", color = DokanlyColors.Ink, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                            } else {
                                Image(
                                    painter = painterResource(R.drawable.ic_google_g),
                                    contentDescription = null,
                                    modifier = Modifier.size(22.dp)
                                )
                                Spacer(Modifier.size(12.dp))
                                Text("Continue with Google", color = DokanlyColors.Ink, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                }

                Spacer(Modifier.height(18.dp))
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.weight(1f).height(1.dp).background(DokanlyColors.Border))
                    Text("  New to Dokanly?  ", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                    Box(Modifier.weight(1f).height(1.dp).background(DokanlyColors.Border))
                }
                Spacer(Modifier.height(12.dp))
                Box(
                    Modifier.fillMaxWidth().height(52.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(DokanlyColors.MaroonSoft)
                        .clickable(enabled = !anyBusy) { onCreateAccount() },
                    contentAlignment = Alignment.Center
                ) {
                    Text("Create account", color = DokanlyColors.Maroon, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                }
            }
        }

        Spacer(Modifier.height(2.dp))
        Text(
            "Same shop, same data as the website.\nFirst time? Log in with your mobile number and password, then add your email and Google in Settings.",
            color = DokanlyColors.Muted,
            style = MaterialTheme.typography.bodySmall,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth().padding(horizontal = 32.dp)
        )
        Spacer(Modifier.height(28.dp))
    }
}
