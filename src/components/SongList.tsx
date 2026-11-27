import React from 'react';
import { FlatList } from 'react-native';
import { useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ListItem from './ListItem';
import { usePerQueuePlayer } from '../context/PerQueuePlayerContext';
import { useMultiQueue } from '../context/MultiQueueContext';
import { useTrackActions } from '../context/TrackActionsContext';

/**
 * The selected queue's entries. Tapping one plays it *within* the queue (the old
 * version replaced the queue with the tapped song and the next four).
 */
const QueueList: React.FC = () => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { selectedQueue } = useMultiQueue();
  const player = usePerQueuePlayer();
  const actions = useTrackActions();
  const { queue, currentIndex } = player.players[selectedQueue];

  return (
    <FlatList
      data={queue}
      keyExtractor={(item, index) => `${index}:${item.id}`}
      contentContainerStyle={{ paddingBottom: insets.bottom }}
      renderItem={({ item, index }) => (
        <ListItem
          item={{ type: 'song', track: item, onPress: () => player.playAt(selectedQueue, index) }}
          isCurrent={index === currentIndex}
          textColor={theme.colors.onBackground}
          backgroundColor={theme.colors.background}
          style={currentIndex >= 0 && index < currentIndex ? { opacity: 0.55 } : undefined}
          onAddToPlaylist={() => actions.addToPlaylist([item])}
          extraOptions={[
            ...(index !== currentIndex ? [{ title: 'Play Next', onPress: () => {
              player.removeAt(selectedQueue, index);
              actions.playNext([item]);
            } }] : []),
            ...(index > 0 ? [{ title: 'Move Up', onPress: () => player.move(selectedQueue, index, index - 1) }] : []),
            ...(index < queue.length - 1
              ? [{ title: 'Move Down', onPress: () => player.move(selectedQueue, index, index + 1) }]
              : []),
            { title: 'Remove from Queue', destructive: true, onPress: () => player.removeAt(selectedQueue, index) },
          ]}
        />
      )}
      style={{ backgroundColor: theme.colors.background }}
    />
  );
};

export default QueueList;
