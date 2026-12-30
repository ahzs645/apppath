package org.bouncycastle.crypto.signers
/** Never accepts a signature: the preview installs no signed packages. */
class Ed25519Signer { fun init(@Suppress("UNUSED_PARAMETER") signing: Boolean, @Suppress("UNUSED_PARAMETER") key: Any) {}; fun update(@Suppress("UNUSED_PARAMETER") bytes: ByteArray, @Suppress("UNUSED_PARAMETER") from: Int, @Suppress("UNUSED_PARAMETER") length: Int) {}; fun verifySignature(@Suppress("UNUSED_PARAMETER") signature: ByteArray) = false }
