package com.octav.music;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Outline;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewOutlineProvider;
import android.view.WindowManager;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.annotation.Nullable;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class OctavPlaybackService extends Service {

    public static final String ACTION_UPDATE = "com.octav.music.ACTION_UPDATE_PLAYBACK";
    public static final String ACTION_FOREGROUND = "com.octav.music.ACTION_APP_FOREGROUND";
    public static final String ACTION_MEDIA_COMMAND = "com.octav.music.MEDIA_COMMAND";

    private static final String ACTION_NOTIF_PREV = "com.octav.music.NOTIF_PREV";
    private static final String ACTION_NOTIF_TOGGLE = "com.octav.music.NOTIF_TOGGLE";
    private static final String ACTION_NOTIF_NEXT = "com.octav.music.NOTIF_NEXT";
    private static final String ACTION_NOTIF_STOP = "com.octav.music.NOTIF_STOP";

    public static volatile boolean isServiceRunning = false;

    private static final String CHANNEL_ID = "octav_media_playback";
    private static final int NOTIFICATION_ID = 7701;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService imageExecutor = Executors.newSingleThreadExecutor();

    private MediaSession mediaSession;
    private PowerManager.WakeLock wakeLock;
    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;
    private WindowManager windowManager;

    private String currentTitle = "";
    private String currentArtist = "";
    private String currentCoverUrl = "";
    private String currentLyric = "";
    private boolean isPlaying = false;
    private long durationMs = 0L;
    private long currentTimeMs = 0L;
    private boolean overlayEnabled = true;
    private String pillStyle = "oled";
    private int cameraGapPx = 28;
    private boolean isAppInForeground = true;

    private Bitmap currentBitmap = null;
    private String loadedBitmapUrl = "";

    // Dynamic Island Overlay Views
    private LinearLayout overlayRoot;
    private LinearLayout compactView;
    private LinearLayout expandedView;
    private ImageView compactCover;
    private TextView compactLyricText;
    private View compactStatusDot;
    private ImageView expandedCover;
    private TextView expandedTitle;
    private TextView expandedArtist;
    private TextView expandedLyric;
    private TextView btnPlayPause;
    private boolean isOverlayExpanded = false;
    private boolean isOverlayAttached = false;
    private WindowManager.LayoutParams overlayParams;

    private final AudioManager.OnAudioFocusChangeListener focusChangeListener = focusChange -> {
        if (focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT || focusChange == AudioManager.AUDIOFOCUS_LOSS) {
            if (isPlaying) {
                dispatchMediaCommand("pause");
            }
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        isServiceRunning = true;
        createNotificationChannel();
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        windowManager = (WindowManager) getSystemService(Context.WINDOW_SERVICE);

        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "octav:playback");
            wakeLock.setReferenceCounted(false);
        }

        mediaSession = new MediaSession(this, "OctavMediaSession");
        mediaSession.setFlags(
            MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS
        );
        mediaSession.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                dispatchMediaCommand("play");
            }

            @Override
            public void onPause() {
                dispatchMediaCommand("pause");
            }

            @Override
            public void onSkipToNext() {
                dispatchMediaCommand("next");
            }

            @Override
            public void onSkipToPrevious() {
                dispatchMediaCommand("prev");
            }

            @Override
            public void onStop() {
                dispatchMediaCommand("stop");
                stopForegroundCompat(true);
                stopSelf();
            }
        });
        mediaSession.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || intent.getAction() == null) {
            return START_STICKY;
        }

        String action = intent.getAction();
        switch (action) {
            case ACTION_UPDATE:
                currentTitle = safeStr(intent.getStringExtra("title"));
                currentArtist = safeStr(intent.getStringExtra("artist"));
                String newCover = safeStr(intent.getStringExtra("cover"));
                currentLyric = safeStr(intent.getStringExtra("lyric"));
                isPlaying = intent.getBooleanExtra("isPlaying", false);
                durationMs = Math.max(0L, (long) (intent.getDoubleExtra("duration", 0d) * 1000d));
                currentTimeMs = Math.max(0L, (long) (intent.getDoubleExtra("currentTime", 0d) * 1000d));
                overlayEnabled = intent.getBooleanExtra("overlayEnabled", true);
                pillStyle = safeStrOr(intent.getStringExtra("pillStyle"), "oled");
                cameraGapPx = Math.max(16, intent.getIntExtra("cameraGap", 28));

                if (!newCover.equals(currentCoverUrl)) {
                    currentCoverUrl = newCover;
                    loadCoverAsync(newCover);
                }

                updateWakeAndAudioFocus();
                updateMediaSessionAndNotification();
                mainHandler.post(this::refreshOverlay);
                break;

            case ACTION_FOREGROUND:
                isAppInForeground = intent.getBooleanExtra("foreground", true);
                if (isAppInForeground) {
                    isOverlayExpanded = false;
                }
                mainHandler.post(this::refreshOverlay);
                break;

            case ACTION_NOTIF_PREV:
                dispatchMediaCommand("prev");
                break;

            case ACTION_NOTIF_TOGGLE:
                dispatchMediaCommand("toggle");
                break;

            case ACTION_NOTIF_NEXT:
                dispatchMediaCommand("next");
                break;

            case ACTION_NOTIF_STOP:
                dispatchMediaCommand("pause");
                isPlaying = false;
                updateWakeAndAudioFocus();
                removeOverlayView();
                stopForegroundCompat(true);
                stopSelf();
                break;
        }

        return START_STICKY;
    }

    private void updateWakeAndAudioFocus() {
        if (isPlaying) {
            try {
                if (wakeLock != null && !wakeLock.isHeld()) {
                    wakeLock.acquire(4 * 60 * 60 * 1000L);
                }
            } catch (Exception ignored) {}

            if (audioManager != null) {
                try {
                    if (audioFocusRequest == null) {
                        AudioAttributes attrs = new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                            .build();
                        audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                            .setAudioAttributes(attrs)
                            .setOnAudioFocusChangeListener(focusChangeListener, mainHandler)
                            .build();
                    }
                    audioManager.requestAudioFocus(audioFocusRequest);
                } catch (Exception ignored) {}
            }
        } else {
            try {
                if (wakeLock != null && wakeLock.isHeld()) {
                    wakeLock.release();
                }
            } catch (Exception ignored) {}
        }
    }

    private void updateMediaSessionAndNotification() {
        if (currentTitle.isEmpty()) {
            Notification fallback = new Notification.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_launcher_fg_mono)
                .setContentTitle("Octav")
                .setContentText("Ready to play")
                .build();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIFICATION_ID, fallback, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIFICATION_ID, fallback);
            }
            return;
        }

        long actions = PlaybackState.ACTION_PLAY
            | PlaybackState.ACTION_PAUSE
            | PlaybackState.ACTION_PLAY_PAUSE
            | PlaybackState.ACTION_SKIP_TO_PREVIOUS
            | PlaybackState.ACTION_SKIP_TO_NEXT
            | PlaybackState.ACTION_STOP;

        int stateCode = isPlaying ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED;
        PlaybackState state = new PlaybackState.Builder()
            .setActions(actions)
            .setState(stateCode, currentTimeMs, isPlaying ? 1.0f : 0f)
            .build();
        mediaSession.setPlaybackState(state);

        MediaMetadata.Builder metaBuilder = new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, currentArtist)
            .putLong(MediaMetadata.METADATA_KEY_DURATION, durationMs);
        if (currentBitmap != null) {
            metaBuilder.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, currentBitmap);
        }
        mediaSession.setMetadata(metaBuilder.build());

        Intent launchIntent = new Intent(this, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
            this,
            100,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        PendingIntent prevPi = servicePendingIntent(ACTION_NOTIF_PREV, 101);
        PendingIntent togglePi = servicePendingIntent(ACTION_NOTIF_TOGGLE, 102);
        PendingIntent nextPi = servicePendingIntent(ACTION_NOTIF_NEXT, 103);
        PendingIntent stopPi = servicePendingIntent(ACTION_NOTIF_STOP, 104);

        Notification.Action prevAction = new Notification.Action.Builder(
            android.R.drawable.ic_media_previous,
            "Previous",
            prevPi
        ).build();

        Notification.Action toggleAction = new Notification.Action.Builder(
            isPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
            isPlaying ? "Pause" : "Play",
            togglePi
        ).build();

        Notification.Action nextAction = new Notification.Action.Builder(
            android.R.drawable.ic_media_next,
            "Next",
            nextPi
        ).build();

        Notification.Builder notifBuilder = new Notification.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_launcher_fg_mono)
            .setContentTitle(currentTitle)
            .setContentText(currentArtist.isEmpty() ? "Octav Music" : currentArtist)
            .setSubText(currentLyric.isEmpty() ? null : currentLyric)
            .setContentIntent(contentIntent)
            .setDeleteIntent(stopPi)
            .setOngoing(isPlaying)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(prevAction)
            .addAction(toggleAction)
            .addAction(nextAction)
            .setStyle(
                new Notification.MediaStyle()
                    .setMediaSession(mediaSession.getSessionToken())
                    .setShowActionsInCompactView(0, 1, 2)
            );

        if (currentBitmap != null) {
            notifBuilder.setLargeIcon(currentBitmap);
        }

        Notification notif = notifBuilder.build();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notif);
        }
    }

    private PendingIntent servicePendingIntent(String action, int requestCode) {
        Intent i = new Intent(this, OctavPlaybackService.class);
        i.setAction(action);
        return PendingIntent.getService(
            this,
            requestCode,
            i,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private void loadCoverAsync(String url) {
        if (url == null || url.isEmpty() || url.equals(loadedBitmapUrl)) {
            return;
        }
        imageExecutor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL u = new URL(url);
                conn = (HttpURLConnection) u.openConnection();
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(5000);
                conn.setDoInput(true);
                conn.connect();
                try (InputStream is = conn.getInputStream()) {
                    Bitmap decoded = BitmapFactory.decodeStream(is);
                    if (decoded != null) {
                        Bitmap scaled = Bitmap.createScaledBitmap(decoded, 256, 256, true);
                        mainHandler.post(() -> {
                            loadedBitmapUrl = url;
                            currentBitmap = scaled;
                            updateMediaSessionAndNotification();
                            refreshOverlay();
                        });
                    }
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    private void refreshOverlay() {
        boolean shouldShow = overlayEnabled
            && !isAppInForeground
            && !currentTitle.isEmpty()
            && Settings.canDrawOverlays(this)
            && windowManager != null;

        if (!shouldShow) {
            removeOverlayView();
            return;
        }

        ensureOverlayViews();
        bindOverlayData();

        if (!isOverlayAttached) {
            try {
                windowManager.addView(overlayRoot, overlayParams);
                isOverlayAttached = true;
            } catch (Exception ignored) {}
        } else {
            try {
                windowManager.updateViewLayout(overlayRoot, overlayParams);
            } catch (Exception ignored) {}
        }
    }

    private void ensureOverlayViews() {
        if (overlayRoot != null) return;

        overlayParams = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT
        );
        overlayParams.gravity = Gravity.TOP | Gravity.CENTER_HORIZONTAL;
        overlayParams.y = dp(8);

        overlayRoot = new LinearLayout(this);
        overlayRoot.setOrientation(LinearLayout.VERTICAL);
        overlayRoot.setGravity(Gravity.CENTER_HORIZONTAL);
        overlayRoot.setClipToPadding(false);

        // Compact Floating Pill
        compactView = new LinearLayout(this);
        compactView.setOrientation(LinearLayout.HORIZONTAL);
        compactView.setGravity(Gravity.CENTER_VERTICAL);
        compactView.setPadding(dp(10), dp(6), dp(12), dp(6));
        compactView.setElevation(dp(10));
        compactView.setOnClickListener(v -> {
            isOverlayExpanded = true;
            refreshOverlay();
        });

        compactCover = new ImageView(this);
        LinearLayout.LayoutParams ccParams = new LinearLayout.LayoutParams(dp(24), dp(24));
        ccParams.setMarginEnd(dp(8));
        compactCover.setLayoutParams(ccParams);
        compactCover.setScaleType(ImageView.ScaleType.CENTER_CROP);
        clipRounded(compactCover, dp(12));

        compactLyricText = new TextView(this);
        LinearLayout.LayoutParams clParams = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        clParams.setMarginEnd(dp(8));
        compactLyricText.setLayoutParams(clParams);
        compactLyricText.setMaxWidth(dp(210));
        compactLyricText.setSingleLine(true);
        compactLyricText.setEllipsize(TextUtils.TruncateAt.MARQUEE);
        compactLyricText.setSelected(true);
        compactLyricText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f);
        compactLyricText.setTypeface(Typeface.DEFAULT_BOLD);

        compactStatusDot = new View(this);
        LinearLayout.LayoutParams dotParams = new LinearLayout.LayoutParams(dp(8), dp(8));
        compactStatusDot.setLayoutParams(dotParams);

        compactView.addView(compactCover);
        compactView.addView(compactLyricText);
        compactView.addView(compactStatusDot);

        // Expanded Dynamic Island Card
        expandedView = new LinearLayout(this);
        expandedView.setOrientation(LinearLayout.VERTICAL);
        expandedView.setPadding(dp(14), dp(12), dp(14), dp(12));
        expandedView.setElevation(dp(14));
        LinearLayout.LayoutParams expRootParams = new LinearLayout.LayoutParams(dp(310), LinearLayout.LayoutParams.WRAP_CONTENT);
        expandedView.setLayoutParams(expRootParams);

        LinearLayout headerRow = new LinearLayout(this);
        headerRow.setOrientation(LinearLayout.HORIZONTAL);
        headerRow.setGravity(Gravity.CENTER_VERTICAL);

        expandedCover = new ImageView(this);
        LinearLayout.LayoutParams ecParams = new LinearLayout.LayoutParams(dp(44), dp(44));
        ecParams.setMarginEnd(dp(10));
        expandedCover.setLayoutParams(ecParams);
        expandedCover.setScaleType(ImageView.ScaleType.CENTER_CROP);
        clipRounded(expandedCover, dp(12));
        expandedCover.setOnClickListener(v -> openMainApp());

        LinearLayout metaCol = new LinearLayout(this);
        metaCol.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams metaParams = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        metaCol.setLayoutParams(metaParams);
        metaCol.setOnClickListener(v -> openMainApp());

        expandedTitle = new TextView(this);
        expandedTitle.setSingleLine(true);
        expandedTitle.setEllipsize(TextUtils.TruncateAt.END);
        expandedTitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f);
        expandedTitle.setTypeface(Typeface.DEFAULT_BOLD);

        expandedArtist = new TextView(this);
        expandedArtist.setSingleLine(true);
        expandedArtist.setEllipsize(TextUtils.TruncateAt.END);
        expandedArtist.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);

        metaCol.addView(expandedTitle);
        metaCol.addView(expandedArtist);

        TextView btnCollapse = makePillButton("Hide", () -> {
            isOverlayExpanded = false;
            refreshOverlay();
        });
        headerRow.addView(expandedCover);
        headerRow.addView(metaCol);
        headerRow.addView(btnCollapse);

        expandedLyric = new TextView(this);
        LinearLayout.LayoutParams elParams = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        elParams.topMargin = dp(8);
        elParams.bottomMargin = dp(10);
        expandedLyric.setLayoutParams(elParams);
        expandedLyric.setMaxLines(2);
        expandedLyric.setEllipsize(TextUtils.TruncateAt.END);
        expandedLyric.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f);
        expandedLyric.setTypeface(Typeface.DEFAULT_BOLD);
        expandedLyric.setTextColor(Color.parseColor("#1ED760"));

        LinearLayout controlsRow = new LinearLayout(this);
        controlsRow.setOrientation(LinearLayout.HORIZONTAL);
        controlsRow.setGravity(Gravity.CENTER_VERTICAL);

        TextView btnPrev = makeControlButton("|<<", () -> dispatchMediaCommand("prev"));
        btnPlayPause = makeControlButton("Pause", () -> dispatchMediaCommand("toggle"));
        TextView btnNext = makeControlButton(">>|", () -> dispatchMediaCommand("next"));
        TextView btnOpen = makeControlButton("Open App", this::openMainApp);

        controlsRow.addView(btnPrev);
        controlsRow.addView(btnPlayPause);
        controlsRow.addView(btnNext);
        controlsRow.addView(btnOpen);

        expandedView.addView(headerRow);
        expandedView.addView(expandedLyric);
        expandedView.addView(controlsRow);

        overlayRoot.addView(compactView);
        overlayRoot.addView(expandedView);
    }

    private TextView makePillButton(String label, Runnable onClick) {
        TextView tv = new TextView(this);
        tv.setText(label);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f);
        tv.setTypeface(Typeface.DEFAULT_BOLD);
        tv.setTextColor(Color.WHITE);
        tv.setPadding(dp(10), dp(4), dp(10), dp(4));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#26FFFFFF"));
        bg.setCornerRadius(dp(14));
        tv.setBackground(bg);
        tv.setOnClickListener(v -> onClick.run());
        return tv;
    }

    private TextView makeControlButton(String label, Runnable onClick) {
        TextView tv = new TextView(this);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, dp(34), 1f);
        lp.setMarginEnd(dp(4));
        tv.setLayoutParams(lp);
        tv.setGravity(Gravity.CENTER);
        tv.setText(label);
        tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f);
        tv.setTypeface(Typeface.DEFAULT_BOLD);
        tv.setTextColor(Color.WHITE);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#1EFFFFFF"));
        bg.setCornerRadius(dp(12));
        tv.setBackground(bg);
        tv.setOnClickListener(v -> onClick.run());
        return tv;
    }

    private void bindOverlayData() {
        boolean frosted = "frosted".equals(pillStyle);
        int bgColor = frosted
            ? Color.parseColor("#EBEEF3F8")
            : "smoked".equals(pillStyle)
            ? Color.parseColor("#DE12141C")
            : Color.parseColor("#F506070A");
        int strokeColor = frosted ? Color.parseColor("#550F141E") : Color.parseColor("#33FFFFFF");
        int textPrimary = frosted ? Color.parseColor("#0F141E") : Color.WHITE;
        int textSecondary = frosted ? Color.parseColor("#990F141E") : Color.parseColor("#B3FFFFFF");

        GradientDrawable compactBg = new GradientDrawable();
        compactBg.setColor(bgColor);
        compactBg.setCornerRadius(dp(22));
        compactBg.setStroke(dp(1), strokeColor);
        compactView.setBackground(compactBg);

        GradientDrawable expandedBg = new GradientDrawable();
        expandedBg.setColor(bgColor);
        expandedBg.setCornerRadius(dp(24));
        expandedBg.setStroke(dp(1), strokeColor);
        expandedView.setBackground(expandedBg);

        GradientDrawable dotBg = new GradientDrawable();
        dotBg.setShape(GradientDrawable.OVAL);
        dotBg.setColor(isPlaying ? Color.parseColor("#1ED760") : Color.parseColor("#88FFFFFF"));
        compactStatusDot.setBackground(dotBg);

        String headline = !currentLyric.isEmpty() ? currentLyric : currentTitle;
        compactLyricText.setText(headline);
        compactLyricText.setTextColor(textPrimary);

        expandedTitle.setText(currentTitle);
        expandedTitle.setTextColor(textPrimary);
        expandedArtist.setText(currentArtist);
        expandedArtist.setTextColor(textSecondary);
        expandedLyric.setText(headline);
        btnPlayPause.setText(isPlaying ? "Pause" : "Play");

        if (currentBitmap != null) {
            compactCover.setImageBitmap(currentBitmap);
            expandedCover.setImageBitmap(currentBitmap);
        } else {
            compactCover.setImageResource(R.mipmap.ic_launcher_obsidian);
            expandedCover.setImageResource(R.mipmap.ic_launcher_obsidian);
        }

        compactView.setVisibility(isOverlayExpanded ? View.GONE : View.VISIBLE);
        expandedView.setVisibility(isOverlayExpanded ? View.VISIBLE : View.GONE);
    }

    private void openMainApp() {
        Intent i = new Intent(this, MainActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        startActivity(i);
    }

    private void removeOverlayView() {
        if (isOverlayAttached && overlayRoot != null && windowManager != null) {
            try {
                windowManager.removeViewImmediate(overlayRoot);
            } catch (Exception ignored) {}
            isOverlayAttached = false;
        }
    }

    private void dispatchMediaCommand(String action) {
        Intent cmd = new Intent(ACTION_MEDIA_COMMAND);
        cmd.setPackage(getPackageName());
        cmd.putExtra("action", action);
        sendBroadcast(cmd);
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "Octav Playback Controls",
                NotificationManager.IMPORTANCE_LOW
            );
            ch.setDescription("Keeps Octav music playing smoothly in background");
            ch.setShowBadge(false);
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) {
                nm.createNotificationChannel(ch);
            }
        }
    }

    private void stopForegroundCompat(boolean removeNotification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(removeNotification ? STOP_FOREGROUND_REMOVE : STOP_FOREGROUND_DETACH);
        } else {
            stopForeground(removeNotification);
        }
    }

    private void clipRounded(View v, int radiusPx) {
        v.setClipToOutline(true);
        v.setOutlineProvider(new ViewOutlineProvider() {
            @Override
            public void getOutline(View view, Outline outline) {
                outline.setRoundRect(0, 0, view.getWidth(), view.getHeight(), radiusPx);
            }
        });
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value,
            getResources().getDisplayMetrics()
        ));
    }

    private static String safeStr(String s) {
        return s == null ? "" : s;
    }

    private static String safeStrOr(String s, String fallback) {
        return (s == null || s.isEmpty()) ? fallback : s;
    }

    @Override
    public void onDestroy() {
        isServiceRunning = false;
        super.onDestroy();
        removeOverlayView();
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        } catch (Exception ignored) {}
        try {
            if (audioManager != null && audioFocusRequest != null) {
                audioManager.abandonAudioFocusRequest(audioFocusRequest);
            }
        } catch (Exception ignored) {}
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
        }
        imageExecutor.shutdownNow();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
