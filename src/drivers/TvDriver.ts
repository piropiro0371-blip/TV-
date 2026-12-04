/**
 * テレビ操作の共通インターフェース。
 * メーカーごと（Sony BRAVIA / LG webOS / Android TV など）にこの interface を実装した
 * ドライバーを追加していく。画面側はこの interface だけを使う。
 */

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
  | `num${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`;

export interface TvStatus {
  connected: boolean;
  powerOn: boolean;
  volume: number;
  muted: boolean;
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
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  getStatus(): Promise<TvStatus>;
  sendKey(key: RemoteKey): Promise<void>;
  /** チャンネルを直接指定 */
  setChannel?(channelId: string): Promise<void>;
  /** 録画予約。非対応の機器ではドライバー側で未定義にする */
  scheduleRecording?(req: RecordingRequest): Promise<{ id: string }>;
  listRecordings?(): Promise<(RecordingRequest & { id: string })[]>;
  cancelRecording?(id: string): Promise<void>;
}
