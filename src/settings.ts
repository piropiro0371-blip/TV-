import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type DriverKind = 'mock' | 'bravia';

export interface Settings {
  driver: DriverKind;
  /** テレビの IP アドレス（例: 192.168.1.20） */
  host: string;
  /** テレビで設定した事前共有キー */
  psk: string;
  /** 機種名（自動検出・接続時に取得。表示用） */
  model?: string;
}

export const DEFAULT_SETTINGS: Settings = { driver: 'mock', host: '', psk: '' };

const KEY = 'settings.v1';
const PSK_KEY = 'tv.psk';

/** 事前共有キーはスマホの安全な保存領域（iOS キーチェーン / Android Keystore）に保存する */
const secret = {
  async get() {
    if (Platform.OS === 'web') return AsyncStorage.getItem(PSK_KEY);
    return SecureStore.getItemAsync(PSK_KEY);
  },
  async set(value: string) {
    if (Platform.OS === 'web') return AsyncStorage.setItem(PSK_KEY, value);
    return SecureStore.setItemAsync(PSK_KEY, value);
  },
};

export async function loadSettings(): Promise<Settings> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<Settings>) : {};
    const psk = (await secret.get()) ?? '';
    return { ...DEFAULT_SETTINGS, ...saved, psk };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(s: Settings) {
  const { psk, ...rest } = s;
  await AsyncStorage.setItem(KEY, JSON.stringify(rest));
  await secret.set(psk);
}
