import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { Platform, NativeModules, NativeEventEmitter } from 'react-native';
import { QueueId, usePerQueuePlayer } from './PerQueuePlayerContext';
import { navigationRef } from '../navigation/AppNavigator';

export type { QueueId };

interface MultiQueueContextProps {
  selectedQueue: QueueId;
  setSelectedQueue: (id: QueueId) => void;
}

const MultiQueueContext = createContext<MultiQueueContextProps | undefined>(undefined);

const QUEUE_FOR_NOTIFICATION: Record<number, QueueId> = { 1001: 'queue1', 1002: 'queue2', 1003: 'queue3' };

export const MultiQueueProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [selectedQueue, setSelectedQueue] = useState<QueueId>('queue1');
  const player = usePerQueuePlayer();
  // Latest actions without re-subscribing the native listener on every render.
  const playerRef = useRef(player);
  playerRef.current = player;

  // Buttons on each queue's now-playing notification / media session.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const NPNotification = NativeModules.NowPlayingNotification;
    if (!NPNotification) return;
    const emitter = new NativeEventEmitter(NPNotification);
    const sub = emitter.addListener('NowPlayingNotification', (event: any) => {
      if (typeof event !== 'object' || event === null) return;
      const queueId = QUEUE_FOR_NOTIFICATION[event.notificationId];
      if (!queueId) return;
      const p = playerRef.current;
      switch (event.action) {
        case 'playpause':
          p.togglePlay(queueId);
          break;
        case 'next':
          p.playNext(queueId);
          break;
        case 'previous':
          p.playPrevious(queueId);
          break;
        case 'seek':
          if (typeof event.positionMs === 'number') p.seekTo(queueId, event.positionMs);
          break;
        case 'open':
          // Notification body tapped: show that queue's Now Playing screen.
          setSelectedQueue(queueId);
          navigationRef.current?.navigate('NowPlaying' as never);
          break;
      }
    });
    return () => sub.remove();
  }, []);

  return (
    <MultiQueueContext.Provider value={{ selectedQueue, setSelectedQueue }}>
      {children}
    </MultiQueueContext.Provider>
  );
};

export const useMultiQueue = () => {
  const ctx = useContext(MultiQueueContext);
  if (!ctx) throw new Error('useMultiQueue must be used within MultiQueueProvider');
  return ctx;
};
