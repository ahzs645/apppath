package java.lang

import kotlin.reflect.KClass

class Class<T : Any>(val kotlin: KClass<T>) { val simpleName get() = kotlin.simpleName.orEmpty(); val name get() = simpleName }
fun interface Runnable { fun run() }
class Thread(private val body: Runnable? = null) {
    val id: Long = 1
    var name = "main"
    fun start() { body?.run() }
    companion object { private val main = Thread(); fun currentThread() = main; fun sleep(@Suppress("UNUSED_PARAMETER") millis: Long) {} }
}
