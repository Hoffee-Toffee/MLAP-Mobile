package com.mlap;

import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Handler;
import android.os.Looper;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.ReadableMap;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.bridge.WritableNativeMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;
import java.lang.ref.WeakReference;
import java.util.HashMap;
import java.util.Map;
import java.util.Objects;

/**
 * One MediaSessionCompat per queue. Notification buttons route through the session
 * callback so there are no custom broadcast actions and no PendingIntent extra issues.
 *
 * JS API:
 *   showNotification(track, isPlaying, notificationId, positionMs, durationMs) → Promise
 *   dismissNotification(notificationId) → void
 *
 * Events emitted to JS:  'NowPlayingNotification' → { action, notificationId }
 *   action: 'playpause' | 'next' | 'previous'
 */
public class NowPlayingNotificationModule extends ReactContextBaseJavaModule {

    private static final String TAG = "NowPlayingNotif";
    private static final String CHANNEL_ID = "now_playing_channel";
    /** Extra key placed in the MainActivity intent when the notification is tapped. */
    static final String EXTRA_NOTIF_ID = "mlap_notif_id";
    /** Intent action used so MainActivity can distinguish notification taps from normal launches. */
    static final String ACTION_OPEN_QUEUE = "com.mlap.OPEN_QUEUE";

    // Weak ref so MainActivity can emit "open" events to JS without a hard dependency cycle.
    private static WeakReference<ReactApplicationContext> staticContextRef = new WeakReference<>(null);

    /**
     * Called from MainActivity.onNewIntent / onCreate when the notification is tapped.
     * Emits { action:'open', notificationId } to JS.
     */
    public static void handleOpenIntent(Intent intent) {
        if (!ACTION_OPEN_QUEUE.equals(intent.getAction())) return;
        int notifId = intent.getIntExtra(EXTRA_NOTIF_ID, -1);
        if (notifId == -1) return;
        ReactApplicationContext ctx = staticContextRef.get();
        if (ctx == null || !ctx.hasActiveCatalystInstance()) return;
        Log.d(TAG, "handleOpenIntent: notifId=" + notifId);
        WritableMap map = new WritableNativeMap();
        map.putString("action", "open");
        map.putInt("notificationId", notifId);
        ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
           .emit("NowPlayingNotification", map);
    }

    // ── per-queue state cache (used to suppress no-op notify() calls) ──────────
    private static class QueueSnapshot {
        String title, artist, artworkPath;
        boolean isPlaying;
        // We coarsen position to 5-second buckets to avoid constant rebuilds
        // while still keeping the progress bar reasonably accurate.
        long positionBucketMs;
        long durationMs;

        boolean sameAs(String t, String ar, String art, boolean playing,
                       long posBucket, long dur) {
            return Objects.equals(title, t)
                && Objects.equals(artist, ar)
                && Objects.equals(artworkPath, art)
                && isPlaying == playing
                && positionBucketMs == posBucket
                && durationMs == dur;
        }
    }

    private final ReactApplicationContext reactContext;
    private final NotificationManager notificationManager;
    // notificationId → MediaSession
    private final Map<Integer, MediaSessionCompat> sessions = new HashMap<>();
    // notificationId → last state
    private final Map<Integer, QueueSnapshot> snapshots = new HashMap<>();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private BroadcastReceiver actionReceiver;
    // notificationId → latest built notification, for queues that are playing.
    // Drives PlaybackService: foreground while any queue plays.
    private final Map<Integer, android.app.Notification> playingNotifications = new HashMap<>();

    // Required for RN NativeEventEmitter
    @ReactMethod public void addListener(String eventName) {}
    @ReactMethod public void removeListeners(double count) {}

    public NowPlayingNotificationModule(ReactApplicationContext context) {
        super(context);
        this.reactContext = context;
        staticContextRef = new WeakReference<>(context);
        this.notificationManager =
            (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        createNotificationChannel();
        registerActionReceiver();
    }

    private void registerActionReceiver() {
        if (actionReceiver != null) return;
        actionReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                String action = intent.getStringExtra("action");
                int notifId  = intent.getIntExtra("notificationId", -1);
                Log.d(TAG, "BroadcastReceiver.onReceive: action=" + action + " notifId=" + notifId);
                if (action != null && notifId != -1) {
                    emitAction(action, notifId);
                }
            }
        };
        IntentFilter filter = new IntentFilter();
        filter.addAction("com.mlap.NP_ACTION_PLAYPAUSE");
        filter.addAction("com.mlap.NP_ACTION_NEXT");
        filter.addAction("com.mlap.NP_ACTION_PREVIOUS");
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.TIRAMISU) {
            reactContext.registerReceiver(actionReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            reactContext.registerReceiver(actionReceiver, filter);
        }
    }

    @Override
    public String getName() { return "NowPlayingNotification"; }

    // ── public JS-callable methods ───────────────────────────────────────────

    @ReactMethod
    public void showNotification(ReadableMap track, boolean isPlaying,
                                 int notificationId, double positionMs,
                                 double durationMs, Promise promise) {
        final String title  = track.hasKey("title")   ? track.getString("title")   : "Unknown Title";
        final String artist = track.hasKey("artist")  ? track.getString("artist")  : "Unknown Artist";
        final String artworkPath = track.hasKey("artwork") ? track.getString("artwork") : null;
        final long posBucket = (long)(positionMs / 5000) * 5000; // 5-second bucket
        final long durMs = (long) durationMs;

        // Suppress if nothing meaningful changed
        QueueSnapshot snap = snapshots.get(notificationId);
        if (snap != null && snap.sameAs(title, artist, artworkPath, isPlaying, posBucket, durMs)) {
            if (promise != null) promise.resolve(true);
            return;
        }

        QueueSnapshot newSnap = new QueueSnapshot();
        newSnap.title = title; newSnap.artist = artist; newSnap.artworkPath = artworkPath;
        newSnap.isPlaying = isPlaying; newSnap.positionBucketMs = posBucket; newSnap.durationMs = durMs;
        snapshots.put(notificationId, newSnap);

        mainHandler.post(() -> {
            try {
                MediaSessionCompat session = getOrCreateSession(notificationId);

                // Update metadata (title, artist, artwork, duration)
                Bitmap artwork = loadArtwork(artworkPath);
                MediaMetadataCompat.Builder metaBuilder = new MediaMetadataCompat.Builder()
                    .putString(MediaMetadataCompat.METADATA_KEY_TITLE, title)
                    .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, artist)
                    .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, durMs);
                if (artwork != null) {
                    metaBuilder.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, artwork);
                }
                session.setMetadata(metaBuilder.build());

                // Update playback state (drives progress bar; OS interpolates between updates)
                int pbState = isPlaying ? PlaybackStateCompat.STATE_PLAYING
                                        : PlaybackStateCompat.STATE_PAUSED;
                PlaybackStateCompat pbStateCompat = new PlaybackStateCompat.Builder()
                    .setActions(
                        PlaybackStateCompat.ACTION_PLAY |
                        PlaybackStateCompat.ACTION_PAUSE |
                        PlaybackStateCompat.ACTION_PLAY_PAUSE |
                        PlaybackStateCompat.ACTION_SKIP_TO_NEXT |
                        PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS |
                        PlaybackStateCompat.ACTION_SEEK_TO)
                    .setState(pbState, (long) positionMs, isPlaying ? 1.0f : 0.0f)
                    .build();
                session.setPlaybackState(pbStateCompat);

                // Build notification using MediaStyle backed by this session
                // Tap on notification body → bring app to foreground via activity PendingIntent.
                // getBroadcast() cannot start activities on API 29+; getActivity() always can.
                PendingIntent openPi = buildOpenActivityIntent(notificationId);

                PendingIntent prevPi = buildActionIntent(notificationId, "previous", 0);
                PendingIntent ppPi   = buildActionIntent(notificationId, "playpause", 1);
                PendingIntent nextPi = buildActionIntent(notificationId, "next", 2);

                NotificationCompat.Builder builder = new NotificationCompat.Builder(reactContext, CHANNEL_ID)
                    .setContentTitle(title)
                    .setContentText(artist)
                    // Status-bar icons must be a single-colour silhouette; the full-colour
                    // launcher icon showed as a plain square.
                    .setSmallIcon(R.drawable.ic_stat_music)
                    .setContentIntent(openPi)
                    .setOnlyAlertOnce(true)
                    .setOngoing(isPlaying)
                    .setPriority(NotificationCompat.PRIORITY_LOW)
                    .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                    .addAction(android.R.drawable.ic_media_previous, "Previous", prevPi)
                    .addAction(isPlaying ? android.R.drawable.ic_media_pause
                                        : android.R.drawable.ic_media_play,
                               isPlaying ? "Pause" : "Play", ppPi)
                    .addAction(android.R.drawable.ic_media_next, "Next", nextPi)
                    .setStyle(new androidx.media.app.NotificationCompat.MediaStyle()
                        .setMediaSession(session.getSessionToken())
                        .setShowActionsInCompactView(0, 1, 2));
                if (artwork != null) {
                    builder.setLargeIcon(artwork);
                }

                Log.d(TAG, "notify id=" + notificationId + " playing=" + isPlaying
                      + " pos=" + (long)positionMs + "/" + durMs);
                android.app.Notification notification = builder.build();
                notificationManager.notify(notificationId, notification);
                updateForegroundService(notificationId, isPlaying ? notification : null);

                if (promise != null) promise.resolve(true);
            } catch (Exception e) {
                Log.e(TAG, "showNotification error", e);
                if (promise != null) promise.reject("notification_error", e);
            }
        });
    }

    @ReactMethod
    public void dismissNotification(int notificationId) {
        // In order, on the main thread: release the foreground service first. If the
        // service still owns this notification when it's cancelled, the cancel is
        // ignored and stopping the service then leaves the notification behind.
        mainHandler.post(() -> {
            updateForegroundService(notificationId, null);
            notificationManager.cancel(notificationId);
            MediaSessionCompat session = sessions.remove(notificationId);
            if (session != null) session.release();
            snapshots.remove(notificationId);
        });
    }

    // ── internal helpers ─────────────────────────────────────────────────────

    /** Keeps PlaybackService in the foreground while at least one queue is playing. Main thread. */
    private void updateForegroundService(int notificationId, android.app.Notification playingNotification) {
        if (playingNotification != null) {
            playingNotifications.put(notificationId, playingNotification);
        } else {
            playingNotifications.remove(notificationId);
        }
        if (playingNotifications.isEmpty()) {
            PlaybackService.stop();
            return;
        }
        int id = playingNotifications.containsKey(notificationId) ? notificationId
            : playingNotifications.keySet().iterator().next();
        PlaybackService.startOrUpdate(reactContext, id, playingNotifications.get(id));
    }

    private MediaSessionCompat getOrCreateSession(int notificationId) {
        MediaSessionCompat session = sessions.get(notificationId);
        if (session != null) return session;

        session = new MediaSessionCompat(reactContext,
            "MLAPQueue_" + notificationId);
        final int capturedId = notificationId;
        final MediaSessionCompat capturedSession = session;

        session.setCallback(new MediaSessionCompat.Callback() {
            @Override public void onPlay()           { Log.d(TAG, "session onPlay id=" + capturedId);      emitAction("playpause", capturedId); }
            @Override public void onPause()          { Log.d(TAG, "session onPause id=" + capturedId);     emitAction("playpause", capturedId); }
            @Override public void onSkipToNext()     { Log.d(TAG, "session onNext id=" + capturedId);      emitAction("next",      capturedId); }
            @Override public void onSkipToPrevious() { Log.d(TAG, "session onPrev id=" + capturedId);      emitAction("previous",  capturedId); }
            @Override public void onSeekTo(long posMs) { Log.d(TAG, "session onSeekTo id=" + capturedId + " pos=" + posMs); emitSeek(posMs, capturedId); }
            // Headset / Bluetooth keys control all queues (MediaButtonModule), not just
            // whichever queue's session Android happens to route them to.
            @Override public boolean onMediaButtonEvent(Intent mediaButtonIntent) {
                android.view.KeyEvent event = mediaButtonIntent.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
                if (MediaButtonModule.dispatchKey(event)) return true;
                return super.onMediaButtonEvent(mediaButtonIntent);
            }
        });
        session.setActive(true);
        sessions.put(notificationId, session);
        return session;
    }

    /** PendingIntent.getActivity() so the system (not our process) launches MainActivity on tap. */
    private PendingIntent buildOpenActivityIntent(int notificationId) {
        Intent intent = new Intent(reactContext, MainActivity.class)
            .setAction(ACTION_OPEN_QUEUE)
            .putExtra(EXTRA_NOTIF_ID, notificationId)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(reactContext, notificationId, intent, flags);
    }

    /** Builds a PendingIntent that fires a broadcast to our own process. */
    private PendingIntent buildActionIntent(int notificationId, String action, int slot) {
        Intent intent = new Intent("com.mlap.NP_ACTION_" + action.toUpperCase())
            .putExtra("notificationId", notificationId)
            .putExtra("action", action)
            .setPackage(reactContext.getPackageName());
        // Use FLAG_MUTABLE so extras can be updated; restrict to our package via setPackage
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S) {
            flags |= PendingIntent.FLAG_MUTABLE;
        }
        return PendingIntent.getBroadcast(
            reactContext, notificationId * 10 + slot, intent, flags);
    }

    private void emitAction(String action, int notificationId) {
        com.facebook.react.bridge.WritableMap map =
            new com.facebook.react.bridge.WritableNativeMap();
        map.putString("action", action);
        map.putInt("notificationId", notificationId);
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
            .emit("NowPlayingNotification", map);
    }

    private void emitSeek(long posMs, int notificationId) {
        com.facebook.react.bridge.WritableMap map =
            new com.facebook.react.bridge.WritableNativeMap();
        map.putString("action", "seek");
        map.putInt("notificationId", notificationId);
        map.putDouble("positionMs", (double) posMs);
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
            .emit("NowPlayingNotification", map);
    }

    private Bitmap loadArtwork(String artworkPath) {
        if (artworkPath != null && !artworkPath.isEmpty()) {
            Bitmap bmp = BitmapFactory.decodeFile(artworkPath);
            if (bmp != null) return bmp;
        }
        return null;
    }

    private void createNotificationChannel() {
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
            android.app.NotificationChannel channel = new android.app.NotificationChannel(
                CHANNEL_ID, "Now Playing",
                NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Now playing music controls");
            channel.setShowBadge(false);
            notificationManager.createNotificationChannel(channel);
        }
    }

    @Override
    public void onCatalystInstanceDestroy() {
        super.onCatalystInstanceDestroy();
        if (actionReceiver != null) {
            try { reactContext.unregisterReceiver(actionReceiver); } catch (Exception ignored) {}
            actionReceiver = null;
        }
        for (MediaSessionCompat session : sessions.values()) {
            try { session.release(); } catch (Exception ignored) {}
        }
        sessions.clear();
        snapshots.clear();
    }
}
