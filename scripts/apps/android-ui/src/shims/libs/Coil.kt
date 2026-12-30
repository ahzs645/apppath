package coil.compose

import androidx.compose.foundation.Image
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.layout.ContentScale

/** Draws a sample card for `sample:` addresses. Others show TCGer's own error picture. */
@Composable
fun AsyncImage(model: Any?, contentDescription: String?, modifier: Modifier = Modifier, placeholder: Painter? = null, error: Painter? = placeholder, contentScale: ContentScale = ContentScale.Fit) {
    val painter = com.ahmadjalil.tcger.preview.sampleArt(model?.toString().orEmpty()) ?: error ?: return
    Image(painter, contentDescription, modifier, contentScale = contentScale)
}
