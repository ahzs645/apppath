package dev.apppath.samples

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp

@Preview
@Composable
fun CollectionScreen() {
    var count by remember { mutableStateOf(0) }
    Column(
        Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.Center,
    ) {
        Text("MY COLLECTION", style = MaterialTheme.typography.labelMedium)
        Spacer(Modifier.height(12.dp))
        Text("Card counter", style = MaterialTheme.typography.headlineLarge, fontWeight = FontWeight.Bold)
        Spacer(Modifier.height(24.dp))
        Card(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(20.dp)) {
                Text("Cards in this binder", style = MaterialTheme.typography.titleMedium)
                Spacer(Modifier.height(12.dp))
                Text(if (count == 1) "1 card" else "$count cards", style = MaterialTheme.typography.headlineMedium)
            }
        }
        Spacer(Modifier.height(20.dp))
        Button(onClick = { count++ }, modifier = Modifier.fillMaxWidth()) {
            Text("Add a card")
        }
        TextButton(onClick = { count = 0 }, modifier = Modifier.fillMaxWidth()) {
            Text("Reset")
        }
    }
}
