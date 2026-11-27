import React from 'react';
import { Alert, View, StyleSheet } from 'react-native';
import { Appbar, useTheme } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import TopBar from './TopBar';
import { useMultiQueue } from '../context/MultiQueueContext';
import { usePerQueuePlayer } from '../context/PerQueuePlayerContext';

const QueueHeader: React.FC = () => {
  const navigation = useNavigation();
  const theme = useTheme();
  const { selectedQueue } = useMultiQueue();
  const { clearQueue, players } = usePerQueuePlayer();
  const count = players[selectedQueue].queue.length;

  const confirmClear = () =>
    Alert.alert('Clear queue?', `Remove all ${count} songs from this queue?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: () => clearQueue(selectedQueue) },
    ]);

  return (
    <Appbar.Header style={[styles.header, { backgroundColor: theme.colors.primary }]}>
      <Appbar.BackAction color={theme.colors.onPrimary} onPress={() => navigation.goBack()} />
      <View style={styles.flex1}>
        <TopBar embedded iconColor={theme.colors.onPrimary} />
      </View>
      <Appbar.Action
        icon="delete"
        color={theme.colors.onPrimary}
        disabled={count === 0}
        onPress={confirmClear}
        accessibilityLabel="Clear queue"
      />
    </Appbar.Header>
  );
};

const styles = StyleSheet.create({
  header: { elevation: 0 },
  flex1: { flex: 1 },
});

export default QueueHeader;
