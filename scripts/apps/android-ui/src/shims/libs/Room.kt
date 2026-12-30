package androidx.room
import kotlin.reflect.KClass
annotation class Entity(val tableName: String = "", val foreignKeys: Array<ForeignKey> = [], val indices: Array<Index> = [], val primaryKeys: Array<String> = [])
annotation class ForeignKey(val entity: KClass<*>, val parentColumns: Array<String>, val childColumns: Array<String>, val onDelete: Int = 1) { companion object { const val CASCADE = 5; const val RESTRICT = 2; const val SET_NULL = 3 } }
annotation class Index(vararg val value: String, val unique: Boolean = false, val name: String = "")
annotation class PrimaryKey(val autoGenerate: Boolean = false)
annotation class ColumnInfo(val name: String = "", val defaultValue: String = "")
annotation class Embedded(val prefix: String = "")
annotation class Relation(val parentColumn: String, val entityColumn: String)
annotation class Ignore
