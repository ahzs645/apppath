package com.google.mlkit.vision.text
class Text(val text: String)
object TextRecognition { fun getClient(@Suppress("UNUSED_PARAMETER") options: Any) = com.google.mlkit.vision.common.Client<Text>() }
