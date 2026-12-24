/**
 * テレビ操作の共通インターフェース。
 * メーカーごと（Sony BRAVIA / LG webOS / Android TV など）にこの interface を実装した
 * ドライバーを追加していく。画面側はこの interface だけを使う。
 */

export type ChannelNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export type RemoteKey =
  | 'power'
  | 'volumeUp'
  | 'volumeDown'
  | 'mute'
  | 'channelUp'
  | 'channelDown'
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'ok'
  | 'back'
  | 'home'
  | 'input'
  | 'red'
  | 'green'
  | 'blue'
  | 'yellow'
  /** テレビ本体の番組表を開く */
  | 'guide'
  /** いま見ている番組を録画 */
  | 'rec'
  | `num${ChannelNumber}`;

export interface TvStatus {
  connected: boolean;
  powerOn: boolean;
  volume?: number;
  muted?: boolean;
  /** 表示用（チャンネル番号や番組名など） */
  channel?: string;
}

/** 録画予約（テレビ本体またはレコーダーが対応している場合のみ） */
export interface RecordingRequest {
  programId: string;
  channelId: string;
  title: string;
  start: Date;
  end: Date;
}

export interface TvDriver {
  /** 画面表示用の名前 */
  readonly name: string;
  /** 接続して判明した機種名（わかる場合のみ） */
  readonly modelName?: string;
  /**
   * 認証なし・テレビ画面に何も出さずに、つながるか確かめて機種名を返す（登録前の確認用）。
   * 対応機器のみ。つながらなければ TvError
   */
  identify?(): Promise<{ model?: string }>;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  getStatus(): Promise<TvStatus>;
  sendKey(key: RemoteKey): Promise<void>;
  /** リモコン番号（1〜12）で選局 */
  setChannel?(num: ChannelNumber): Promise<void>;
  /** 録画予約。非対応の機器ではドライバー側で未定義にする */
  scheduleRecording?(req: RecordingRequest): Promise<{ id: string }>;
  listRecordings?(): Promise<(RecordingRequest & { id: string })[]>;
  cancelRecording?(id: string): Promise<void>;

  /**
   * テレビにこのアプリを登録する（ペアリング）。対応機器のみ。
   * 表示中の番号があれば申し込み直さない（renew: true で番号を出し直す）。
   * 'pinShown' ならテレビ画面に番号が出ているので completePairing(番号) を呼ぶ。
   */
  startPairing?(opts?: { renew?: boolean }): Promise<PairingStart>;
  completePairing?(pin: string): Promise<void>;

  /** テレビのアプリ（YouTube など）を起動する。対応機器のみ */
  launchApp?(app: TvApp): Promise<void>;
}

export type PairingStart = 'pinShown' | 'alreadyPaired';

/** ボタンから起動できるテレビのアプリ */
export type TvApp = 'youtube' | 'primeVideo';

/** アプリの表示名 */
export const TV_APP_LABELS: Record<TvApp, string> = {
  youtube: 'YouTube',
  primeVideo: 'Prime Video',
};

/** 画面にそのまま表示できる日本語メッセージを持つエラー */
export class TvError extends Error {}

/** テレビへの登録（ペアリング）が必要／切れている */
export class NeedsPairingError extends TvError {}

/** 入力された番号が違う／時間切れ */
export class WrongPinError extends TvError {}
