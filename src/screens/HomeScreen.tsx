import React, { useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView, TouchableOpacity, Text, Modal, Pressable } from 'react-native';
import { useTheme, Drawer, ActivityIndicator } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import TopBar from '../components/TopBar';
import NowPlayingBar from '../components/NowPlayingBar';
import SongsTab from '../tabs/SongsTab';
import AlbumsTab from '../tabs/AlbumsTab';
import ArtistsTab from '../tabs/ArtistsTab';
import PlaylistsTab from '../tabs/PlaylistsTab';
import FoldersTab from '../tabs/FoldersTab';
import { useAllTracks } from '../context/AllTracksContext';
import { LibraryTab, useLibraryNav } from '../context/LibraryNavContext';
import { compareTitle } from '../utils/library';

const TABS: LibraryTab[] = ['Songs', 'Albums', 'Artists', 'Playlists', 'Folders'];

const TabButton: React.FC<{ label: string; active: boolean; onPress: () => void }> = ({ label, active, onPress }) => {
  const theme = useTheme();
  return (
    <TouchableOpacity onPress={onPress} style={styles.tabBtnWrap} accessibilityRole="tab" accessibilityState={{ selected: active }}>
      <Text style={[styles.tabBtnText, { color: active ? theme.colors.primary : theme.colors.onSurface }]}>{label}</Text>
      <View style={[styles.tabUnderline, { backgroundColor: active ? theme.colors.primary : 'transparent' }]} />
    </TouchableOpacity>
  );
};

const HomeScreen: React.FC = () => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const [drawerVisible, setDrawerVisible] = useState(false);
  const { tab, setTab } = useLibraryNav();
  const { tracks, loading } = useAllTracks();
  const sortedTracks = useMemo(() => [...tracks].sort(compareTitle), [tracks]);

  const go = (screen: string) => {
    setDrawerVisible(false);
    navigation.navigate(screen as never);
  };

  return (
    <View style={[styles.flex1, { backgroundColor: theme.colors.background }]}>
      <TopBar onMenuPress={() => setDrawerVisible(true)} />

      <Modal visible={drawerVisible} transparent animationType="fade" onRequestClose={() => setDrawerVisible(false)} statusBarTranslucent>
        <Pressable style={styles.backdrop} onPress={() => setDrawerVisible(false)} />
        <View style={[styles.drawer, { backgroundColor: theme.colors.surface, paddingTop: insets.top + 8 }]}>
          <Drawer.Section showDivider={false}>
            <Drawer.Item label="Settings" icon="cog" onPress={() => go('Settings')} />
          </Drawer.Section>
          <View style={[styles.divider, { backgroundColor: theme.colors.surfaceVariant }]} />
          <Drawer.Item label="Debug" icon="bug" onPress={() => go('Debug')} />
        </View>
      </Modal>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabsScroll}
        contentContainerStyle={styles.tabsRow}
      >
        {TABS.map((t, i) => (
          <React.Fragment key={t}>
            <TabButton label={t} active={tab === t} onPress={() => setTab(t)} />
            {i < TABS.length - 1 && <View style={styles.tabDivider} />}
          </React.Fragment>
        ))}
      </ScrollView>

      <View style={styles.flex1}>
        {loading ? (
          <View style={styles.centered}>
            <ActivityIndicator animating size={36} />
          </View>
        ) : tab === 'Songs' ? (
          <SongsTab tracks={sortedTracks} onSongPlay={() => navigation.navigate('NowPlaying' as never)} />
        ) : tab === 'Albums' ? (
          <AlbumsTab tracks={tracks} />
        ) : tab === 'Artists' ? (
          <ArtistsTab tracks={tracks} />
        ) : tab === 'Playlists' ? (
          <PlaylistsTab />
        ) : (
          <FoldersTab tracks={tracks} />
        )}
      </View>

      <NowPlayingBar onPress={() => navigation.navigate('NowPlaying' as never)} />
    </View>
  );
};

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  centered: { padding: 16, alignItems: 'center' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
  drawer: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 300, elevation: 16 },
  divider: { height: 1, marginVertical: 8, marginHorizontal: 16 },
  tabsScroll: { flexGrow: 0 },
  tabsRow: { flexDirection: 'row', alignItems: 'center', minWidth: '100%' },
  tabBtnWrap: { paddingHorizontal: 14, paddingTop: 10, alignItems: 'center' },
  tabBtnText: { fontSize: 18, fontWeight: '600' },
  tabUnderline: { height: 3, borderRadius: 2, alignSelf: 'stretch', marginTop: 6 },
  tabDivider: { width: 1, height: 18, backgroundColor: '#8886' },
});

export default HomeScreen;
