import React, { useState, useRef, useCallback } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  Text,
  Modal,
  TouchableWithoutFeedback,
  ActivityIndicator,
  Dimensions,
  Alert,
} from 'react-native';
import {
  useTheme,
  IconButton,
  List,
  Dialog,
  Portal,
  Button,
  TextInput,
} from 'react-native-paper';
import { usePlaylist } from '../context/PlaylistContext';
import { useAllTracks } from '../context/AllTracksContext';
import { useTrackActions } from '../context/TrackActionsContext';
import { findM3uFiles } from '../utils/m3uParser';
import type { Playlist } from '../utils/playlistStorage';

// ─── small helpers ──────────────────────────────────────────────────────────

function basename(path: string) {
  return path.replace(/\\/g, '/').split('/').pop() ?? path;
}

// ─── Import-picker modal ─────────────────────────────────────────────────────

interface ImportModalProps {
  visible: boolean;
  onDismiss: () => void;
  onSelect: (path: string) => void;
}

const ImportModal: React.FC<ImportModalProps> = ({ visible, onDismiss, onSelect }) => {
  const theme = useTheme();
  const [scanning, setScanning] = useState(false);
  const [files, setFiles] = useState<string[]>([]);
  const [scanned, setScanned] = useState(false);

  React.useEffect(() => {
    if (!visible) { setScanned(false); setFiles([]); return; }
    setScanning(true);
    setScanned(false);
    findM3uFiles()
      .then(found => { setFiles(found); setScanned(true); })
      .finally(() => setScanning(false));
  }, [visible]);

  return (
    <Portal>
      <Modal
        visible={visible}
        onRequestClose={onDismiss}
        transparent
      >
        <TouchableWithoutFeedback onPress={onDismiss}>
          <View style={StyleSheet.absoluteFill} />
        </TouchableWithoutFeedback>
        <View style={[styles.importModal, { backgroundColor: theme.colors.surface }]}>
          <Text style={[styles.importTitle, { color: theme.colors.onSurface }]}>
            Import M3U Playlist
          </Text>

          {scanning && (
            <View style={styles.centreBlock}>
              <ActivityIndicator color={theme.colors.primary} />
              <Text style={{ color: theme.colors.onSurfaceVariant, marginTop: 8 }}>
                Scanning for .m3u files…
              </Text>
            </View>
          )}

          {!scanning && scanned && files.length === 0 && (
            <View style={styles.centreBlock}>
              <Text style={{ color: theme.colors.onSurfaceVariant, textAlign: 'center' }}>
                No .m3u or .m3u8 files found in your Music / Download folders.
              </Text>
            </View>
          )}

          {!scanning && files.length > 0 && (
            <FlatList
              data={files}
              keyExtractor={item => item}
              style={{ maxHeight: Dimensions.get('window').height * 0.5 }}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[styles.fileRow, { borderBottomColor: theme.colors.surfaceVariant }]}
                  onPress={() => onSelect(item)}
                >
                  <List.Icon icon="file-music" color={theme.colors.primary} style={{ margin: 0 }} />
                  <Text
                    style={[styles.fileName, { color: theme.colors.onSurface }]}
                    numberOfLines={1}
                  >
                    {basename(item)}
                  </Text>
                </TouchableOpacity>
              )}
            />
          )}

          <Button onPress={onDismiss} style={{ alignSelf: 'flex-end', marginTop: 8 }}>
            Cancel
          </Button>
        </View>
      </Modal>
    </Portal>
  );
};

// ─── Playlist row ─────────────────────────────────────────────────────────────

interface PlaylistRowProps {
  playlist: Playlist;
  trackCount: number;
  onPlay: () => void;
  onRename: () => void;
  onDelete: () => void;
}

const PlaylistRow: React.FC<PlaylistRowProps> = ({
  playlist,
  trackCount,
  onPlay,
  onRename,
  onDelete,
}) => {
  const theme = useTheme();
  const [menuVisible, setMenuVisible] = useState(false);
  const [menuPos, setMenuPos] = useState<{ x: number; y: number } | null>(null);
  const iconRef = useRef<any>(null);

  const openMenu = useCallback(() => {
    if (iconRef.current?.measure) {
      iconRef.current.measure((_fx: number, _fy: number, _w: number, h: number, px: number, py: number) => {
        setMenuPos({ x: px, y: py + h });
        setMenuVisible(true);
      });
    } else {
      setMenuVisible(true);
    }
  }, []);

  return (
    <View style={[styles.row, { borderBottomColor: theme.colors.surfaceVariant }]}>
      <View style={styles.rowIcon}>
        <List.Icon icon="playlist-music" color={theme.colors.primary} />
      </View>

      <TouchableOpacity style={styles.rowBody} onPress={onPlay} activeOpacity={0.7}>
        <Text style={[styles.rowTitle, { color: theme.colors.onSurface }]} numberOfLines={1}>
          {playlist.name}
        </Text>
        <Text style={[styles.rowSub, { color: theme.colors.onSurfaceVariant }]}>
          {trackCount} {trackCount === 1 ? 'track' : 'tracks'}
        </Text>
      </TouchableOpacity>

      <IconButton
        icon="play-circle-outline"
        size={26}
        iconColor={theme.colors.primary}
        onPress={onPlay}
      />

      <View ref={iconRef}>
        <IconButton
          icon="dots-vertical"
          size={22}
          iconColor={theme.colors.onSurfaceVariant}
          onPress={openMenu}
        />
      </View>

      {menuVisible && menuPos && (
        <Portal>
          <Modal
            visible={menuVisible}
            transparent
            onRequestClose={() => setMenuVisible(false)}
          >
            <TouchableWithoutFeedback onPress={() => setMenuVisible(false)}>
              <View style={StyleSheet.absoluteFill} />
            </TouchableWithoutFeedback>
            <View
              style={[
                styles.dropdownMenu,
                {
                  top: menuPos.y,
                  right: Dimensions.get('window').width - menuPos.x - 40,
                  backgroundColor: theme.colors.surface,
                  shadowColor: theme.colors.shadow,
                },
              ]}
            >
              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => { setMenuVisible(false); onRename(); }}
              >
                <List.Icon icon="pencil" color={theme.colors.onSurface} style={styles.menuIcon} />
                <Text style={{ color: theme.colors.onSurface }}>Rename</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.menuItem}
                onPress={() => { setMenuVisible(false); onDelete(); }}
              >
                <List.Icon icon="delete" color={theme.colors.error} style={styles.menuIcon} />
                <Text style={{ color: theme.colors.error }}>Delete</Text>
              </TouchableOpacity>
            </View>
          </Modal>
        </Portal>
      )}
    </View>
  );
};

// ─── Main tab ─────────────────────────────────────────────────────────────────

const PlaylistsTab: React.FC = () => {
  const theme = useTheme();
  const { playlists, importM3u, renamePlaylist, deletePlaylist, getPlaylistTracks } = usePlaylist();
  const { tracks } = useAllTracks();
  const { playTracks } = useTrackActions();

  const [importVisible, setImportVisible] = useState(false);
  const [importing, setImporting] = useState(false);

  const [renameTarget, setRenameTarget] = useState<Playlist | null>(null);
  const [renameText, setRenameText] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<Playlist | null>(null);

  const handleImportSelect = useCallback(async (path: string) => {
    setImportVisible(false);
    setImporting(true);
    try {
      const playlist = await importM3u(path, tracks);
      if (playlist.trackIds.length === 0) {
        Alert.alert('Nothing imported', `None of the songs in "${basename(path)}" were found in your library.`);
      }
    } catch (e: any) {
      Alert.alert('Import failed', `Couldn't read "${basename(path)}": ${e?.message ?? e}`);
    } finally {
      setImporting(false);
    }
  }, [importM3u, tracks]);

  const handlePlay = useCallback((playlist: Playlist) => {
    const pts = getPlaylistTracks(playlist.id, tracks);
    if (pts.length) playTracks(pts, 0);
  }, [getPlaylistTracks, tracks, playTracks]);

  const handleRenameConfirm = useCallback(async () => {
    if (renameTarget && renameText.trim()) {
      await renamePlaylist(renameTarget.id, renameText.trim());
    }
    setRenameTarget(null);
  }, [renameTarget, renameText, renamePlaylist]);

  const handleDeleteConfirm = useCallback(async () => {
    if (deleteTarget) await deletePlaylist(deleteTarget.id);
    setDeleteTarget(null);
  }, [deleteTarget, deletePlaylist]);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      {/* Toolbar */}
      <View style={[styles.toolbar, { borderBottomColor: theme.colors.surfaceVariant }]}>
        <Text style={[styles.toolbarTitle, { color: theme.colors.onBackground }]}>
          {playlists.length} playlist{playlists.length !== 1 ? 's' : ''}
        </Text>
        <Button
          mode="contained-tonal"
          icon="import"
          onPress={() => setImportVisible(true)}
          loading={importing}
          disabled={importing}
          compact
        >
          Import M3U
        </Button>
      </View>

      {/* Empty state */}
      {playlists.length === 0 && (
        <View style={styles.empty}>
          <Text style={[styles.emptyText, { color: theme.colors.onSurfaceVariant }]}>
            No playlists yet.
          </Text>
          <Text style={[styles.emptySubText, { color: theme.colors.onSurfaceVariant }]}>
            Tap "Import M3U" to import a playlist from your device.
          </Text>
        </View>
      )}

      {/* List */}
      {playlists.length > 0 && (
        <FlatList
          data={playlists}
          keyExtractor={p => p.id}
          style={{ backgroundColor: theme.colors.background }}
          renderItem={({ item }) => (
            <PlaylistRow
              playlist={item}
              trackCount={item.trackIds.length}
              onPlay={() => handlePlay(item)}
              onRename={() => { setRenameText(item.name); setRenameTarget(item); }}
              onDelete={() => setDeleteTarget(item)}
            />
          )}
        />
      )}

      <ImportModal
        visible={importVisible}
        onDismiss={() => setImportVisible(false)}
        onSelect={handleImportSelect}
      />

      {/* Rename dialog */}
      <Portal>
        <Dialog visible={!!renameTarget} onDismiss={() => setRenameTarget(null)}>
          <Dialog.Title>Rename Playlist</Dialog.Title>
          <Dialog.Content>
            <TextInput
              mode="outlined"
              label="Name"
              value={renameText}
              onChangeText={setRenameText}
              autoFocus
            />
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setRenameTarget(null)}>Cancel</Button>
            <Button onPress={handleRenameConfirm} disabled={!renameText.trim()}>Save</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      {/* Delete confirm dialog */}
      <Portal>
        <Dialog visible={!!deleteTarget} onDismiss={() => setDeleteTarget(null)}>
          <Dialog.Title>Delete Playlist</Dialog.Title>
          <Dialog.Content>
            <Text style={{ color: theme.colors.onSurface }}>
              Delete "{deleteTarget?.name}"? This cannot be undone.
            </Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setDeleteTarget(null)}>Cancel</Button>
            <Button textColor={theme.colors.error} onPress={handleDeleteConfirm}>Delete</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },

  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  toolbarTitle: { fontSize: 14, opacity: 0.7 },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyText: { fontSize: 16, marginBottom: 6 },
  emptySubText: { fontSize: 13, textAlign: 'center' },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingRight: 4,
  },
  rowIcon: { paddingLeft: 8 },
  rowBody: { flex: 1, paddingVertical: 10 },
  rowTitle: { fontSize: 15, fontWeight: '500' },
  rowSub: { fontSize: 12, marginTop: 1 },

  dropdownMenu: {
    position: 'absolute',
    borderRadius: 8,
    elevation: 6,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    minWidth: 160,
    paddingVertical: 4,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  menuIcon: { margin: 0, marginRight: 4 },

  importModal: {
    position: 'absolute',
    left: 24,
    right: 24,
    top: '20%',
    borderRadius: 12,
    padding: 16,
    elevation: 8,
  },
  importTitle: { fontSize: 17, fontWeight: '600', marginBottom: 12 },
  centreBlock: { alignItems: 'center', paddingVertical: 24 },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  fileName: { flex: 1, fontSize: 14, marginLeft: 4 },
});

export default PlaylistsTab;
