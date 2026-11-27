import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { Avatar, useTheme } from 'react-native-paper';
import { useMultiQueue } from '../context/MultiQueueContext';
import { usePerQueuePlayer } from '../context/PerQueuePlayerContext';
import QueueHeader from '../components/QueueHeader';
import QueueList from '../components/SongList';

const QueueScreen: React.FC = () => {
  const { selectedQueue } = useMultiQueue();
  const { players } = usePerQueuePlayer();
  const theme = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <QueueHeader />
      {players[selectedQueue].queue.length === 0 ? (
        <View style={styles.empty}>
          <Avatar.Icon size={120} icon="playlist-remove" style={styles.emptyIcon} />
          <Text style={[styles.emptyTitle, { color: theme.colors.onBackground }]}>Queue is empty</Text>
          <Text style={{ color: theme.colors.onBackground + '99' }}>Add songs to this queue to get started.</Text>
        </View>
      ) : (
        <QueueList />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyIcon: { marginBottom: 24 },
  emptyTitle: { fontSize: 20, marginBottom: 8 },
});

export default QueueScreen;
