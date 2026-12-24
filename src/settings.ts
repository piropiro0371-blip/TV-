import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type DriverKind = 'mock' | 'bravia';

/** テレビとの認証方法 */
export type AuthKind =
  /** テレビ画面に出る4桁の番号で登録（かんたん。テレビ側は［リモートコントロール機能］をオンにするだけ） */
  | 'pin'
  /** テレビに設定した事前共有キー */
  | 'psk';

export interface Settings {
  driver: DriverKind;
  /** テレビの IP アドレス（例: 192.168.1.20） */
  host: string;
  auth: AuthKind;
  /** テレビで設定した事前共有キー（auth が psk のとき） */
  psk: string;
  /** 機種名（自動検出・接続時に取得。表示用） */
  model?: string;
  /**
   * このアプリ（スマホ）の識別子。PIN 登録とその後の再認証に使う。
   * 知られると再認証に使われうるので秘密情報として扱う。
   */
  clientId: string;
}

export const DEFAULT_SETTINGS: Settings = { driver: 'mock', host: '', auth: 'pin', psk: '', clientId: '' };

const KEY = 'settings.v1';
const PSK_KEY = 'tv.psk';
const CLIENT_ID_KEY = 'tv.clientId';

/** 秘密情報はスマホの安全な保存領域（iOS キーチェーン / Android Keystore）に保存する */
const secret = {
  async get(key: string) {
    if (Platform.OS === 'web') return AsyncStorage.getItem(key);
    return SecureStore.getItemAsync(key);
  },
  async set(key: string, value: string) {
    if (Platform.OS === 'web') return AsyncStorage.setItem(key, value);
    return SecureStore.setItemAsync(key, value);
  },
};

/**
 * 新しい識別子を作る。番号で登録するたびに新しくする。
 * テレビに登録済みの識別子でもう一度申し込むと、番号が一瞬出てすぐ取り消されるため。
 */
export const newClientId = () => `tvremote:${Crypto.randomUUID()}`;

async function getOrCreateClientId(): Promise<string> {
  const existing = await secret.get(CLIENT_ID_KEY);
  if (existing) return existing;
  const id = newClientId();
  await secret.set(CLIENT_ID_KEY, id);
  return id;
}

export async function loadSettings(): Promise<Settings> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<Settings>) : {};
    // 以前のバージョン（事前共有キーのみ対応）で保存した設定は psk のまま使う
    const legacyPsk = saved.auth === undefined && saved.driver === 'bravia';
    const psk = (await secret.get(PSK_KEY)) ?? '';
    const clientId = await getOrCreateClientId();
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      auth: saved.auth ?? (legacyPsk ? 'psk' : 'pin'),
      psk,
      clientId,
    };
  } catch {
    return { ...DEFAULT_SETTINGS, clientId: await getOrCreateClientId().catch(() => '') };
  }
}

export async function saveSettings(s: Settings) {
  // 秘密情報は AsyncStorage には書かない
  const { psk, clientId, ...rest } = s;
  await AsyncStorage.setItem(KEY, JSON.stringify(rest));
  await secret.set(PSK_KEY, psk);
  if (clientId) await secret.set(CLIENT_ID_KEY, clientId);
}
