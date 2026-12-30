@file:Suppress("UNUSED_PARAMETER")
package com.google.mlkit.vision.common
class InputImage { companion object { fun fromBitmap(bitmap: Any, rotation: Int) = InputImage() } }
class Task<T> { fun addOnSuccessListener(done: (T) -> Unit) = this; fun addOnFailureListener(failed: (Exception) -> Unit) = apply { failed(Exception("Recognition is not part of this preview.")) } }
class Client<T> { fun process(image: InputImage) = Task<T>(); fun close() {} }
