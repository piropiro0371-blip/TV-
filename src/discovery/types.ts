import type { DriverKind } from '@/settings';

/** LAN 内で見つかったテレビ */
export interface FoundTv {
  host: string;
  driver: DriverKind;
  /** メーカー名（表示用） */
  maker: string;
  /** 機種名（例: KJ-55X85K）。取れなければ undefined */
  model?: string;
}

/**
 * 1台の機器に「あなたは対応テレビですか？」と問い合わせる関数。
 * 対応テレビなら情報を返し、違えば null を返す（例外は投げない）。
 * メーカーを増やすときは、この形の関数を discovery/scan.ts の PROBES に追加する。
 */
export type Probe = (host: string) => Promise<FoundTv | null>;
