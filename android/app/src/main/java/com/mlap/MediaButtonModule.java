package com.mlap;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.util.Log;
import android.view.KeyEvent;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.modules.core.DeviceEventManagerModule;
import java.lang.ref.WeakReference;

/**
 * App-wide playback signals, emitted to JS as "MediaButton" events:
 *  - headset / Bluetooth keys: "playpause", "play", "pause", "next", "previous"
 *    (keys arrive through the per-queue MediaSessions, see dispatchKey)
 *  - "pause" when audio becomes noisy (headphones unplugged / BT disconnected)
 *  - audio focus changes: "focus_loss", "focus_loss_transient", "focus_duck", "focus_gain"
 *
 * Audio focus is requested by JS when playback starts (requestAudioFocus) rather
 * than when the app launches, so opening MLAP no longer stops other apps' audio.
 */
public class MediaButtonModule extends ReactContextBaseJavaModule {
    private static final String TAG = "MediaButtonModule";
    private static WeakReference<MediaButtonModule> instanceRef = new WeakReference<>(null);

    private final ReactApplicationContext reactContext;
    private final AudioManager audioManager;
    private BroadcastReceiver noisyReceiver;
    private AudioFocusRequest focusRequest;
    private boolean hasFocus = false;

    private final AudioManager.OnAudioFocusChangeListener focusListener = focusChange -> {
        Log.d(TAG, "Audio focus changed: " + focusChange);
        switch (focusChange) {
            case AudioManager.AUDIOFOCUS_GAIN:
                hasFocus = true;
                sendEvent("focus_gain");
                break;
            case AudioManager.AUDIOFOCUS_LOSS:
                hasFocus = false;
                sendEvent("focus_loss");
                break;
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT:
                sendEvent("focus_loss_transient");
                break;
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK:
                sendEvent("focus_duck");
                break;
        }
    };

    public MediaButtonModule(ReactApplicationContext reactContext) {
        super(reactContext);
        this.reactContext = reactContext;
        this.audioManager = (AudioManager) reactContext.getSystemService(Context.AUDIO_SERVICE);
        instanceRef = new WeakReference<>(this);
        registerNoisyReceiver();
    }

    @NonNull
    @Override
    public String getName() {
        return "MediaButton";
    }

    /** Called by the per-queue MediaSessions for hardware media keys. Returns true if handled. */
    static boolean dispatchKey(KeyEvent event) {
        MediaButtonModule module = instanceRef.get();
        if (module == null || event == null || event.getAction() != KeyEvent.ACTION_DOWN) return false;
        String action = null;
        switch (event.getKeyCode()) {
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
            case KeyEvent.KEYCODE_HEADSETHOOK:
                action = "playpause";
                break;
            case KeyEvent.KEYCODE_MEDIA_PLAY:
                action = "play";
                break;
            case KeyEvent.KEYCODE_MEDIA_PAUSE:
                action = "pause";
                break;
            case KeyEvent.KEYCODE_MEDIA_NEXT:
                action = "next";
                break;
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS:
                action = "previous";
                break;
        }
        if (action == null) return false;
        module.sendEvent(action);
        return true;
    }

    private void registerNoisyReceiver() {
        noisyReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) {
                    Log.d(TAG, "Audio becoming noisy: pausing");
                    sendEvent("pause");
                }
            }
        };
        IntentFilter filter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        // System broadcast, so it must be exported to be received.
        ContextCompat.registerReceiver(reactContext, noisyReceiver, filter, ContextCompat.RECEIVER_EXPORTED);
    }

    @ReactMethod
    public void requestAudioFocus() {
        if (audioManager == null || hasFocus) return;
        int result;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (focusRequest == null) {
                focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build())
                    .setWillPauseWhenDucked(false)
                    .setOnAudioFocusChangeListener(focusListener)
                    .build();
            }
            result = audioManager.requestAudioFocus(focusRequest);
        } else {
            result = audioManager.requestAudioFocus(focusListener, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
        }
        hasFocus = result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        Log.d(TAG, "requestAudioFocus granted=" + hasFocus);
    }

    @ReactMethod
    public void abandonAudioFocus() {
        if (audioManager == null || !hasFocus) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusRequest != null) {
            audioManager.abandonAudioFocusRequest(focusRequest);
        } else {
            audioManager.abandonAudioFocus(focusListener);
        }
        hasFocus = false;
    }

    private void sendEvent(String action) {
        if (!reactContext.hasActiveReactInstance()) return;
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
            .emit("MediaButton", action);
    }

    @Override
    public void invalidate() {
        super.invalidate();
        if (noisyReceiver != null) {
            try { reactContext.unregisterReceiver(noisyReceiver); } catch (Exception ignored) {}
            noisyReceiver = null;
        }
        abandonAudioFocus();
    }

    @ReactMethod
    public void addListener(String eventName) {
        // Required for RN built-in Event Emitter
    }

    @ReactMethod
    public void removeListeners(double count) {
        // Required for RN built-in Event Emitter
    }
}
