package java.util.concurrent.atomic
class AtomicLong(private var value: Long = 0) { fun get() = value; fun set(next: Long) { value = next }; fun incrementAndGet() = ++value; fun getAndIncrement() = value++; fun addAndGet(d: Long): Long { value += d; return value } }
class AtomicBoolean(private var value: Boolean = false) { fun get() = value; fun set(next: Boolean) { value = next }; fun compareAndSet(old: Boolean, next: Boolean) = (value == old).also { if (it) value = next }; fun getAndSet(next: Boolean) = value.also { value = next } }
class AtomicReference<T>(private var value: T) { fun get() = value; fun set(next: T) { value = next }; fun getAndSet(next: T) = value.also { value = next }; fun compareAndSet(old: T, next: T) = (value === old).also { if (it) value = next } }
