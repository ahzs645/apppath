package com.google.mlkit.vision.barcode
class Barcode(val rawValue: String?)
object BarcodeScanning { fun getClient() = com.google.mlkit.vision.common.Client<List<Barcode>>() }
