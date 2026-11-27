import React from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { Text, Switch, useTheme, Divider, IconButton } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSettings } from '../context/SettingsContext';

const SettingsScreen: React.FC = () => {
  const { settings, toggleAgc } = useSettings();
  const theme = useTheme();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: theme.colors.surfaceVariant }]}>
        <IconButton
          icon="arrow-left"
          size={24}
          iconColor={theme.colors.onBackground}
          onPress={() => navigation.goBack()}
        />
        <Text variant="titleLarge" style={{ color: theme.colors.onBackground }}>
          Settings
        </Text>
        {/* Spacer to balance the back button */}
        <View style={{ width: 48 }} />
      </View>

      <ScrollView>
        {/* Volume section */}
        <View style={styles.sectionHeader}>
          <Text variant="labelLarge" style={{ color: theme.colors.primary }}>
            VOLUME
          </Text>
        </View>

        <View style={[styles.row, { backgroundColor: theme.colors.surface }]}>
          <View style={styles.rowText}>
            <Text variant="bodyLarge" style={{ color: theme.colors.onSurface }}>
              Auto Gain Control (AGC)
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              Uses ReplayGain tags to even out loudness between tracks. Files without ReplayGain tags play unchanged; quieter tracks can only be raised when the queue volume is below 100%.
            </Text>
          </View>
          <Switch
            value={settings.agcEnabled}
            onValueChange={toggleAgc}
            color={theme.colors.primary}
          />
        </View>
        <Divider />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    paddingRight: 8,
  },
  sectionHeader: {
    paddingHorizontal: 16,
    paddingTop: 20,
    paddingBottom: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  rowText: {
    flex: 1,
    marginRight: 12,
  },
});

export default SettingsScreen;
