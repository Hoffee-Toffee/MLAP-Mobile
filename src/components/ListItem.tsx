import React, { useRef, useState } from 'react';
import { List, Avatar, IconButton, useTheme } from 'react-native-paper';
import { StyleSheet, View, Modal, TouchableWithoutFeedback, TouchableOpacity, Dimensions, Text } from 'react-native';
import { ScannedTrack } from '../utils/musicScanner';
import { formatDuration } from '../utils/formatDuration';
import { useArtwork } from '../utils/artwork';

export type ListItemType =
  | { type: 'folder'; name: string; count: number; onPress: () => void }
  | { type: 'album'; name: string; artist?: string; count: number; onPress: () => void }
  | { type: 'artist'; name: string; albums: number; count: number; onPress: () => void }
  | { type: 'song'; track: ScannedTrack; onPress: () => void };

export type MenuOption = { title: string; onPress: () => void; destructive?: boolean };

type Props = {
  item: ListItemType;
  textColor?: string;
  backgroundColor?: string;
  /** Highlight as the playing entry. */
  isCurrent?: boolean;
  style?: any;
  // Menu actions — only the ones provided are shown.
  onPlay?: () => void;
  onPlayNext?: () => void;
  onAddToQueue?: () => void;
  onAddToPlaylist?: () => void;
  onGoToAlbum?: () => void;
  onGoToArtist?: () => void;
  extraOptions?: MenuOption[];
};

const SongArtwork = React.memo(({ track, color }: { track: ScannedTrack; color: string }) => {
  const uri = useArtwork(track);
  return uri ? <Avatar.Image size={40} source={{ uri }} style={styles.art} /> : <List.Icon icon="music" color={color} />;
});

const ListItem: React.FC<Props> = ({
  item,
  textColor,
  backgroundColor,
  isCurrent,
  style,
  onPlay,
  onPlayNext,
  onAddToQueue,
  onAddToPlaylist,
  onGoToAlbum,
  onGoToArtist,
  extraOptions = [],
}) => {
  const theme = useTheme();
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);
  const iconRef = useRef<View>(null);

  const options: MenuOption[] = [
    onPlay && { title: 'Play', onPress: onPlay },
    onPlayNext && { title: 'Play Next', onPress: onPlayNext },
    onAddToQueue && { title: 'Add to Queue', onPress: onAddToQueue },
    onAddToPlaylist && { title: 'Add to Playlist', onPress: onAddToPlaylist },
    onGoToAlbum && { title: 'Go to Album', onPress: onGoToAlbum },
    onGoToArtist && { title: 'Go to Artist', onPress: onGoToArtist },
    ...extraOptions,
  ].filter(Boolean) as MenuOption[];

  const openMenu = () => {
    iconRef.current?.measureInWindow((x, y, _w, h) => setMenuPos({ x, y: y + h }));
  };
  const closeMenu = () => setMenuPos(null);

  const renderMenu = () => {
    if (!menuPos) return null;
    const menuWidth = 210;
    const itemHeight = 48;
    const { width: screenW, height: screenH } = Dimensions.get('window');
    const left = Math.max(8, Math.min(menuPos.x - menuWidth + 48, screenW - menuWidth - 8));
    const top = Math.max(8, Math.min(menuPos.y, screenH - options.length * itemHeight - 96)); // clear of the nav bar
    return (
      <Modal visible transparent animationType="fade" onRequestClose={closeMenu} statusBarTranslucent>
        <TouchableWithoutFeedback onPress={closeMenu}>
          <View style={styles.menuOverlay} />
        </TouchableWithoutFeedback>
        <View style={[styles.menu, { left, top, width: menuWidth, backgroundColor: theme.colors.elevation.level3 }]}>
          {options.map(opt => (
            <TouchableOpacity
              key={opt.title}
              style={styles.menuItem}
              onPress={() => {
                closeMenu();
                opt.onPress();
              }}
              activeOpacity={0.7}
            >
              <Text style={[styles.menuItemText, { color: opt.destructive ? theme.colors.error : theme.colors.onSurface }]}>
                {opt.title}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </Modal>
    );
  };

  const right = options.length
    ? () => (
        <View ref={iconRef} collapsable={false} style={styles.menuRightArea}>
          <IconButton icon="dots-vertical" onPress={openMenu} accessibilityLabel="More options" iconColor={textColor} />
          {renderMenu()}
        </View>
      )
    : undefined;

  const titleStyle = [styles.title, { color: isCurrent ? theme.colors.primary : textColor }];
  const descriptionStyle = [styles.description, textColor ? { color: textColor } : null];
  const common = { right, style: [backgroundColor ? { backgroundColor } : null, style], titleStyle, descriptionStyle };
  const plural = (n: number, word: string) => `${n} ${word}${n !== 1 ? 's' : ''}`;

  switch (item.type) {
    case 'folder':
      return (
        <List.Item
          {...common}
          title={item.name}
          description={plural(item.count, 'song')}
          left={p => <List.Icon {...p} icon="folder-music" />}
          onPress={item.onPress}
        />
      );
    case 'album':
      return (
        <List.Item
          {...common}
          title={item.name}
          description={`${item.artist || 'Unknown artist'} · ${plural(item.count, 'song')}`}
          left={p => <List.Icon {...p} icon="album" />}
          onPress={item.onPress}
        />
      );
    case 'artist':
      return (
        <List.Item
          {...common}
          title={item.name}
          description={`${plural(item.albums, 'album')} · ${plural(item.count, 'song')}`}
          left={p => <List.Icon {...p} icon="account-music" />}
          onPress={item.onPress}
        />
      );
    case 'song': {
      const durationStr = item.track.duration ? formatDuration(item.track.duration) : '';
      const artist = item.track.artist ?? 'Unknown artist';
      return (
        <List.Item
          {...common}
          title={item.track.title ?? 'Unknown'}
          description={durationStr ? `${durationStr} · ${artist}` : artist}
          left={() => (
            <View style={styles.leftArea}>
              {isCurrent ? (
                <List.Icon icon="volume-high" color={theme.colors.primary} />
              ) : (
                <SongArtwork track={item.track} color={textColor ?? theme.colors.onSurface} />
              )}
            </View>
          )}
          onPress={item.onPress}
          style={[styles.songItem, common.style]}
        />
      );
    }
  }
};

const styles = StyleSheet.create({
  menuRightArea: { justifyContent: 'center', alignItems: 'center', marginRight: -16 },
  menuOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.15)' },
  menu: {
    position: 'absolute',
    borderRadius: 8,
    elevation: 8,
    paddingVertical: 4,
  },
  menuItem: { paddingHorizontal: 20, height: 48, justifyContent: 'center' },
  menuItemText: { fontSize: 16 },
  songItem: { paddingLeft: 16 },
  leftArea: { width: 40, alignItems: 'center', justifyContent: 'center' },
  art: { backgroundColor: 'transparent' },
  title: { fontWeight: 'bold', fontSize: 16 },
  description: { opacity: 0.7, fontSize: 14 },
});

export default ListItem;
