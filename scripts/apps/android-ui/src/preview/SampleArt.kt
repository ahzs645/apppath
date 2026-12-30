package com.ahmadjalil.tcger.preview

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.Cloud
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.Eco
import androidx.compose.material.icons.filled.LocalFireDepartment
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.WaterDrop
import androidx.compose.material.icons.filled.WbSunny
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.runtime.Composable
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.rememberVectorPainter

private val art: Map<String, Pair<ImageVector, Color>> = mapOf(
    "Sunburst" to (Icons.Default.WbSunny to Color(0xFFFF9500)), "Thunder" to (Icons.Default.Bolt to Color(0xFF5856D6)), "Forest" to (Icons.Default.Eco to Color(0xFF34C759)),
    "Tide" to (Icons.Default.WaterDrop to Color(0xFF007AFF)), "Flame" to (Icons.Default.LocalFireDepartment to Color(0xFFFF3B30)), "Twilight" to (Icons.Default.DarkMode to Color(0xFFAF52DE)),
    "North Star" to (Icons.Default.Star to Color(0xFFFF2D55)), "Tempest" to (Icons.Default.Cloud to Color(0xFF30B0C7)), "Aurora" to (Icons.Default.AutoAwesome to Color(0xFF00897B)),
)

/** The plain card with a symbol that the Swift preview draws too. */
@Composable
internal fun sampleArt(address: String): Painter? {
    val (icon, color) = art[address.removePrefix("sample:")] ?: return null
    return CardPainter(rememberVectorPainter(icon), color)
}

private class CardPainter(private val icon: Painter, private val color: Color) : Painter() {
    override val intrinsicSize = Size(63f, 88f)
    override fun DrawScope.onDraw() {
        val unit = size.width / 63f
        drawRoundRect(color, cornerRadius = CornerRadius(5 * unit))
        drawRoundRect(Color.White.copy(alpha = 0.6f), Offset(4 * unit, 4 * unit), Size(size.width - 8 * unit, size.height - 8 * unit), CornerRadius(3 * unit), Stroke(unit))
        val side = Size(30 * unit, 30 * unit)
        translate((size.width - side.width) / 2, (size.height - side.height) / 2) { with(icon) { draw(side, colorFilter = ColorFilter.tint(Color.White)) } }
    }
    override fun equals(other: Any?) = other is CardPainter && other.color == color
    override fun hashCode() = color.hashCode()
}
