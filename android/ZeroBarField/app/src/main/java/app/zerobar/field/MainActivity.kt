package app.zerobar.field

import android.graphics.Color as AndroidColor
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.ui.graphics.Color
import androidx.lifecycle.viewmodel.compose.viewModel
import app.zerobar.field.services.HybridAIEngine
import app.zerobar.field.ui.FieldNodeScreen

private val ZeroBarScheme = lightColorScheme(
    primary = Color(0xFFD9383A),
    onPrimary = Color.White,
    secondary = Color(0xFF059669),
    tertiary = Color(0xFF2563EB),
    background = Color(0xFFF3F5F7),
    surface = Color.White,
    error = Color(0xFFD9383A)
)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Initialize Firebase App Check (Debug / Play Integrity) + Offline Firestore Cache
        HybridAIEngine.configureFirebase(applicationContext)

        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(AndroidColor.TRANSPARENT, AndroidColor.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(AndroidColor.TRANSPARENT, AndroidColor.TRANSPARENT)
        )

        setContent {
            MaterialTheme(colorScheme = ZeroBarScheme) {
                val engine: HybridAIEngine = viewModel()
                FieldNodeScreen(engine = engine)
            }
        }
    }
}
