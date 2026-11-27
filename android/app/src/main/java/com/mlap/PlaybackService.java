package com.mlap;

import android.app.Notification;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;
import androidx.core.content.ContextCompat;

/**
 * Foreground service that keeps the process alive while any queue is playing,
 * so Android doesn't stop playback when the screen is off. It shows one of the
 * queues' existing now-playing notifications as its foreground notification.
 */
public class PlaybackService extends Service {
    private static final String TAG = "PlaybackService";
    private static PlaybackService instance;
    private static Notification pendingNotification;
    private static int pendingId;

    /** Start (or update) the foreground service with a playing queue's notification. */
    static synchronized void startOrUpdate(Context context, int notificationId, Notification notification) {
        pendingId = notificationId;
        pendingNotification = notification;
        if (instance != null) {
            instance.goForeground();
            return;
        }
        try {
            ContextCompat.startForegroundService(context, new Intent(context, PlaybackService.class));
        } catch (Exception e) {
            // e.g. ForegroundServiceStartNotAllowedException when started from the background.
            Log.w(TAG, "Could not start foreground service", e);
        }
    }

    /** Nothing is playing: leave the notifications but let the process be stopped again. */
    static synchronized void stop() {
        pendingNotification = null;
        if (instance != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                instance.stopForeground(STOP_FOREGROUND_DETACH);
            } else {
                instance.stopForeground(false);
            }
            instance.stopSelf();
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        synchronized (PlaybackService.class) {
            instance = this;
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (!goForeground()) {
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    private boolean goForeground() {
        Notification notification = pendingNotification;
        if (notification == null) return false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(pendingId, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(pendingId, notification);
            }
            return true;
        } catch (Exception e) {
            Log.w(TAG, "startForeground failed", e);
            return false;
        }
    }

    @Override
    public void onDestroy() {
        synchronized (PlaybackService.class) {
            if (instance == this) instance = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
