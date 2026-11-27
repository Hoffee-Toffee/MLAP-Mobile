import React, { useEffect } from 'react';
import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider as PaperProvider } from 'react-native-paper';
import AppNavigator from './src/navigation/AppNavigator';
import { MultiQueueProvider } from './src/context/MultiQueueContext';
import { PerQueuePlayerProvider, usePerQueuePlayer } from './src/context/PerQueuePlayerContext';
import { AllTracksProvider } from './src/context/AllTracksContext';
import { SettingsProvider } from './src/context/SettingsContext';
import { PlaylistProvider } from './src/context/PlaylistContext';
import { TrackActionsProvider } from './src/context/TrackActionsContext';
import { LibraryNavProvider } from './src/context/LibraryNavContext';

/**
 * Routes app-wide playback events (headset buttons, headphones unplugged,
 * audio focus from calls/other apps) to the player. See MediaButtonModule.java.
 */
function MediaButtonHandler() {
  const { handleGlobalAction } = usePerQueuePlayer();
  useEffect(() => {
    if (Platform.OS !== 'android' || !NativeModules.MediaButton) return;
    const emitter = new NativeEventEmitter(NativeModules.MediaButton);
    const sub = emitter.addListener('MediaButton', (action: string) => handleGlobalAction(action));
    return () => sub.remove();
  }, [handleGlobalAction]);
  return null;
}

function App() {
  return (
    <SettingsProvider>
      <PlaylistProvider>
        <PerQueuePlayerProvider>
          <MultiQueueProvider>
            <AllTracksProvider>
              <SafeAreaProvider>
                <PaperProvider>
                  <MediaButtonHandler />
                  <TrackActionsProvider>
                    <LibraryNavProvider>
                      <AppNavigator />
                    </LibraryNavProvider>
                  </TrackActionsProvider>
                </PaperProvider>
              </SafeAreaProvider>
            </AllTracksProvider>
          </MultiQueueProvider>
        </PerQueuePlayerProvider>
      </PlaylistProvider>
    </SettingsProvider>
  );
}

export default App;
