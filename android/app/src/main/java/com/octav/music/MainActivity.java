package com.octav.music;

import android.content.Intent;
import android.net.Uri;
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

        dispatchOAuthIntentIfPresent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        dispatchOAuthIntentIfPresent(intent);
    }

    private void dispatchOAuthIntentIfPresent(Intent intent) {
        if (intent == null) return;
        Uri data = intent.getData();
        if (data != null && "com.octav.music".equals(data.getScheme()) && "auth-callback".equals(data.getHost())) {
            OctavPlaybackPlugin.handleAuthRedirect(data.toString());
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
        OctavIconPlugin.applyPendingAliasCleanup(this);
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
