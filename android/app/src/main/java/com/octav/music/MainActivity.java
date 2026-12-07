package com.octav.music;

import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(OctavIconPlugin.class);
        registerPlugin(OctavPlaybackPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView wv = this.bridge.getWebView();
            WebSettings settings = wv.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
        }
    }

    @Override
    public void onStart() {
        super.onStart();
        notifyOverlayForeground(true);
    }

    @Override
    public void onStop() {
        super.onStop();
        notifyOverlayForeground(false);
    }

    private void notifyOverlayForeground(boolean inForeground) {
        if (!OctavPlaybackService.isServiceRunning) return;
        try {
            Intent intent = new Intent(this, OctavPlaybackService.class);
            intent.setAction(OctavPlaybackService.ACTION_FOREGROUND);
            intent.putExtra("foreground", inForeground);
            startService(intent);
        } catch (Exception ignored) {}
    }
}
