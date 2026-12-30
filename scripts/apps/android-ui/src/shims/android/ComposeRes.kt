package androidx.compose.ui.res
import androidx.compose.runtime.Composable
@Composable fun stringResource(id: Int): String = com.ahmadjalil.tcger.strings[id]
@Composable fun stringResource(id: Int, vararg args: Any): String = com.ahmadjalil.tcger.strings[id].format(*args)
