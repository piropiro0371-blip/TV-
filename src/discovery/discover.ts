import * as Network from 'expo-network';
import { Platform } from 'react-native';
import { TvError } from '@/drivers/TvDriver';
import { type ScanOptions, scanHosts, subnetHosts } from './scan';
import type { FoundTv } from './types';

/**
 * スマホがつながっている Wi-Fi の中から対応テレビを探す。
 * 同じネットワークの全アドレス（最大254台）に順に問い合わせるので、10〜20秒ほどかかる。
 */
export async function discoverTvs(opts: Omit<ScanOptions, 'probes'> = {}): Promise<FoundTv[]> {
  if (Platform.OS === 'web') {
    throw new TvError('ブラウザ版ではテレビを探せません。スマホのアプリ（Expo Go）で試してください。');
  }
  const state = await Network.getNetworkStateAsync();
  if (state.type !== Network.NetworkStateType.WIFI && state.type !== Network.NetworkStateType.ETHERNET) {
    throw new TvError('Wi-Fi に接続されていません。テレビと同じ Wi-Fi につないでください。');
  }
  const ip = await Network.getIpAddressAsync();
  const hosts = ip === '0.0.0.0' ? [] : subnetHosts(ip);
  if (hosts.length === 0) {
    throw new TvError('スマホのIPアドレスを取得できませんでした。');
  }
  return scanHosts(hosts, opts);
}
