package java.security

/** SHA-256 in plain Kotlin. */
class MessageDigest private constructor() {
    private var data = ByteArray(0)
    fun update(bytes: ByteArray) { data += bytes }
    fun update(bytes: ByteArray, from: Int, length: Int) { data += bytes.copyOfRange(from, from + length) }
    fun digest(bytes: ByteArray): ByteArray { update(bytes); return digest() }
    fun digest(): ByteArray {
        val bits = data.size.toLong() * 8
        val padded = data + byteArrayOf(0x80.toByte()) + ByteArray((119 - data.size % 64) % 64) + ByteArray(8) { (bits ushr (56 - 8 * it)).toByte() }
        val h = intArrayOf(0x6a09e667, -0x4498517b, 0x3c6ef372, -0x5ab00ac6, 0x510e527f, -0x64fa9774, 0x1f83d9ab, 0x5be0cd19)
        val w = IntArray(64)
        for (block in padded.indices step 64) {
            for (i in 0..15) w[i] = (0..3).fold(0) { a, j -> (a shl 8) or (padded[block + i * 4 + j].toInt() and 0xff) }
            for (i in 16..63) { val a = w[i - 15]; val b = w[i - 2]; w[i] = w[i - 16] + (a.rotateRight(7) xor a.rotateRight(18) xor (a ushr 3)) + w[i - 7] + (b.rotateRight(17) xor b.rotateRight(19) xor (b ushr 10)) }
            val v = h.copyOf()
            for (i in 0..63) {
                val t1 = v[7] + (v[4].rotateRight(6) xor v[4].rotateRight(11) xor v[4].rotateRight(25)) + ((v[4] and v[5]) xor (v[4].inv() and v[6])) + k[i] + w[i]
                val t2 = (v[0].rotateRight(2) xor v[0].rotateRight(13) xor v[0].rotateRight(22)) + ((v[0] and v[1]) xor (v[0] and v[2]) xor (v[1] and v[2]))
                for (j in 7 downTo 1) v[j] = v[j - 1]
                v[4] += t1; v[0] = t1 + t2
            }
            for (i in 0..7) h[i] += v[i]
        }
        data = ByteArray(0)
        return ByteArray(32) { (h[it / 4] ushr (24 - 8 * (it % 4))).toByte() }
    }
    companion object {
        fun getInstance(name: String): MessageDigest { require(name == "SHA-256"); return MessageDigest() }
        fun isEqual(a: ByteArray, b: ByteArray) = a.contentEquals(b)
        private val primes = generateSequence(2) { it + 1 }.filter { n -> (2..n / 2).none { n % it == 0 } }.take(64).toList()
        private val k = IntArray(64) { i -> val root = kotlin.math.cbrt(primes[i].toDouble()); ((root - kotlin.math.floor(root)) * 4294967296.0).toLong().toInt() }
    }
}
