import { probeBravia } from '@/drivers/BraviaDriver';
import type { FoundTv, Probe } from './types';

/** 対応メーカーの問い合わせ関数一覧 */
export const PROBES: Probe[] = [probeBravia];

export interface ScanOptions {
  /** 同時に問い合わせる台数 */
  concurrency?: number;
  /** 進捗（調べ終わった台数, 全台数） */
  onProgress?: (done: number, total: number) => void;
  /** 見つかるたびに呼ばれる */
  onFound?: (tv: FoundTv) => void;
  /** true を返すと中断 */
  isCancelled?: () => boolean;
  probes?: Probe[];
}

/** 指定したアドレスの一覧に順番に問い合わせて、対応テレビを集める */
export async function scanHosts(hosts: string[], opts: ScanOptions = {}): Promise<FoundTv[]> {
  const { concurrency = 32, onProgress, onFound, isCancelled, probes = PROBES } = opts;
  const found: FoundTv[] = [];
  let next = 0;
  let done = 0;

  const worker = async () => {
    while (next < hosts.length && !isCancelled?.()) {
      const host = hosts[next++];
      for (const probe of probes) {
        const tv = await probe(host).catch(() => null);
        if (tv) {
          found.push(tv);
          onFound?.(tv);
          break;
        }
      }
      onProgress?.(++done, hosts.length);
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, hosts.length) }, worker));
  return found.sort((a, b) => ipOrder(a.host) - ipOrder(b.host));
}

/** スマホの IP（例: 192.168.1.23）から同じネットワーク（/24）の他の 253 台のアドレスを作る */
export function subnetHosts(ownIp: string): string[] {
  const m = ownIp.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return [];
  const prefix = `${m[1]}.${m[2]}.${m[3]}`;
  const own = Number(m[4]);
  return Array.from({ length: 254 }, (_, i) => i + 1)
    .filter((n) => n !== own)
    .map((n) => `${prefix}.${n}`);
}

const ipOrder = (host: string) => Number(host.split(':')[0].split('.').pop()) || 0;
