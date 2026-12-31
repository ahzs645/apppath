// What is on the screen, for the design checks, the borders and the list of
// components. The app draws into one picture, so only Compose itself knows.
@file:Suppress("INVISIBLE_MEMBER", "INVISIBLE_REFERENCE")
@file:OptIn(kotlin.js.ExperimentalJsExport::class)
package com.ahmadjalil.tcger.preview

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.currentComposer
import androidx.compose.runtime.tooling.CompositionData
import androidx.compose.runtime.tooling.CompositionGroup
import androidx.compose.runtime.tooling.LocalInspectionTables
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.isSpecified
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.layout.LayoutInfo
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.node.LayoutNode
import androidx.compose.ui.node.Owner
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.text.TextLayoutResult
import kotlinx.serialization.json.JsonArrayBuilder
import kotlinx.serialization.json.JsonObjectBuilder
import kotlinx.serialization.json.add
import kotlinx.serialization.json.addJsonArray
import kotlinx.serialization.json.addJsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

/** Every composition of the app: the screen, the rows of its lists and its dialogs. */
private object tables : AbstractMutableSet<CompositionData>() {
    private val all = mutableSetOf<CompositionData>()
    override val size get() = all.size
    override fun add(element: CompositionData) = all.add(element)
    override fun iterator() = all.iterator()
    // Compose keeps this set in a set of its own, so it has to stay the same key as it grows.
    override fun hashCode() = 1
    override fun equals(other: Any?) = this === other
}

/** Keeps the name and the file of each composable beside what it drew. */
@Composable internal fun Watched(content: @Composable () -> Unit) {
    currentComposer.collectParameterInformation()
    tables.add(currentComposer.compositionData)
    CompositionLocalProvider(LocalInspectionTables provides tables, content = content)
}

private fun eachNode(groups: Iterable<CompositionGroup>, see: (LayoutNode) -> Unit) {
    for (group in groups) {
        (group.node as? LayoutNode)?.let(see)
        eachNode(group.compositionGroups, see)
    }
}
/** The screen first, then the dialogs and menus over it. */
private fun owners(): Set<Owner> = buildSet {
    for (table in tables.toList()) eachNode(table.compositionGroups) { node -> node.owner?.let(::add) }
}

/** Android's own setting of this name, under Developer options. */
@JsExport fun showLayoutBounds(on: Boolean) { owners().forEach { if (it.showLayoutBounds != on) it.showLayoutBounds = on } }

private class Scale(val density: Float) {
    fun JsonArrayBuilder.box(at: Rect) { for (value in listOf(at.left, at.top, at.width, at.height)) add(kotlin.math.round(value / density * 10) / 10) }
    fun JsonObjectBuilder.box(name: String, at: Rect) { putJsonArray(name) { box(at) } }
}

private val named = Regex("^CC?\\((\\w+)\\)")
private val filed = Regex(":(\\w+\\.kt)#")
/** Adds this group's composables, the outer ones first, and gives the place that it takes. */
private fun JsonArrayBuilder.parts(group: CompositionGroup, scale: Scale): Rect? {
    val own = (group.node as? LayoutInfo)?.takeIf { it.isAttached && it.isPlaced && !it.isDeactivated }?.coordinates?.boundsInWindow()?.takeUnless { it.isEmpty }
    val name = group.sourceInfo?.let { info -> named.find(info)?.let { it.groupValues[1] to filed.find(info)?.groupValues?.get(1) } }
    var place = own
    val inner = mutableListOf<JsonArrayBuilder.() -> Unit>()
    for (child in group.compositionGroups) {
        val kept = kotlinx.serialization.json.buildJsonArray {
            val at = parts(child, scale) ?: return@buildJsonArray
            if (own == null) place = place?.let { Rect(minOf(it.left, at.left), minOf(it.top, at.top), maxOf(it.right, at.right), maxOf(it.bottom, at.bottom)) } ?: at
        }
        if (kept.isNotEmpty()) inner += { kept.forEach(::add) }
    }
    val at = place
    if (at != null && name?.second != null) addJsonArray { add(name.first); add(name.second); with(scale) { box(at) } }
    inner.forEach { it() }
    return at
}

private fun SemanticsNode.each(see: (SemanticsNode) -> Unit) { see(this); children.forEach { it.each(see) } }
private fun SemanticsNode.isOff(): Boolean = SemanticsProperties.Disabled in config || parent?.isOff() == true
private fun SemanticsNode.scrolls(): Boolean = SemanticsProperties.VerticalScrollAxisRange in config || SemanticsProperties.HorizontalScrollAxisRange in config || parent?.scrolls() == true
private fun SemanticsNode.words() = (config.getOrNull(SemanticsProperties.ContentDescription) ?: config.getOrNull(SemanticsProperties.Text)?.map { it.text }).orEmpty().joinToString(" ")

private fun JsonObjectBuilder.layer(owner: Owner, scale: Scale) {
    var dialog = false
    putJsonArray("texts") {
        owner.semanticsOwner.unmergedRootSemanticsNode.each { node ->
            if (SemanticsProperties.IsDialog in node.config) dialog = true
            val found = mutableListOf<TextLayoutResult>()
            node.config.getOrNull(SemanticsActions.GetTextLayoutResult)?.action?.invoke(found)
            val result = found.firstOrNull() ?: return@each
            val at = node.boundsInWindow
            if (at.isEmpty || result.layoutInput.text.isEmpty()) return@each
            val style = result.layoutInput.style
            addJsonObject {
                put("text", result.layoutInput.text.text)
                with(scale) { box("box", at) }
                if (style.color.isSpecified) put("colour", style.color.toArgb())
                if (style.fontSize.isSp) put("size", style.fontSize.value * result.layoutInput.density.fontScale)
                put("weight", style.fontWeight?.weight ?: 400)
                put("cut", result.isLineEllipsized(result.lineCount - 1) || result.didOverflowHeight)
                put("off", node.isOff())
            }
        }
    }
    putJsonArray("touches") {
        owner.semanticsOwner.rootSemanticsNode.each { node ->
            if (SemanticsActions.OnClick !in node.config || node.boundsInWindow.isEmpty) return@each
            addJsonObject {
                put("name", node.words())
                with(scale) { box("box", node.boundsInWindow); box("touch", node.touchBoundsInRoot) }
                put("off", node.isOff())
                put("scrolls", node.scrolls())
                put("field", SemanticsActions.SetText in node.config)
            }
        }
    }
    put("dialog", dialog)
}

/** Texts, touch targets and composables, in CSS pixels. */
@JsExport fun inspect(density: Double): String {
    val scale = Scale(density.toFloat())
    return buildJsonObject {
        putJsonArray("layers") { owners().forEach { addJsonObject { layer(it, scale) } } }
        putJsonArray("parts") { tables.toList().forEach { table -> table.compositionGroups.forEach { parts(it, scale) } } }
    }.toString()
}
