package dev.apppath.samples

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.material3.*
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import kotlinx.coroutines.launch

// Host the same two files that Source reads. Keep both pages composed, so
// switching tabs preserves a count until the activity actually restarts.
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(colorScheme = if (isSystemInDarkTheme()) darkColorScheme() else lightColorScheme()) {
                val pager = rememberPagerState { 2 }
                val scope = rememberCoroutineScope()
                Surface(Modifier.fillMaxSize().safeDrawingPadding()) {
                    Column {
                        HorizontalPager(pager, Modifier.weight(1f), beyondViewportPageCount = 1) { page ->
                            if (page == 0) CollectionScreen() else PreferencesScreen()
                        }
                        TabRow(selectedTabIndex = pager.currentPage) {
                            listOf("Collection", "Preferences").forEachIndexed { index, title ->
                                Tab(
                                    selected = pager.currentPage == index,
                                    onClick = { scope.launch { pager.scrollToPage(index) } },
                                    text = { Text(title) },
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
