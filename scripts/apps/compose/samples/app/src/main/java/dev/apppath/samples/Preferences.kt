package dev.apppath.samples

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp

@Preview
@Composable
fun PreferencesScreen() {
    var prices by remember { mutableStateOf(true) }
    Column(Modifier.fillMaxSize().padding(24.dp)) {
        Text("Preferences", style = MaterialTheme.typography.headlineLarge, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(28.dp))
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("Show prices", modifier = Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
            Switch(checked = prices, onCheckedChange = { prices = it })
        }
        Spacer(Modifier.height(24.dp))
        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(20.dp)) {
                Text("First editions", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(8.dp))
                if (prices) {
                    Text("8 copies · $90.00")
                } else {
                    Text("8 copies")
                }
            }
        }
    }
}
