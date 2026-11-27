import React from 'react';
import { FlatList } from 'react-native';
import { useTheme } from 'react-native-paper';
import ListItem from '../components/ListItem';
import { usePerQueuePlayer } from '../context/PerQueuePlayerContext';
import { useMultiQueue } from '../context/MultiQueueContext';
import { useTrackActions } from '../context/TrackActionsContext';
import { useLibraryNav } from '../context/LibraryNavContext';
import { ScannedTrack } from '../utils/musicScanner';

type SongsTabProps = {
  tracks: ScannedTrack[];
  onSongPlay?: () => void;
};

const SongsTab: React.FC<SongsTabProps> = ({ tracks, onSongPlay }) => {
  const theme = useTheme();
  const actions = useTrackActions();
  const nav = useLibraryNav();
  const { selectedQueue } = useMultiQueue();
  const currentId = usePerQueuePlayer().players[selectedQueue].currentTrack?.id;

  return (
    <FlatList
      data={tracks}
      keyExtractor={item => item.id}
      renderItem={({ item, index }) => (
        <ListItem
          item={{
            type: 'song',
            track: item,
            onPress: () => {
              // The whole list becomes the queue, starting from the tapped song.
              actions.playTracks(tracks, index);
              onSongPlay?.();
            },
          }}
          isCurrent={item.id === currentId}
          textColor={theme.colors.onBackground}
          backgroundColor={theme.colors.background}
          onPlayNext={() => actions.playNext([item])}
          onAddToQueue={() => actions.addToQueue([item])}
          onAddToPlaylist={() => actions.addToPlaylist([item])}
          onGoToAlbum={() => nav.goToAlbum(item)}
          onGoToArtist={() => nav.goToArtist(item)}
        />
      )}
      style={{ backgroundColor: theme.colors.background }}
    />
  );
};

export default SongsTab;
