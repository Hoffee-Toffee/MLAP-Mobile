import React from 'react';
import { Appbar, useTheme } from 'react-native-paper';
import { View, Text, TouchableOpacity, StyleSheet, Modal, Pressable } from 'react-native';
import { useMultiQueue } from '../context/MultiQueueContext';
import { QUEUE_IDS, QueueId, usePerQueuePlayer } from '../context/PerQueuePlayerContext';

const QUEUE_LABELS: Record<QueueId, string> = { queue1: 'Queue 1', queue2: 'Queue 2', queue3: 'Queue 3' };

type TopBarProps = {
  showMenu?: boolean;
  onMenuPress?: () => void;
  iconColor?: string;
  /**
   * Render just the queue switcher, for use inside another screen's header.
   * (Nesting a second Appbar.Header added the status-bar padding twice, which
   * pushed "Queue 1" down and clipped it.)
   */
  embedded?: boolean;
};

const TopBar: React.FC<TopBarProps> = ({ showMenu = true, onMenuPress, iconColor, embedded }) => {
  const { selectedQueue, setSelectedQueue } = useMultiQueue();
  const { players } = usePerQueuePlayer();
  const [modalVisible, setModalVisible] = React.useState(false);
  const theme = useTheme();
  const color = iconColor ?? theme.colors.onPrimary;

  const switcher = (
    <View style={styles.row}>
      <TouchableOpacity
        style={styles.anchor}
        activeOpacity={0.7}
        onPress={() => setModalVisible(true)}
        accessibilityRole="button"
        accessibilityLabel={`${QUEUE_LABELS[selectedQueue]}, change queue`}
      >
        <Text style={[styles.anchorText, { color }]}>{QUEUE_LABELS[selectedQueue]}</Text>
        <Appbar.Action icon={modalVisible ? 'chevron-up' : 'chevron-down'} color={color} onPress={() => setModalVisible(true)} />
      </TouchableOpacity>
      <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={() => setModalVisible(false)} statusBarTranslucent>
        <Pressable style={styles.backdrop} onPress={() => setModalVisible(false)} />
        <View style={styles.center} pointerEvents="box-none">
          <View style={[styles.panel, { backgroundColor: theme.colors.elevation.level3 }]}>
            <Text style={[styles.modalTitle, { color: theme.colors.onSurface }]}>Select Queue</Text>
            {QUEUE_IDS.map(id => {
              const p = players[id];
              const selected = id === selectedQueue;
              return (
                <Pressable
                  key={id}
                  onPress={() => {
                    setSelectedQueue(id);
                    setModalVisible(false);
                  }}
                  style={({ pressed }) => [
                    styles.option,
                    { borderColor: theme.colors.outline },
                    selected && { backgroundColor: theme.colors.primaryContainer },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <Text style={[styles.optionTitle, { color: theme.colors.onSurface }]}>
                    {QUEUE_LABELS[id]} {p.isPlaying ? '▶' : ''}
                  </Text>
                  <Text style={{ color: theme.colors.onSurfaceVariant }} numberOfLines={1}>
                    {p.currentTrack ? p.currentTrack.title : `${p.queue.length} songs`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>
    </View>
  );

  if (embedded) return switcher;
  return (
    <Appbar.Header style={{ backgroundColor: theme.colors.primary }}>
      {showMenu && <Appbar.Action icon="menu" color={color} onPress={onMenuPress} accessibilityLabel="Menu" />}
      {switcher}
    </Appbar.Header>
  );
};

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  anchor: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 },
  anchorText: { fontWeight: 'bold', fontSize: 20, letterSpacing: 1, marginRight: -4 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.5)' },
  center: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', padding: 32 },
  panel: { borderRadius: 16, padding: 20, elevation: 8 },
  modalTitle: { fontWeight: 'bold', fontSize: 18, marginBottom: 12 },
  option: { borderWidth: 1, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, marginVertical: 4 },
  optionTitle: { fontSize: 16, fontWeight: '600' },
});

export default TopBar;
