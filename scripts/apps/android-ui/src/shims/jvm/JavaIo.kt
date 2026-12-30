// Files live in memory, so nothing outlasts the page and nothing leaves it.
package java.io

open class IOException(message: String? = null, cause: Throwable? = null) : Exception(message, cause)
class FileNotFoundException(message: String? = null) : IOException(message)
interface Closeable : AutoCloseable

internal object MemoryDisk { val files = mutableMapOf<String, ByteArray>(); val folders = mutableSetOf("/") }

class File(path: String) {
    constructor(parent: File?, child: String) : this(parent?.path.orEmpty().trimEnd('/') + "/" + child)
    constructor(parent: String, child: String) : this(File(parent), child)
    val path = path.replace(Regex("/+"), "/").let { if (it.length > 1) it.trimEnd('/') else it }
    val absolutePath get() = path
    val canonicalPath get() = path
    val canonicalFile get() = this
    val name get() = path.substringAfterLast('/')
    val extension get() = name.substringAfterLast('.', "")
    val nameWithoutExtension get() = name.substringBeforeLast('.')
    val parentFile: File? get() = path.substringBeforeLast('/', "").takeIf(String::isNotEmpty)?.let(::File)
    val parent: String? get() = parentFile?.path
    val isFile get() = path in MemoryDisk.files
    val isDirectory get() = path in MemoryDisk.folders
    fun exists() = isFile || isDirectory
    fun length(): Long = MemoryDisk.files[path]?.size?.toLong() ?: 0
    fun lastModified(): Long = 0
    fun mkdirs(): Boolean { if (exists()) return false; parentFile?.mkdirs(); return MemoryDisk.folders.add(path) }
    fun mkdir() = mkdirs()
    private fun children() = (MemoryDisk.files.keys + MemoryDisk.folders).filter { it.startsWith("$path/") }
    fun listFiles(): Array<File>? = if (isDirectory) children().filter { '/' !in it.removePrefix("$path/") }.map(::File).toTypedArray() else null
    fun listFiles(filter: (File) -> Boolean): Array<File>? = listFiles()?.filter(filter)?.toTypedArray()
    fun list(): Array<String>? = listFiles()?.map { it.name }?.toTypedArray()
    fun delete(): Boolean = MemoryDisk.files.remove(path) != null || MemoryDisk.folders.remove(path)
    fun deleteRecursively(): Boolean { children().forEach { File(it).delete() }; delete(); return true }
    fun renameTo(target: File): Boolean {
        val bytes = MemoryDisk.files.remove(path)
        if (bytes != null) { target.writeBytes(bytes); return true }
        if (!isDirectory) return false
        children().forEach { child -> val next = target.path + child.removePrefix(path); MemoryDisk.files.remove(child)?.let { File(next).writeBytes(it) } ?: run { MemoryDisk.folders.remove(child); File(next).mkdirs() } }
        MemoryDisk.folders.remove(path); target.mkdirs(); return true
    }
    fun readBytes(): ByteArray = MemoryDisk.files[path] ?: throw FileNotFoundException(path)
    fun readText(@Suppress("UNUSED_PARAMETER") charset: Any? = null) = readBytes().decodeToString()
    fun writeBytes(bytes: ByteArray) { parentFile?.mkdirs(); MemoryDisk.files[path] = bytes }
    fun writeText(text: String, @Suppress("UNUSED_PARAMETER") charset: Any? = null) = writeBytes(text.encodeToByteArray())
    fun inputStream(): InputStream = ByteArrayInputStream(readBytes())
    fun outputStream(): OutputStream = FileOutputStream(this)
    fun copyTo(target: File, @Suppress("UNUSED_PARAMETER") overwrite: Boolean = false) = target.also { it.writeBytes(readBytes()) }
    fun toPath() = java.nio.file.Path(this)
    override fun equals(other: Any?) = other is File && other.path == path
    override fun hashCode() = path.hashCode()
    override fun toString() = path
    companion object {
        const val separator = "/"
        fun createTempFile(prefix: String, suffix: String?, directory: File? = null) = File((directory?.path ?: "/tmp") + "/$prefix${kotlin.random.Random.nextInt(1_000_000)}${suffix ?: ".tmp"}").also { it.writeBytes(ByteArray(0)) }
    }
}

abstract class InputStream : Closeable {
    abstract fun readBytes(): ByteArray
    fun bufferedReader(@Suppress("UNUSED_PARAMETER") charset: Any? = null) = Reader(readBytes().decodeToString())
    fun copyTo(out: OutputStream): Long { val bytes = readBytes(); out.write(bytes); return bytes.size.toLong() }
    override fun close() {}
}
class ByteArrayInputStream(private val bytes: ByteArray) : InputStream() { override fun readBytes() = bytes }
class Reader(private val text: String) : Closeable { fun readText() = text; fun readLines() = text.lines(); override fun close() {} }

abstract class OutputStream : Closeable {
    abstract fun write(bytes: ByteArray)
    fun bufferedWriter(@Suppress("UNUSED_PARAMETER") charset: Any? = null) = Writer(this)
    open fun flush() {}
    override fun close() {}
}
class Writer(private val out: OutputStream) : Closeable { fun write(text: String) = out.write(text.encodeToByteArray()); override fun close() = out.close() }
class ByteArrayOutputStream : OutputStream() { private var all = ByteArray(0); override fun write(bytes: ByteArray) { all += bytes }; fun toByteArray() = all; fun size() = all.size }
class FileDescriptor { fun sync() {} }
class FileOutputStream(private val file: File) : OutputStream() {
    init { file.writeBytes(ByteArray(0)) }
    val fd = FileDescriptor()
    override fun write(bytes: ByteArray) = file.writeBytes(file.readBytes() + bytes)
}
