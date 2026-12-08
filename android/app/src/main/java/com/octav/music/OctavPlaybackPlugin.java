package com.octav.music;

import android.Manifest;
import android.content.BroadcastReceiver;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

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

    private static volatile WeakReference<OctavPlaybackPlugin> activeInstance = new WeakReference<>(null);
    private static volatile String pendingAuthUrl = null;
    private final ExecutorService offlineDownloadExecutor = Executors.newSingleThreadExecutor();

    private BroadcastReceiver commandReceiver;

    public static void handleAuthRedirect(String url) {
        if (url == null || url.isEmpty()) return;
        pendingAuthUrl = url;
        OctavPlaybackPlugin instance = activeInstance.get();
        if (instance != null) {
            JSObject payload = new JSObject();
            payload.put("url", url);
            instance.notifyListeners("authCallback", payload, true);
        }
    }

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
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
        if (activeInstance.get() == this) {
            activeInstance = new WeakReference<>(null);
        }
        if (commandReceiver != null) {
            try {
                getContext().unregisterReceiver(commandReceiver);
            } catch (Exception ignored) {}
            commandReceiver = null;
        }
        offlineDownloadExecutor.shutdownNow();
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
        intent.putExtra("lyricsJson", call.getString("lyricsJson", ""));
        intent.putExtra("lyricsOffset", call.getDouble("lyricsOffset", 0d));
        intent.putExtra("playbackRate", call.getDouble("playbackRate", 1.0d));
        intent.putExtra("isPlaying", Boolean.TRUE.equals(call.getBoolean("isPlaying", false)));
        intent.putExtra("duration", call.getDouble("duration", 0d));
        intent.putExtra("currentTime", call.getDouble("currentTime", 0d));
        intent.putExtra("overlayEnabled", Boolean.TRUE.equals(call.getBoolean("overlayEnabled", true)));
        intent.putExtra("fitCamera", Boolean.TRUE.equals(call.getBoolean("fitCamera", true)));
        intent.putExtra("contentMode", call.getString("contentMode", "cover_lyric"));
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
    public void savePngImage(PluginCall call) {
        String dataUrl = call.getString("dataUrl", "");
        String rawFilename = call.getString("filename", "Octav-Export.png");
        byte[] bytes = decodePngBase64(dataUrl);
        if (bytes == null || bytes.length == 0) {
            call.reject("Invalid PNG payload");
            return;
        }
        String safeName = sanitizePngName(rawFilename);
        Context ctx = getContext();

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = ctx.getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Images.Media.DISPLAY_NAME, safeName);
                values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Octav");
                values.put(MediaStore.Images.Media.IS_PENDING, 1);

                Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    call.reject("Could not allocate MediaStore destination");
                    return;
                }
                try (OutputStream os = resolver.openOutputStream(uri)) {
                    if (os == null) {
                        call.reject("Could not open MediaStore stream");
                        return;
                    }
                    os.write(bytes);
                    os.flush();
                }
                values.clear();
                values.put(MediaStore.Images.Media.IS_PENDING, 0);
                resolver.update(uri, values, null, null);

                JSObject res = new JSObject();
                res.put("saved", true);
                res.put("path", "Pictures/Octav/" + safeName);
                res.put("uri", uri.toString());
                call.resolve(res);
                return;
            }

            File picDir = new File(ctx.getExternalFilesDir(Environment.DIRECTORY_PICTURES), "Octav");
            if (!picDir.exists() && !picDir.mkdirs()) {
                call.reject("Could not create Pictures/Octav directory");
                return;
            }
            File outFile = new File(picDir, safeName);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(bytes);
                fos.flush();
            }
            MediaScannerConnection.scanFile(ctx, new String[] { outFile.getAbsolutePath() }, new String[] { "image/png" }, null);

            JSObject res = new JSObject();
            res.put("saved", true);
            res.put("path", outFile.getAbsolutePath());
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Failed saving PNG: " + e.getMessage());
        }
    }

    @PluginMethod
    public void sharePngImage(PluginCall call) {
        String dataUrl = call.getString("dataUrl", "");
        String rawFilename = call.getString("filename", "Octav-Share.png");
        String title = call.getString("title", "Share from Octav");
        byte[] bytes = decodePngBase64(dataUrl);
        if (bytes == null || bytes.length == 0) {
            call.reject("Invalid PNG payload");
            return;
        }
        String safeName = sanitizePngName(rawFilename);
        Context ctx = getContext();

        try {
            File shareDir = new File(ctx.getCacheDir(), "shared");
            if (!shareDir.exists() && !shareDir.mkdirs()) {
                call.reject("Could not create share directory");
                return;
            }
            File outFile = new File(shareDir, safeName);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(bytes);
                fos.flush();
            }
            Uri contentUri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", outFile);
            Intent shareIntent = new Intent(Intent.ACTION_SEND);
            shareIntent.setType("image/png");
            shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
            shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            Intent chooser = Intent.createChooser(shareIntent, title);
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(chooser);

            JSObject res = new JSObject();
            res.put("shared", true);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Failed sharing PNG: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openExternalAuth(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || (!url.startsWith("https://") && !url.startsWith("http://"))) {
            call.reject("Invalid OAuth URL");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject res = new JSObject();
            res.put("opened", true);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Could not open external browser: " + e.getMessage());
        }
    }

    @PluginMethod
    public void consumePendingAuthUrl(PluginCall call) {
        String url = pendingAuthUrl;
        pendingAuthUrl = null;
        JSObject res = new JSObject();
        res.put("url", url != null ? url : "");
        call.resolve(res);
    }

    @PluginMethod
    public void cacheOfflineAudio(PluginCall call) {
        String trackId = call.getString("trackId", "");
        String urlStr = call.getString("url", "");
        if (trackId == null || trackId.isEmpty() || urlStr == null || !urlStr.startsWith("http")) {
            call.reject("Invalid offline download arguments");
            return;
        }
        Context ctx = getContext();
        File cacheDir = new File(ctx.getFilesDir(), "octav_offline");
        String safeId = trackId.replaceAll("[^a-zA-Z0-9._-]+", "_");
        File destFile = new File(cacheDir, safeId + ".audio");
        File tmpFile = new File(cacheDir, safeId + ".part");

        offlineDownloadExecutor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                if (!cacheDir.exists() && !cacheDir.mkdirs()) {
                    call.reject("Could not create offline audio directory");
                    return;
                }
                if (destFile.exists() && destFile.length() >= 1024) {
                    JSObject res = new JSObject();
                    res.put("cached", true);
                    res.put("path", destFile.getAbsolutePath());
                    res.put("size", destFile.length());
                    call.resolve(res);
                    return;
                }

                URL url = new URL(urlStr);
                conn = (HttpURLConnection) url.openConnection();
                conn.setInstanceFollowRedirects(true);
                conn.setConnectTimeout(10000);
                conn.setReadTimeout(20000);
                conn.setRequestProperty("User-Agent", "OctavAndroid/1.0");
                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) {
                    call.reject("HTTP " + code + " while caching track");
                    return;
                }

                long total = 0L;
                byte[] buf = new byte[16384];
                try (InputStream is = conn.getInputStream(); FileOutputStream fos = new FileOutputStream(tmpFile)) {
                    int read;
                    while ((read = is.read(buf)) != -1) {
                        fos.write(buf, 0, read);
                        total += read;
                    }
                    fos.flush();
                }

                if (total < 1024) {
                    tmpFile.delete();
                    call.reject("Downloaded audio too small");
                    return;
                }
                if (destFile.exists()) destFile.delete();
                if (!tmpFile.renameTo(destFile)) {
                    call.reject("Failed finalizing offline audio file");
                    return;
                }

                JSObject res = new JSObject();
                res.put("cached", true);
                res.put("path", destFile.getAbsolutePath());
                res.put("size", total);
                call.resolve(res);
            } catch (Exception e) {
                if (tmpFile.exists()) tmpFile.delete();
                call.reject("Offline cache download failed: " + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    @PluginMethod
    public void getOfflineAudioPath(PluginCall call) {
        String trackId = call.getString("trackId", "");
        if (trackId == null || trackId.isEmpty()) {
            JSObject res = new JSObject();
            res.put("exists", false);
            call.resolve(res);
            return;
        }
        File cacheDir = new File(getContext().getFilesDir(), "octav_offline");
        String safeId = trackId.replaceAll("[^a-zA-Z0-9._-]+", "_");
        File target = new File(cacheDir, safeId + ".audio");
        JSObject res = new JSObject();
        if (target.exists() && target.length() >= 1024) {
            res.put("exists", true);
            res.put("path", target.getAbsolutePath());
            res.put("size", target.length());
        } else {
            res.put("exists", false);
        }
        call.resolve(res);
    }

    @PluginMethod
    public void deleteOfflineAudio(PluginCall call) {
        String trackId = call.getString("trackId", "");
        File cacheDir = new File(getContext().getFilesDir(), "octav_offline");
        if (cacheDir.exists()) {
            if (trackId == null || trackId.isEmpty()) {
                File[] files = cacheDir.listFiles();
                if (files != null) {
                    for (File f : files) f.delete();
                }
            } else {
                String safeId = trackId.replaceAll("[^a-zA-Z0-9._-]+", "_");
                File target = new File(cacheDir, safeId + ".audio");
                if (target.exists()) target.delete();
            }
        }
        JSObject res = new JSObject();
        res.put("deleted", true);
        call.resolve(res);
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

    private static byte[] decodePngBase64(String dataUrl) {
        if (dataUrl == null || dataUrl.isEmpty()) return null;
        int commaIdx = dataUrl.indexOf(',');
        String b64 = commaIdx >= 0 ? dataUrl.substring(commaIdx + 1) : dataUrl;
        try {
            return Base64.decode(b64, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static String sanitizePngName(String raw) {
        String cleaned = (raw == null ? "Octav-Export" : raw).replaceAll("[^a-zA-Z0-9._-]+", "_");
        if (!cleaned.toLowerCase().endsWith(".png")) {
            cleaned = cleaned + ".png";
        }
        return cleaned;
    }
}
