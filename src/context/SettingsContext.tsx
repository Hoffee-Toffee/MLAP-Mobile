import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface Settings {
  agcEnabled: boolean;
}

interface SettingsContextProps {
  settings: Settings;
  toggleAgc: () => void;
}

const defaultSettings: Settings = {
  agcEnabled: false,
};

const SETTINGS_KEY = 'mlap_settings_v1';

export const SettingsContext = createContext<SettingsContextProps | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<Settings>(defaultSettings);

  useEffect(() => {
    AsyncStorage.getItem(SETTINGS_KEY).then(raw => {
      if (raw) {
        try { setSettings({ ...defaultSettings, ...JSON.parse(raw) }); } catch { }
      }
    });
  }, []);

  const save = (s: Settings) => {
    setSettings(s);
    AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  };

  const toggleAgc = () => save({ ...settings, agcEnabled: !settings.agcEnabled });

  return (
    <SettingsContext.Provider value={{ settings, toggleAgc }}>
      {children}
    </SettingsContext.Provider>
  );
};

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}
