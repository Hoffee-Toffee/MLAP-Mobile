import React, { useMemo } from 'react';
import { FlatList, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from 'react-native-paper';
import ListItem, { ListItemType } from '../components/ListItem';
import { usePerQueuePlayer } from '../context/PerQueuePlayerContext';
import { useMultiQueue } from '../context/MultiQueueContext';
import { useTrackActions } from '../context/TrackActionsContext';
import { useLibraryNav } from '../context/LibraryNavContext';
import { ScannedTrack } from '../utils/musicScanner';
import { groupAlbums, groupArtists } from '../utils/library';

type Group = { key: string; name: string; tracks: ScannedTrack[]; item: (onPress: () => void) => ListItemType };

/** Albums or Artists: a list of groups, and a group's songs when one is open. */
const GroupedTab: React.FC<{ tracks: ScannedTrack[]; kind: 'album' | 'artist' }> = ({ tracks, kind }) => {
  const theme = useTheme();
  const actions = useTrackActions();
  const nav = useLibraryNav();
  const { selectedQueue } = useMultiQueue();
  const currentId = usePerQueuePlayer().players[selectedQueue].currentTrack?.id;
  const selected = kind === 'album' ? nav.album : nav.artist;
  const setSelected = kind === 'album' ? nav.setAlbum : nav.setArtist;

  const groups: Group[] = useMemo(
    () =>
      kind === 'album'
        ? groupAlbums(tracks).map(g => ({
            ...g,
            item: onPress => ({ type: 'album', name: g.name, artist: g.artist, count: g.tracks.length, onPress }),
          }))
        : groupArtists(tracks).map(g => ({
            ...g,
            item: onPress => ({ type: 'artist', name: g.name, albums: g.albums, count: g.tracks.length, onPress }),
          })),
    [tracks, kind],
  );

  const colors = { textColor: theme.colors.onBackground, backgroundColor: theme.colors.background };
  const open = selected !== null ? groups.find(g => g.key === selected) : undefined;

  if (open) {
    return (
      <View style={[styles.flex1, { backgroundColor: theme.colors.background }]}>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => setSelected(null)} accessibilityRole="button">
            <Text style={[styles.backText, { color: theme.colors.primary }]}>← Back</Text>
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: theme.colors.onBackground }]} numberOfLines={1}>
            {open.name}
          </Text>
        </View>
        <FlatList
          data={open.tracks}
          keyExtractor={item => item.id}
          renderItem={({ item, index }) => (
            <ListItem
              item={{ type: 'song', track: item, onPress: () => actions.playTracks(open.tracks, index) }}
              isCurrent={item.id === currentId}
              {...colors}
              onPlayNext={() => actions.playNext([item])}
              onAddToQueue={() => actions.addToQueue([item])}
              onAddToPlaylist={() => actions.addToPlaylist([item])}
              onGoToAlbum={kind === 'artist' ? () => nav.goToAlbum(item) : undefined}
              onGoToArtist={kind === 'album' ? () => nav.goToArtist(item) : undefined}
            />
          )}
          style={{ backgroundColor: theme.colors.background }}
        />
      </View>
    );
  }

  return (
    <FlatList
      data={groups}
      keyExtractor={g => g.key || '(unknown)'}
      renderItem={({ item: g }) => (
        <ListItem
          item={g.item(() => setSelected(g.key))}
          {...colors}
          onPlay={() => actions.playTracks(g.tracks, 0)}
          onPlayNext={() => actions.playNext(g.tracks)}
          onAddToQueue={() => actions.addToQueue(g.tracks)}
          onAddToPlaylist={() => actions.addToPlaylist(g.tracks)}
        />
      )}
      style={{ backgroundColor: theme.colors.background }}
    />
  );
};

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  headerRow: { flexDirection: 'row', alignItems: 'center', padding: 8 },
  backText: { fontWeight: 'bold', marginRight: 12, fontSize: 16 },
  headerTitle: { fontWeight: 'bold', fontSize: 18, flex: 1 },
});

export default GroupedTab;
