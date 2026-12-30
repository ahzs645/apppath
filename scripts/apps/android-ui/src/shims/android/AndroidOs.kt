@file:Suppress("UNUSED_PARAMETER")
package android.os
object Build { object VERSION { const val SDK_INT = 35 }; object VERSION_CODES { const val S = 31; const val TIRAMISU = 33; const val R = 30; const val Q = 29 }; const val MODEL = "Pixel" }
class PersistableBundle { fun putBoolean(key: String, value: Boolean) {} }
object SystemClock { fun elapsedRealtime() = System.currentTimeMillis(); fun uptimeMillis() = System.currentTimeMillis() }
