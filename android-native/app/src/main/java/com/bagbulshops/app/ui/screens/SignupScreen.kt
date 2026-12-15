package com.bagbulshops.app.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Storefront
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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.bagbulshops.app.R
import com.bagbulshops.app.data.api.SignupRequest
import com.bagbulshops.app.ui.theme.DokanlyColors

private val NavyTop = Color(0xFF102A56)
private val NavyBottom = Color(0xFF0B1B38)
private val GoldAccent = Color(0xFFD4A437)

fun slugSuggestion(shopName: String): String {
    val s = shopName.lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-')
    return s.take(30).trim('-')
}

/** Create Account — same premium branding as the login screen. On success the new shop opens empty and ready. */
@Composable
fun SignupScreen(
    busy: Boolean,
    error: String?,
    onSignup: (SignupRequest) -> Unit,
    onBackToLogin: () -> Unit
) {
    var shopName by remember { mutableStateOf("") }
    var ownerName by remember { mutableStateOf("") }
    var mobile by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var slug by remember { mutableStateOf("") }
    var slugTouched by remember { mutableStateOf(false) }
    var password by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var localError by remember { mutableStateOf<String?>(null) }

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
        Box(
            Modifier.fillMaxWidth()
                .background(Brush.verticalGradient(listOf(NavyTop, NavyBottom)))
                .padding(top = 28.dp, bottom = 56.dp, start = 24.dp, end = 24.dp)
        ) {
            IconButton(
                onClick = onBackToLogin,
                modifier = Modifier.align(Alignment.TopStart).clip(RoundedCornerShape(12.dp)).background(Color.White.copy(alpha = 0.12f))
            ) {
                Icon(Icons.Filled.Close, contentDescription = "Back to login", tint = Color.White)
            }
            Column(
                Modifier.fillMaxWidth().padding(top = 6.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Box(
                    Modifier.size(84.dp)
                        .shadow(14.dp, RoundedCornerShape(24.dp))
                        .clip(RoundedCornerShape(24.dp))
                        .background(NavyTop),
                    contentAlignment = Alignment.Center
                ) {
                    Image(
                        painter = painterResource(R.drawable.ic_launcher_foreground),
                        contentDescription = "Dokanly logo",
                        modifier = Modifier.size(140.dp)
                    )
                }
                Spacer(Modifier.height(14.dp))
                Text("Create your shop", color = Color.White, fontSize = 26.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(4.dp))
                Text("Free billing, stock & online dokan", color = GoldAccent, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, letterSpacing = 0.8.sp)
            }
        }

        Surface(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp).offset(y = (-30).dp)
                .shadow(14.dp, RoundedCornerShape(24.dp)),
            shape = RoundedCornerShape(24.dp),
            color = Color.White
        ) {
            Column(Modifier.padding(24.dp)) {
                OutlinedTextField(
                    value = shopName,
                    onValueChange = { shopName = it.take(60); if (!slugTouched) slug = slugSuggestion(it); localError = null },
                    label = { Text("Shop name") },
                    placeholder = { Text("Rahul Mobile Store") },
                    leadingIcon = { Icon(Icons.Filled.Storefront, contentDescription = null, tint = DokanlyColors.Muted) },
                    singleLine = true, shape = fieldShape, colors = fieldColors,
                    modifier = Modifier.fillMaxWidth().height(64.dp)
                )
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = ownerName,
                    onValueChange = { ownerName = it.take(60); localError = null },
                    label = { Text("Your name") },
                    leadingIcon = { Icon(Icons.Filled.Person, contentDescription = null, tint = DokanlyColors.Muted) },
                    singleLine = true, shape = fieldShape, colors = fieldColors,
                    modifier = Modifier.fillMaxWidth().height(64.dp)
                )
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = mobile,
                    onValueChange = { mobile = it.filter { c -> c.isDigit() }.take(15); localError = null },
                    label = { Text("Mobile number") },
                    placeholder = { Text("98XXXXXXXX") },
                    leadingIcon = { Icon(Icons.Filled.Phone, contentDescription = null, tint = DokanlyColors.Muted) },
                    singleLine = true, shape = fieldShape, colors = fieldColors,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                    modifier = Modifier.fillMaxWidth().height(64.dp)
                )
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it.trimStart().take(80); localError = null },
                    label = { Text("Email (optional)") },
                    placeholder = { Text("you@example.com") },
                    leadingIcon = { Icon(Icons.Filled.AlternateEmail, contentDescription = null, tint = DokanlyColors.Muted) },
                    singleLine = true, shape = fieldShape, colors = fieldColors,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                    modifier = Modifier.fillMaxWidth().height(64.dp)
                )
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = slug,
                    onValueChange = { slug = it.lowercase().replace(Regex("[^a-z0-9-]"), "").take(30); slugTouched = true; localError = null },
                    label = { Text("Store link") },
                    placeholder = { Text("rahul-mobile") },
                    prefix = { Text("dokanlyapp.pages.dev/s/", color = DokanlyColors.Muted, fontSize = 12.sp) },
                    leadingIcon = { Icon(Icons.Filled.Link, contentDescription = null, tint = DokanlyColors.Muted) },
                    singleLine = true, shape = fieldShape, colors = fieldColors,
                    modifier = Modifier.fillMaxWidth().height(64.dp)
                )
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = password,
                    onValueChange = { password = it; localError = null },
                    label = { Text("Password") },
                    leadingIcon = { Icon(Icons.Filled.Lock, contentDescription = null, tint = DokanlyColors.Muted) },
                    singleLine = true, shape = fieldShape, colors = fieldColors,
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
                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = confirm,
                    onValueChange = { confirm = it; localError = null },
                    label = { Text("Confirm password") },
                    leadingIcon = { Icon(Icons.Filled.Lock, contentDescription = null, tint = DokanlyColors.Muted) },
                    singleLine = true, shape = fieldShape, colors = fieldColors,
                    visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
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

                Spacer(Modifier.height(20.dp))
                Box(
                    Modifier.fillMaxWidth().height(56.dp)
                        .shadow(if (busy) 0.dp else 6.dp, RoundedCornerShape(14.dp))
                        .clip(RoundedCornerShape(14.dp))
                        .background(if (busy) DokanlyColors.Maroon.copy(alpha = 0.65f) else DokanlyColors.Maroon)
                        .clickable(enabled = !busy) {
                            val cleanSlug = slug.trim('-')
                            when {
                                shopName.trim().length < 2 -> localError = "Write your shop name"
                                ownerName.trim().length < 2 -> localError = "Write your name"
                                mobile.filter { it.isDigit() }.length < 10 -> localError = "Mobile number should be 10 digits"
                                email.isNotBlank() && (!email.contains('@') || !email.contains('.')) -> localError = "Write a correct email"
                                cleanSlug.length < 3 -> localError = "Store link: 3-30 small letters, numbers or -"
                                password.length < 6 -> localError = "Password must be at least 6 characters"
                                password != confirm -> localError = "The two passwords are not the same"
                                else -> onSignup(
                                    SignupRequest(
                                        shopName = shopName.trim(),
                                        ownerName = ownerName.trim(),
                                        mobile = mobile.filter { it.isDigit() },
                                        slug = cleanSlug,
                                        email = email.trim().lowercase().ifBlank { null },
                                        password = password,
                                        confirm = confirm
                                    )
                                )
                            }
                        },
                    contentAlignment = Alignment.Center
                ) {
                    if (busy) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CircularProgressIndicator(color = Color.White, modifier = Modifier.size(22.dp), strokeWidth = 2.5.dp)
                            Spacer(Modifier.size(10.dp))
                            Text("Creating your shop…", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                        }
                    } else {
                        Text("Create account", color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.Bold)
                    }
                }

                Spacer(Modifier.height(16.dp))
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.weight(1f).height(1.dp).background(DokanlyColors.Border))
                    Text("  Already have an account?  ", color = DokanlyColors.Muted, style = MaterialTheme.typography.bodySmall)
                    Box(Modifier.weight(1f).height(1.dp).background(DokanlyColors.Border))
                }
                Spacer(Modifier.height(12.dp))
                Box(
                    Modifier.fillMaxWidth().height(52.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(DokanlyColors.MaroonSoft)
                        .clickable(enabled = !busy) { onBackToLogin() },
                    contentAlignment = Alignment.Center
                ) {
                    Text("Log in", color = DokanlyColors.Maroon, fontSize = 16.sp, fontWeight = FontWeight.Bold)
                }
            }
        }

        Text(
            "Your shop starts empty — add your own products.\nSame shop, same data as the website.",
            color = DokanlyColors.Muted,
            style = MaterialTheme.typography.bodySmall,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth().padding(horizontal = 32.dp)
        )
        Spacer(Modifier.height(28.dp))
    }
}
