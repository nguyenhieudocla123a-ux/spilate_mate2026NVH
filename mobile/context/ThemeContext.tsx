import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import {
  AppTheme,
  DARK_SLICE_COLORS,
  DARK_THEME,
  getCardShadow,
  LIGHT_THEME,
  LUXE_SLICE_COLORS,
  ThemeMode,
} from '@/constants/Theme';
import { playSfx } from '@/services/sound';

interface ThemeContextValue {
  mode: ThemeMode;
  isDark: boolean;
  colors: AppTheme;
  sliceColors: string[];
  shadowStyle: object;
  setMode: (next: ThemeMode) => void;
  toggleMode: () => void;
  splashVisible: boolean;
  dismissSplash: () => void;
  replaySplash: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function AppThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('dark');
  const [splashVisible, setSplashVisible] = useState(Platform.OS !== 'web');

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    playSfx('pop');
  }, []);

  const toggleMode = useCallback(() => {
    setModeState((prev) => (prev === 'light' ? 'dark' : 'light'));
    playSfx('pop');
  }, []);

  const dismissSplash = useCallback(() => {
    setSplashVisible(false);
  }, []);

  const replaySplash = useCallback(() => {
    playSfx('pop');
    setSplashVisible(true);
  }, []);

  const value = useMemo<ThemeContextValue>(() => {
    const isDark = mode === 'dark';
    return {
      mode,
      isDark,
      colors: isDark ? DARK_THEME : LIGHT_THEME,
      sliceColors: isDark ? DARK_SLICE_COLORS : LUXE_SLICE_COLORS,
      shadowStyle: getCardShadow(mode) || {},
      setMode,
      toggleMode,
      splashVisible,
      dismissSplash,
      replaySplash,
    };
  }, [mode, setMode, toggleMode, splashVisible, dismissSplash, replaySplash]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      mode: 'light',
      isDark: false,
      colors: LIGHT_THEME,
      sliceColors: LUXE_SLICE_COLORS,
      shadowStyle: getCardShadow('light') || {},
      setMode: () => {},
      toggleMode: () => {},
      splashVisible: false,
      dismissSplash: () => {},
      replaySplash: () => {},
    };
  }
  return ctx;
}
