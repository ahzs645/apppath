@file:Suppress("UNUSED_PARAMETER")
package android.view
object HapticFeedbackConstants { const val CONFIRM = 16; const val REJECT = 17; const val LONG_PRESS = 0; const val CLOCK_TICK = 4; const val CONTEXT_CLICK = 6; const val KEYBOARD_TAP = 3; const val GESTURE_END = 13; const val VIRTUAL_KEY = 1 }
class View { fun performHapticFeedback(kind: Int) = true }
