import { useEffect, useState } from 'react';
import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';

export type SfxName = 'tap' | 'pop' | 'success' | 'wheelStart' | 'wheelPeg' | 'wheelWin';

const SOURCES = {
  tap: require('@/assets/sounds/ui_tap.wav'),
  pop: require('@/assets/sounds/ui_pop.wav'),
  success: require('@/assets/sounds/ui_success.wav'),
  wheelStart: require('@/assets/sounds/wheel_start.wav'),
  wheelPegA: require('@/assets/sounds/wheel_peg_a.wav'),
  wheelPegB: require('@/assets/sounds/wheel_peg_b.wav'),
  wheelWin: require('@/assets/sounds/wheel_win.wav'),
};

interface SoundPools {
  tap: AudioPlayer[];
  pop: AudioPlayer[];
  success: AudioPlayer[];
  wheelStart: AudioPlayer[];
  wheelPeg: AudioPlayer[];
  wheelWin: AudioPlayer[];
}

let pools: SoundPools | null = null;
let audioConfigured = false;
let soundEnabled = true;
const listeners = new Set<(enabled: boolean) => void>();

const cursors: Record<SfxName, number> = {
  tap: 0,
  pop: 0,
  success: 0,
  wheelStart: 0,
  wheelPeg: 0,
  wheelWin: 0,
};

let lastSpecificSfxAt = 0;
let lastPegAt = 0;

function makePool(source: number, count: number, volume: number): AudioPlayer[] {
  const arr: AudioPlayer[] = [];
  for (let i = 0; i < count; i++) {
    const p = createAudioPlayer(source);
    p.volume = volume;
    arr.push(p);
  }
  return arr;
}

export function initSoundEngine(): void {
  if (!audioConfigured) {
    audioConfigured = true;
    setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'mixWithOthers',
    }).catch(() => {});
  }
  if (!pools) {
    try {
      const pegA1 = createAudioPlayer(SOURCES.wheelPegA);
      const pegB1 = createAudioPlayer(SOURCES.wheelPegB);
      const pegA2 = createAudioPlayer(SOURCES.wheelPegA);
      const pegB2 = createAudioPlayer(SOURCES.wheelPegB);
      [pegA1, pegB1, pegA2, pegB2].forEach((p) => {
        p.volume = 0.85;
      });

      pools = {
        tap: makePool(SOURCES.tap, 3, 0.45),
        pop: makePool(SOURCES.pop, 2, 0.56),
        success: makePool(SOURCES.success, 1, 0.74),
        wheelStart: makePool(SOURCES.wheelStart, 1, 0.80),
        wheelPeg: [pegA1, pegB1, pegA2, pegB2],
        wheelWin: makePool(SOURCES.wheelWin, 1, 0.90),
      };
    } catch {
      // Ignore audio initialization failure on unsupported environments
    }
  }
}

export function playSfx(name: SfxName, options?: { force?: boolean }): void {
  if (!soundEnabled && !options?.force) return;

  const now = Date.now();
  if (name === 'wheelPeg') {
    if (now - lastPegAt < 26) return;
    lastPegAt = now;
  } else if (name !== 'tap') {
    lastSpecificSfxAt = now;
  }

  initSoundEngine();
  if (!pools) return;

  const list = pools[name];
  if (!list || list.length === 0) return;

  const idx = cursors[name] % list.length;
  cursors[name] = (idx + 1) % list.length;
  const player = list[idx];

  try {
    player.seekTo(0).catch(() => {});
    player.play();
  } catch {
    // Ignore transient playback error
  }
}

export function wasSpecificSfxJustPlayed(windowMs = 65): boolean {
  return Date.now() - lastSpecificSfxAt <= windowMs;
}

export function isSoundEnabled(): boolean {
  return soundEnabled;
}

export function setSoundEnabled(next: boolean): void {
  soundEnabled = next;
  listeners.forEach((fn) => fn(soundEnabled));
  if (next) {
    playSfx('pop', { force: true });
  }
}

export function toggleSoundEnabled(): boolean {
  const next = !soundEnabled;
  setSoundEnabled(next);
  return next;
}

export function useSoundEnabled(): [boolean, () => void] {
  const [enabled, setEnabled] = useState(soundEnabled);

  useEffect(() => {
    const sub = (val: boolean) => setEnabled(val);
    listeners.add(sub);
    return () => {
      listeners.delete(sub);
    };
  }, []);

  return [enabled, toggleSoundEnabled];
}
