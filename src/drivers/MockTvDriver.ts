import {
  type ChannelNumber,
  type RecordingRequest,
  type RemoteKey,
  type TvApp,
  TV_APP_LABELS,
  type TvDriver,
  type TvStatus,
} from './TvDriver';

/**
 * 実機なしで画面開発するためのダミードライバー。
 * 押したキーに応じて状態が変わるので、UIの動作確認に使える。
 */
export class MockTvDriver implements TvDriver {
  readonly name = 'デモ用テレビ（モック）';
  private status: TvStatus = { connected: false, powerOn: false, volume: 12, muted: false, channel: '1' };
  private recordings: (RecordingRequest & { id: string })[] = [];

  async connect() {
    await wait(300);
    this.status.connected = true;
  }

  async disconnect() {
    this.status.connected = false;
  }

  async getStatus() {
    return { ...this.status };
  }

  async sendKey(key: RemoteKey) {
    const s = this.status;
    const vol = s.volume ?? 0;
    switch (key) {
      case 'power':
        s.powerOn = !s.powerOn;
        break;
      case 'volumeUp':
        s.volume = Math.min(100, vol + 1);
        s.muted = false;
        break;
      case 'volumeDown':
        s.volume = Math.max(0, vol - 1);
        break;
      case 'mute':
        s.muted = !s.muted;
        break;
      case 'channelUp':
        s.channel = String((Number(s.channel ?? 1) % 12) + 1);
        break;
      case 'channelDown':
        s.channel = String(((Number(s.channel ?? 1) + 10) % 12) + 1);
        break;
      default:
        if (key.startsWith('num')) s.channel = key.slice(3);
    }
  }

  async setChannel(num: ChannelNumber) {
    this.status.channel = String(num);
  }

  async launchApp(app: TvApp) {
    this.status.powerOn = true;
    this.status.channel = TV_APP_LABELS[app];
  }

  async scheduleRecording(req: RecordingRequest) {
    const id = `rec-${Date.now()}`;
    this.recordings.push({ ...req, id });
    return { id };
  }

  async listRecordings() {
    return [...this.recordings];
  }

  async cancelRecording(id: string) {
    this.recordings = this.recordings.filter((r) => r.id !== id);
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
