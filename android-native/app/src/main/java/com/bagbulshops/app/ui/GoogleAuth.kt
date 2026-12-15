package com.bagbulshops.app.ui

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential

sealed interface GoogleTokenResult {
    data class Ok(val idToken: String) : GoogleTokenResult
    data class Cancelled(val message: String) : GoogleTokenResult
    data class Failed(val message: String) : GoogleTokenResult
}

fun Context.findActivity(): Activity? {
    var ctx: Context? = this
    while (ctx is ContextWrapper) {
        if (ctx is Activity) return ctx
        ctx = ctx.baseContext
    }
    return null
}

/** Ask Google (Credential Manager) for an ID token for [webClientId]. Never throws. */
suspend fun requestGoogleIdToken(activity: Activity, webClientId: String): GoogleTokenResult {
    if (webClientId.isBlank()) return GoogleTokenResult.Failed("Google login is not set up yet. Use your password.")
    val manager = CredentialManager.create(activity)
    val googleIdOption = GetGoogleIdOption.Builder()
        .setFilterByAuthorizedAccounts(false)
        .setServerClientId(webClientId)
        .setAutoSelectEnabled(false)
        .build()
    val request = GetCredentialRequest.Builder().addCredentialOption(googleIdOption).build()
    return try {
        val result = manager.getCredential(activity, request)
        extractToken(result.credential)
    } catch (e: NoCredentialException) {
        // No Google account ready on this device — fall back to the explicit Sign-in-with-Google sheet.
        try {
            val signInOption = GetSignInWithGoogleOption.Builder(webClientId).build()
            val fallback = GetCredentialRequest.Builder().addCredentialOption(signInOption).build()
            val result = manager.getCredential(activity, fallback)
            extractToken(result.credential)
        } catch (e2: GetCredentialCancellationException) {
            GoogleTokenResult.Cancelled("Google sign-in cancelled")
        } catch (e2: GetCredentialException) {
            GoogleTokenResult.Failed("Google sign-in failed. Check your internet and try again.")
        } catch (e2: Exception) {
            GoogleTokenResult.Failed("Google sign-in failed. Try again.")
        }
    } catch (e: GetCredentialCancellationException) {
        GoogleTokenResult.Cancelled("Google sign-in cancelled")
    } catch (e: GetCredentialException) {
        GoogleTokenResult.Failed("Google sign-in failed. Check your internet and try again.")
    } catch (e: Exception) {
        GoogleTokenResult.Failed("Google sign-in failed. Try again.")
    }
}

private fun extractToken(credential: androidx.credentials.Credential): GoogleTokenResult {
    if (credential is CustomCredential && credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
        return try {
            GoogleTokenResult.Ok(GoogleIdTokenCredential.createFrom(credential.data).idToken)
        } catch (e: Exception) {
            GoogleTokenResult.Failed("Google sign-in failed. Try again.")
        }
    }
    return GoogleTokenResult.Failed("Google sign-in failed. Try again.")
}
