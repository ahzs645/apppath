// Stands in for the Android Keystore. Nothing in the preview is written to disk.
package com.ahmadjalil.tcger.data.preferences

class SecretCipher {
    fun encrypt(value: String) = value
    fun decrypt(value: String) = value
}
