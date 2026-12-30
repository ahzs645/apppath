package androidx.biometric
class BiometricManager {
    fun canAuthenticate(@Suppress("UNUSED_PARAMETER") kinds: Int) = 12
    object Authenticators { const val BIOMETRIC_STRONG = 15; const val DEVICE_CREDENTIAL = 32768 }
    companion object { const val BIOMETRIC_SUCCESS = 0; fun from(@Suppress("UNUSED_PARAMETER") context: android.content.Context) = BiometricManager() }
}
