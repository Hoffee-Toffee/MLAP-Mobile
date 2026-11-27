import * as React from 'react';
import { NavigationContainer, NavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTheme } from 'react-native-paper';

import HomeScreen from '../screens/HomeScreen';
import NowPlaying from '../screens/NowPlaying';
import QueueScreen from '../screens/QueueScreen';
import DebugScreen from '../screens/DebugScreen';
import SettingsScreen from '../screens/SettingsScreen';
import { isLightColor } from '../utils/color';

const Stack = createNativeStackNavigator();

export const navigationRef = React.createRef<NavigationContainerRef<any>>();

export default function AppNavigator() {
  const theme = useTheme();
  // The native stack controls Android's status bar per screen; make its icons
  // readable on the app bar colour (white icons on light purple were hard to see).
  const statusBarStyle = isLightColor(theme.colors.primary) ? 'dark' : 'light';
  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator screenOptions={{ headerShown: false, statusBarStyle, statusBarTranslucent: true }}>
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen name="NowPlaying" component={NowPlaying} />
        <Stack.Screen name="Queue" component={QueueScreen} />
        <Stack.Screen name="Debug" component={DebugScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
