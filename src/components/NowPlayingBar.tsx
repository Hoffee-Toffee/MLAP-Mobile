import React from 'react';
import { TouchableOpacity, View, Text, StyleSheet } from 'react-native';
import { List, Avatar, useTheme } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMultiQueue } from '../context/MultiQueueContext';
import { usePerQueuePlayer, usePlaybackPosition } from '../context/PerQueuePlayerContext';
import { formatDuration } from '../utils/formatDuration';
import { useArtwork } from '../utils/artwork';

interface NowPlayingBarProps {
  onPress?: () => void;
}

const NowPlayingBar: React.FC<NowPlayingBarProps> = ({ onPress }) => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { selectedQueue } = useMultiQueue();
  const { players, togglePlay } = usePerQueuePlayer();
  const { currentTrack, isPlaying, duration } = players[selectedQueue];
  const position = usePlaybackPosition(selectedQueue);
  const artwork = useArtwork(currentTrack);

  if (!currentTrack) {
    // Still keep content clear of the navigation bar.
    return <View style={{ height: insets.bottom }} />;
  }
  const progress = duration ? Math.max(0, Math.min(1, position / duration)) : 0;
  const onColor = theme.colors.onPrimary;

  return (
    // Padded by the bottom inset so it sits above Android's navigation buttons.
    <View style={[styles.bar, { backgroundColor: theme.colors.primary, paddingBottom: insets.bottom }]}>
      <View style={[styles.progressBarBg, { backgroundColor: onColor + '33' }]}>
        <View style={[styles.progressBar, { width: `${progress * 100}%`, backgroundColor: onColor }]} />
      </View>
      <View style={styles.row}>
        <TouchableOpacity style={styles.info} activeOpacity={0.8} onPress={onPress} accessibilityLabel="Open Now Playing">
          {artwork ? (
            <Avatar.Image size={44} source={{ uri: artwork }} />
          ) : (
            <List.Icon icon="music" color={onColor} />
          )}
          <View style={styles.text}>
            <Text numberOfLines={1} style={[styles.title, { color: onColor }]}>
              {currentTrack.title ?? 'Unknown'}
            </Text>
            <Text numberOfLines={1} style={{ color: onColor, opacity: 0.8 }}>
              {formatDuration(position)} / {formatDuration(duration)} · {currentTrack.artist ?? 'Unknown artist'}
            </Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => navigation.navigate('Queue' as never)}
          style={styles.button}
          accessibilityLabel="View queue"
        >
          <List.Icon icon="playlist-music" color={onColor} />
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => togglePlay(selectedQueue)}
          style={styles.button}
          accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
        >
          <List.Icon icon={isPlaying ? 'pause' : 'play'} color={onColor} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#0003' },
  progressBarBg: { height: 3, width: '100%' },
  progressBar: { height: 3 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, minHeight: 64 },
  info: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  text: { marginLeft: 10, flex: 1 },
  title: { fontWeight: '600', fontSize: 16 },
  button: { padding: 6 },
});

export default NowPlayingBar;
