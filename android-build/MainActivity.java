package dev.scugkat.ponytownclient.test;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        View content = findViewById(android.R.id.content);
        content.setBackgroundColor(Color.BLACK);
        // Keep the game clear of the camera cutout, with a matching border on the opposite edge.
        ViewCompat.setOnApplyWindowInsetsListener(content, (view, windowInsets) -> {
            Insets safe = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            int vertical = Math.max(safe.top, safe.bottom);
            int horizontal = Math.max(safe.left, safe.right);
            int keyboard = windowInsets.getInsets(WindowInsetsCompat.Type.ime()).bottom;
            view.setPadding(horizontal, vertical, horizontal, Math.max(vertical, keyboard));
            return WindowInsetsCompat.CONSUMED;
        });
    }
}
