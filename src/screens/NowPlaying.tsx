import React, { useRef, useState } from 'react';
import { PanResponder, View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { Appbar, Avatar, IconButton, useTheme } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import TopBar from '../components/TopBar';
import { useMultiQueue } from '../context/MultiQueueContext';
import { usePerQueuePlayer, usePlaybackPosition } from '../context/PerQueuePlayerContext';
import { formatDuration } from '../utils/formatDuration';
import { useArtwork } from '../utils/artwork';

/**
 * A horizontal slider driven by the finger's absolute position (gestureState),
 * so dragging past either end or off the bar doesn't make it jump.
 * Calls onChange while dragging when `live`, otherwise only on release.
 */
const Slider: React.FC<{
  value: number; // 0..1
  onChange: (v: number) => void;
  onPreview?: (v: number | null) => void;
  live?: boolean;
  trackColor: string;
  fillColor: string;
  accessibilityLabel: string;
}> = ({ value, onChange, onPreview, live, trackColor, fillColor, accessibilityLabel }) => {
  const viewRef = useRef<View>(null);
  const frame = useRef({ x: 0, width: 1 });
  const [dragValue, setDragValue] = useState<number | null>(null);
  const latest = useRef({ onChange, onPreview, live });
  latest.current = { onChange, onPreview, live };

  const at = (pageX: number) => Math.max(0, Math.min(1, (pageX - frame.current.x) / frame.current.width));
  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: e => {
        viewRef.current?.measureInWindow((x, _y, width) => (frame.current = { x, width: width || 1 }));
        const v = at(e.nativeEvent.pageX);
        setDragValue(v);
        latest.current.onPreview?.(v);
        if (latest.current.live) latest.current.onChange(v);
      },
      onPanResponderMove: (_e, g) => {
        const v = at(g.moveX);
        setDragValue(v);
        latest.current.onPreview?.(v);
        if (latest.current.live) latest.current.onChange(v);
      },
      onPanResponderRelease: (_e, g) => {
        const v = at(g.moveX || g.x0);
        latest.current.onChange(v);
        latest.current.onPreview?.(null);
        setDragValue(null);
      },
      onPanResponderTerminate: () => {
        latest.current.onPreview?.(null);
        setDragValue(null);
      },
    }),
  ).current;

  const shown = dragValue ?? value;
  return (
    <View
      ref={viewRef}
      style={styles.sliderTouch}
      onLayout={() => viewRef.current?.measureInWindow((x, _y, width) => (frame.current = { x, width: width || 1 }))}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(shown * 100) }}
      {...responder.panHandlers}
    >
      <View style={[styles.sliderTrack, { backgroundColor: trackColor }]}>
        <View style={[styles.sliderFill, { width: `${shown * 100}%`, backgroundColor: fillColor }]} />
      </View>
    </View>
  );
};

const NowPlaying: React.FC = () => {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { selectedQueue } = useMultiQueue();
  const player = usePerQueuePlayer();
  const { currentTrack, duration, isPlaying, shuffle, loopMode, volume, queue, currentIndex } = player.players[selectedQueue];
  const position = usePlaybackPosition(selectedQueue);
  const artwork = useArtwork(currentTrack);
  const [seekPreview, setSeekPreview] = useState<number | null>(null);

  const shownPosition = seekPreview !== null ? seekPreview * duration : position;
  const fill = theme.colors.primary;
  const track = theme.colors.onBackground + '33';

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Appbar.Header style={{ backgroundColor: theme.colors.primary }}>
        <Appbar.BackAction color={theme.colors.onPrimary} onPress={() => navigation.goBack()} />
        <View style={styles.flex1}>
          <TopBar embedded iconColor={theme.colors.onPrimary} />
        </View>
        <Appbar.Action
          icon="playlist-music"
          color={theme.colors.onPrimary}
          onPress={() => navigation.navigate('Queue' as never)}
          accessibilityLabel="View queue"
        />
      </Appbar.Header>

      {currentTrack ? (
        <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.artworkContainer}>
            {artwork ? (
              <Avatar.Image size={240} source={{ uri: artwork }} style={styles.artwork} />
            ) : (
              <Avatar.Icon size={240} icon="music" />
            )}
          </View>
          <Text style={[styles.titleText, { color: theme.colors.onBackground }]} numberOfLines={2}>
            {currentTrack.title ?? 'Unknown'}
          </Text>
          <Text style={[styles.artistText, { color: theme.colors.onBackground }]} numberOfLines={1}>
            {currentTrack.artist ?? 'Unknown artist'}
            {currentTrack.album ? ` · ${currentTrack.album}` : ''}
          </Text>
          <Text style={[styles.queuePos, { color: theme.colors.onBackground }]}>
            {currentIndex + 1} of {queue.length}
          </Text>

          <Slider
            value={duration ? Math.min(1, position / duration) : 0}
            onChange={v => player.seekTo(selectedQueue, Math.round(v * duration))}
            onPreview={setSeekPreview}
            trackColor={track}
            fillColor={fill}
            accessibilityLabel="Seek"
          />
          <View style={styles.timeRow}>
            <Text style={{ color: theme.colors.onBackground }}>{formatDuration(shownPosition)}</Text>
            <Text style={{ color: theme.colors.onBackground }}>{formatDuration(duration)}</Text>
          </View>

          <View style={styles.controlsRow}>
            <IconButton
              icon={shuffle ? 'shuffle-variant' : 'shuffle-disabled'}
              size={30}
              onPress={() => player.toggleShuffle(selectedQueue)}
              iconColor={shuffle ? theme.colors.primary : theme.colors.onBackground}
              accessibilityLabel={shuffle ? 'Shuffle on' : 'Shuffle off'}
            />
            <TouchableOpacity onPress={() => player.playPrevious(selectedQueue)} accessibilityLabel="Previous">
              <Avatar.Icon size={52} icon="skip-previous" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => player.togglePlay(selectedQueue)} accessibilityLabel={isPlaying ? 'Pause' : 'Play'}>
              <Avatar.Icon size={72} icon={isPlaying ? 'pause' : 'play'} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => player.playNext(selectedQueue)} accessibilityLabel="Next">
              <Avatar.Icon size={52} icon="skip-next" />
            </TouchableOpacity>
            <IconButton
              icon={loopMode === 'off' ? 'repeat-off' : loopMode === 'all' ? 'repeat' : 'repeat-once'}
              size={30}
              onPress={() => player.toggleLoopMode(selectedQueue)}
              iconColor={loopMode === 'off' ? theme.colors.onBackground : theme.colors.primary}
              accessibilityLabel={`Repeat ${loopMode}`}
            />
          </View>

          <View style={styles.volumeRow}>
            <IconButton icon={volume === 0 ? 'volume-off' : 'volume-medium'} size={22} iconColor={theme.colors.onBackground} />
            <View style={styles.flex1}>
              <Slider
                value={volume}
                live
                onChange={v => player.setVolume(selectedQueue, v)}
                trackColor={track}
                fillColor={fill}
                accessibilityLabel="Volume"
              />
            </View>
            <Text style={[styles.volumePercent, { color: theme.colors.onBackground }]}>{Math.round(volume * 100)}%</Text>
          </View>
        </ScrollView>
      ) : (
        <View style={styles.empty}>
          <Avatar.Icon size={120} icon="music-off" style={styles.emptyIcon} />
          <Text style={[styles.emptyTitle, { color: theme.colors.onBackground }]}>No track playing</Text>
          <Text style={{ color: theme.colors.onBackground + '99' }}>Add songs to the queue to start playback.</Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex1: { flex: 1 },
  content: { paddingHorizontal: 20 },
  artworkContainer: { alignItems: 'center', marginTop: 24, marginBottom: 16 },
  artwork: { backgroundColor: 'transparent' },
  titleText: { fontSize: 22, fontWeight: '700', textAlign: 'center' },
  artistText: { marginTop: 4, textAlign: 'center', opacity: 0.8, fontSize: 16 },
  queuePos: { marginTop: 4, textAlign: 'center', opacity: 0.6 },
  sliderTouch: { height: 36, justifyContent: 'center', marginTop: 16 },
  sliderTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  sliderFill: { height: 6 },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  controlsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 20 },
  volumeRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  volumePercent: { width: 48, textAlign: 'right' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyIcon: { marginBottom: 24 },
  emptyTitle: { fontSize: 20, marginBottom: 8 },
});

export default NowPlaying;
