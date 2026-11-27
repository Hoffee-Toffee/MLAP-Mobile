import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { FlatList, Modal, Platform, Pressable, StyleSheet, Text, ToastAndroid, View } from 'react-native';
import { Button, TextInput, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePerQueuePlayer } from './PerQueuePlayerContext';
import { useMultiQueue } from './MultiQueueContext';
import { usePlaylist } from './PlaylistContext';
import type { ScannedTrack } from '../utils/musicScanner';

const QUEUE_LABEL = { queue1: 'Queue 1', queue2: 'Queue 2', queue3: 'Queue 3' } as const;

interface TrackActions {
  /** Replace the selected queue with `tracks` and play from `startIndex`. */
  playTracks: (tracks: ScannedTrack[], startIndex?: number) => void;
  /** Insert after the selected queue's current track. */
  playNext: (tracks: ScannedTrack[]) => void;
  addToQueue: (tracks: ScannedTrack[]) => void;
  /** Opens the playlist picker (with "New playlist"). */
  addToPlaylist: (tracks: ScannedTrack[]) => void;
}

const TrackActionsContext = createContext<TrackActions | undefined>(undefined);

const notify = (message: string) => {
  if (Platform.OS === 'android') ToastAndroid.show(message, ToastAndroid.SHORT);
};
const describe = (tracks: ScannedTrack[]) =>
  tracks.length === 1 ? `"${tracks[0].title ?? 'Song'}"` : `${tracks.length} songs`;

/** Library menu actions shared by every list, plus the "Add to playlist" picker. */
export const TrackActionsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const player = usePerQueuePlayer();
  const { selectedQueue } = useMultiQueue();
  const { playlists, addToPlaylist, createPlaylist } = usePlaylist();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [pending, setPending] = useState<ScannedTrack[] | null>(null);
  const [newName, setNewName] = useState('');

  const actions = useMemo<TrackActions>(
    () => ({
      playTracks: (tracks, startIndex = 0) => player.playQueue(selectedQueue, tracks, startIndex),
      playNext: tracks => {
        player.enqueueNext(selectedQueue, tracks);
        notify(`${describe(tracks)} will play next in ${QUEUE_LABEL[selectedQueue]}`);
      },
      addToQueue: tracks => {
        player.enqueue(selectedQueue, tracks);
        notify(`Added ${describe(tracks)} to ${QUEUE_LABEL[selectedQueue]}`);
      },
      addToPlaylist: tracks => {
        setNewName('');
        setPending(tracks);
      },
    }),
    [player, selectedQueue],
  );

  const close = useCallback(() => setPending(null), []);
  const addTo = async (id: string, name: string) => {
    if (!pending) return;
    await addToPlaylist(id, pending);
    notify(`Added ${describe(pending)} to "${name}"`);
    close();
  };
  const createWith = async () => {
    if (!pending || !newName.trim()) return;
    const p = await createPlaylist(newName, pending);
    notify(`Created "${p.name}"`);
    close();
  };

  const c = theme.colors;
  return (
    <TrackActionsContext.Provider value={actions}>
      {children}
      <Modal visible={!!pending} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
        <Pressable style={styles.backdrop} onPress={close} />
        <View style={[styles.frame, { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32 }]} pointerEvents="box-none">
          <View style={[styles.panel, { backgroundColor: c.surface }]}>
            <Text style={[styles.title, { color: c.onSurface }]}>Add {pending ? describe(pending) : ''} to playlist</Text>
            <FlatList
              data={playlists}
              keyExtractor={p => p.id}
              style={styles.list}
              ListEmptyComponent={<Text style={[styles.empty, { color: c.onSurfaceVariant }]}>No playlists yet.</Text>}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => addTo(item.id, item.name)}
                  style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.surfaceVariant }]}
                >
                  <Text style={{ color: c.onSurface, fontSize: 16 }}>{item.name}</Text>
                  <Text style={{ color: c.onSurfaceVariant }}>{item.trackIds.length}</Text>
                </Pressable>
              )}
            />
            <View style={styles.newRow}>
              <TextInput
                mode="outlined"
                dense
                label="New playlist"
                value={newName}
                onChangeText={setNewName}
                onSubmitEditing={createWith}
                style={styles.newInput}
              />
              <Button mode="contained" onPress={createWith} disabled={!newName.trim()}>
                Create
              </Button>
            </View>
            <Button onPress={close} style={styles.cancel}>
              Cancel
            </Button>
          </View>
        </View>
      </Modal>
    </TrackActionsContext.Provider>
  );
};

export const useTrackActions = () => {
  const ctx = useContext(TrackActionsContext);
  if (!ctx) throw new Error('useTrackActions must be used within TrackActionsProvider');
  return ctx;
};

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
  frame: { ...StyleSheet.absoluteFillObject, paddingHorizontal: 24, justifyContent: 'center' },
  panel: { maxHeight: '100%', borderRadius: 12, padding: 16, elevation: 8 },
  title: { fontSize: 17, fontWeight: '600', marginBottom: 8 },
  list: { flexGrow: 0, maxHeight: 320 },
  empty: { paddingVertical: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 8 },
  newRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  newInput: { flex: 1 },
  cancel: { alignSelf: 'flex-end', marginTop: 8 },
});
