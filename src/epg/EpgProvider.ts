/**
 * 番組表（EPG）の取得元の共通インターフェース。
 * 取得元の候補: テレビ/レコーダー本体のAPI、Mirakurun/EPGStation（自宅チューナー）、
 * 正式にライセンスされた番組データAPI など。公開アプリでは利用規約の確認が必須。
 */

export interface Channel {
  id: string;
  name: string;
  /** リモコン番号（1〜12） */
  remoteNumber?: number;
}

export interface Program {
  id: string;
  channelId: string;
  title: string;
  description?: string;
  start: Date;
  end: Date;
  genre?: string;
}

export interface EpgProvider {
  readonly name: string;
  getChannels(): Promise<Channel[]>;
  getPrograms(from: Date, to: Date): Promise<Program[]>;
}
