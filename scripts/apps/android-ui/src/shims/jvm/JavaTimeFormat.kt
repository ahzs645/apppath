package java.time.format
class DateTimeFormatter private constructor() { companion object { val ISO_INSTANT = DateTimeFormatter(); val RFC_1123_DATE_TIME = DateTimeFormatter(); fun ofPattern(@Suppress("UNUSED_PARAMETER") pattern: String) = DateTimeFormatter() } }
