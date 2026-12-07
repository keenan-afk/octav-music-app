package com.octav.music;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "OctavPlayback",
    permissions = {
        @Permission(
            strings = { Manifest.permission.POST_NOTIFICATIONS },
            alias = "notifications"
        )
    }
)
public class OctavPlaybackPlugin extends Plugin {

    private BroadcastReceiver commandReceiver;

    @Override
    public void load() {
        super.load();
        commandReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                String action = intent != null ? intent.getStringExtra("action") : null;
                if (action != null && !action.isEmpty()) {
                    JSObject payload = new JSObject();
                    payload.put("action", action);
                    notifyListeners("mediaCommand", payload);
                }
            }
        };

        IntentFilter filter = new IntentFilter(OctavPlaybackService.ACTION_MEDIA_COMMAND);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getContext().registerReceiver(commandReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            getContext().registerReceiver(commandReceiver, filter);
        }
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        if (commandReceiver != null) {
            try {
                getContext().unregisterReceiver(commandReceiver);
            } catch (Exception ignored) {}
            commandReceiver = null;
        }
    }

    @PluginMethod
    public void updateState(PluginCall call) {
        Context ctx = getContext();
        Intent intent = new Intent(ctx, OctavPlaybackService.class);
        intent.setAction(OctavPlaybackService.ACTION_UPDATE);
        intent.putExtra("title", call.getString("title", ""));
        intent.putExtra("artist", call.getString("artist", ""));
        intent.putExtra("cover", call.getString("cover", ""));
        intent.putExtra("lyric", call.getString("lyric", ""));
        intent.putExtra("isPlaying", Boolean.TRUE.equals(call.getBoolean("isPlaying", false)));
        intent.putExtra("duration", call.getDouble("duration", 0d));
        intent.putExtra("currentTime", call.getDouble("currentTime", 0d));
        intent.putExtra("overlayEnabled", Boolean.TRUE.equals(call.getBoolean("overlayEnabled", true)));
        intent.putExtra("pillStyle", call.getString("pillStyle", "oled"));
        intent.putExtra("cameraGap", call.getInt("cameraGap", 28));

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ctx.startForegroundService(intent);
        } else {
            ctx.startService(intent);
        }
        call.resolve();
    }

    @PluginMethod
    public void canDrawOverlays(PluginCall call) {
        boolean granted = Settings.canDrawOverlays(getContext());
        JSObject res = new JSObject();
        res.put("granted", granted);
        call.resolve(res);
    }

    @PluginMethod
    public void requestOverlayPermission(PluginCall call) {
        Context ctx = getContext();
        if (Settings.canDrawOverlays(ctx)) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        try {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + ctx.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        } catch (Exception ignored) {}
        JSObject res = new JSObject();
        res.put("granted", false);
        call.resolve(res);
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            getPermissionState("notifications") == PermissionState.GRANTED) {
            JSObject res = new JSObject();
            res.put("granted", true);
            call.resolve(res);
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationsCallback");
    }

    @PermissionCallback
    private void notificationsCallback(PluginCall call) {
        JSObject res = new JSObject();
        res.put("granted", getPermissionState("notifications") == PermissionState.GRANTED);
        call.resolve(res);
    }
}
