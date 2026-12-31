// Android's "Remove animations". Compose asks its coroutine context how fast to
// move. The page hands Compose Dispatchers.Main as that context, so the answer
// comes along with it.
@file:Suppress("INVISIBLE_MEMBER", "INVISIBLE_REFERENCE")
package com.ahmadjalil.tcger.preview

import androidx.compose.ui.MotionDurationScale
import kotlin.coroutines.CoroutineContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.MainCoroutineDispatcher
import kotlinx.coroutines.Runnable

internal object Motion : MotionDurationScale {
    var reduced = false
    override val scaleFactor get() = if (reduced) 0f else 1f
}

private class PhoneDispatcher(private val real: MainCoroutineDispatcher) : MainCoroutineDispatcher() {
    override val immediate get() = real.immediate
    override fun isDispatchNeeded(context: CoroutineContext) = real.isDispatchNeeded(context)
    override fun dispatch(context: CoroutineContext, block: Runnable) = real.dispatch(context, block)
    override fun plus(context: CoroutineContext): CoroutineContext = (real as CoroutineContext) + Motion + context
}

internal fun installMotion() = Dispatchers.injectMain(PhoneDispatcher(Dispatchers.Main))
