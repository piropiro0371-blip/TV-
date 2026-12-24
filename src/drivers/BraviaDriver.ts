import type { FoundTv } from '@/discovery/types';
import { FetchTimeoutError, fetchWithTimeout } from '@/net';
import {
  type ChannelNumber,
  NeedsPairingError,
  type PairingStart,
  WrongPinError,
  type RemoteKey,
  type TvDriver,
  TvError,
  type TvApp,
  TV_APP_LABELS,
  type TvStatus,
} from './TvDriver';

/**
 * ソニー BRAVIA（Google TV / Android TV 搭載機）を LAN 経由で操作するドライバー。
 *
 * - 電源・音量・状態取得: REST API（JSON-RPC, http://<IP>/sony/<service>）
 * - ボタン操作: IRCC-IP（赤外線リモコンのコードを HTTP で送る, http://<IP>/sony/ircc）
 * - 認証は2通り
 *   - PIN（既定）: actRegister でこのアプリを登録 → テレビ画面に出る4桁の番号を Basic 認証で送る
 *     → auth クッキーをもらう。以後は同じ clientid で actRegister すれば PIN なしでクッキーを更新できる
 *   - 事前共有キー: テレビで設定したキーを X-Auth-PSK ヘッダーで送る
 *
 * 公開 API に録画予約・番組表取得の機能はないため、scheduleRecording は実装しない。
 * 代わりに 'guide'（テレビの番組表を開く）と 'rec'（いまの番組を録画）キーを使う。
 *
 * 参考: https://pro-bravia.sony.net/develop/integrate/rest-api/spec/
 */

/** アプリのキー → BRAVIA のリモコンボタン名（getRemoteControllerInfo の name）。先頭から順に探す */
export const KEY_NAMES: Record<RemoteKey, string[]> = {
  power: ['TvPower', 'Power'],
  volumeUp: ['VolumeUp'],
  volumeDown: ['VolumeDown'],
  mute: ['Mute'],
  channelUp: ['ChannelUp'],
  channelDown: ['ChannelDown'],
  up: ['Up'],
  down: ['Down'],
  left: ['Left'],
  right: ['Right'],
  ok: ['Confirm', 'DpadCenter'],
  back: ['Return', 'Back'],
  home: ['Home'],
  input: ['Input', 'TvInput'],
  red: ['Red'],
  green: ['Green'],
  blue: ['Blue'],
  yellow: ['Yellow'],
  guide: ['EPG', 'GGuide', 'Guide'],
  rec: ['Rec'],
  num1: ['Num1'],
  num2: ['Num2'],
  num3: ['Num3'],
  num4: ['Num4'],
  num5: ['Num5'],
  num6: ['Num6'],
  num7: ['Num7'],
  num8: ['Num8'],
  num9: ['Num9'],
  num10: ['Num10', 'Num0'],
  num11: ['Num11'],
  num12: ['Num12'],
};

/**
 * テレビのアプリ一覧（getApplicationList の title）から探すための名前。
 * 「YouTube Kids」「YouTube Music」などを避けるため、YouTube は完全一致を優先する。
 */
const APP_TITLES: Record<TvApp, { exact: RegExp[]; partial: RegExp[] }> = {
  youtube: { exact: [/^youtube$/i], partial: [/^youtube(?!.*(kids|music|キッズ|ミュージック))/i] },
  primeVideo: {
    exact: [/^prime video$/i, /^プライム・?ビデオ$/],
    partial: [/prime video/i, /プライム・?ビデオ/, /amazon prime/i],
  },
};

/** アプリ一覧から目的のアプリを探す（見つからなければ undefined） */
export function findApp<T extends { title: string }>(apps: T[], app: TvApp): T | undefined {
  const { exact, partial } = APP_TITLES[app];
  for (const patterns of [exact, partial]) {
    const hit = apps.find((a) => patterns.some((p) => p.test(a.title.trim())));
    if (hit) return hit;
  }
  return undefined;
}

const TIMEOUT_MS = 5000;
/** 自動検出で1台あたり待つ時間 */
const PROBE_TIMEOUT_MS = 1500;
/** 登録（actRegister）を待つ時間。iOS では未登録時に応答が返らないため、短めにして待ち時間を減らす */
const REGISTER_TIMEOUT_MS = 3000;

type InterfaceInfo = { productCategory?: string; productName?: string; modelName?: string };

/** 機種情報を取得（認証不要の API）。BRAVIA でなければ null */
async function getInterfaceInfo(host: string, timeoutMs: number): Promise<InterfaceInfo | null> {
  try {
    const res = await fetchWithTimeout(
      `http://${host}/sony/system`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method: 'getInterfaceInformation', id: 1, params: [], version: '1.0' }),
      },
      timeoutMs,
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: [InterfaceInfo] };
    return json.result?.[0] ?? null;
  } catch {
    return null;
  }
}

/** 自動検出用: この IP が BRAVIA なら機種情報を返す */
export async function probeBravia(host: string): Promise<FoundTv | null> {
  const info = await getInterfaceInfo(host, PROBE_TIMEOUT_MS);
  if (!info || info.productCategory !== 'tv') return null;
  return { host, driver: 'bravia', maker: 'ソニー', model: info.modelName || info.productName };
}

type RpcError = { error: [number, string] };
type RpcOk<T> = { result: T };

export type BraviaAuth = { kind: 'psk'; psk: string } | { kind: 'pin'; clientId: string };

/** 番号を申し込んだ時刻（テレビと clientId ごと）。二重の申し込みを防ぐため、画面をまたいで共有する */
const pinRequestedAt = new Map<string, number>();
const PIN_VISIBLE_MS = 60_000;

/** テレビの「登録済み機器」一覧に表示される名前 */
const NICKNAME = 'TVリモコン (スマホ)';

/**
 * このアプリをテレビに登録する（accessControl/actRegister）。
 * - pin なし: 未登録ならテレビ画面に PIN が表示され 401。登録済みなら 200 で新しいクッキー
 * - pin あり: PIN が正しければ 200 で登録完了＋クッキー
 */
async function actRegister(host: string, clientId: string, pin?: string, cookie?: string) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (pin) headers.Authorization = `Basic ${btoa(`:${pin}`)}`;
  if (cookie) headers.Cookie = `auth=${cookie}`;
  let res: Response;
  try {
    res = await fetchWithTimeout(
      `http://${host}/sony/accessControl`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          method: 'actRegister',
          id: 8,
          version: '1.0',
          params: [
            { clientid: clientId, nickname: NICKNAME, level: 'private' },
            [{ value: 'yes', function: 'WOL' }],
          ],
        }),
      },
      REGISTER_TIMEOUT_MS,
    );
  } catch (e) {
    logNetError('actRegister', e);
    // iOS（少なくとも Expo Go）では、テレビの 401 + WWW-Authenticate: Basic を受け取ると
    // 通信が止まったまま応答が返らない（2026-12 実機 KJ-49X8500C で確認。テレビには PIN が出ている）。
    // テレビ自体は応答している（認証不要の API が通る）なら、401 が返ったものとして扱う。
    if (e instanceof FetchTimeoutError && (await getInterfaceInfo(host, PROBE_TIMEOUT_MS))) {
      return { status: 401, ok: false, rpcError: undefined, cookie: undefined };
    }
    throw unreachableError();
  }
  // クッキーは RN のネイティブ側にも保存されるが、読めた場合は明示的にも送る
  const newCookie = res.headers.get('set-cookie')?.match(/auth=([A-Za-z0-9]+)/)?.[1];
  let rpcError: number | undefined;
  if (res.ok) {
    const json = (await res.json().catch(() => ({}))) as Partial<RpcError>;
    rpcError = json.error?.[0];
  }
  return { status: res.status, ok: res.ok && rpcError === undefined, rpcError, cookie: newCookie };
}

export class BraviaDriver implements TvDriver {
  private codes = new Map<string, string>();
  private connected = false;
  private irccPath = '/sony/ircc';
  private cookie?: string;
  /** 登録（またはクッキー更新）した直後か。直後の connect で actRegister を重ねて送らないため */
  private justPaired = false;

  constructor(
    private readonly host: string,
    private readonly auth: BraviaAuth,
    private model?: string,
  ) {}

  get name() {
    return `ソニー ${this.model ?? 'BRAVIA'}（${this.host}）`;
  }

  /** 接続後にわかった機種名（設定に保存する用） */
  get modelName() {
    return this.model;
  }

  async identify() {
    if (!this.host) throw new TvError('テレビのIPアドレスが設定されていません。「設定」タブで入力してください。');
    const info = await getInterfaceInfo(this.host, TIMEOUT_MS);
    if (!info) throw unreachableError();
    if (info.modelName) this.model = info.modelName;
    return { model: this.model };
  }

  async connect() {
    if (!this.host) throw new TvError('テレビのIPアドレスが設定されていません。「設定」タブで入力してください。');
    const info = await getInterfaceInfo(this.host, TIMEOUT_MS);
    if (info?.modelName) this.model = info.modelName;
    // ボタン名と IRCC コードの対応表をテレビから取得（認証不要の API）
    const res = await this.rpc<[unknown, { name: string; value: string }[]]>(
      'system',
      'getRemoteControllerInfo',
    );
    this.codes = new Map((res[1] ?? []).map((c) => [c.name, c.value]));
    const auth = await this.checkAuth();
    if (auth === 'denied') throw this.authError();
    // 有効なうちにクッキーを延長する。認証が通っているときだけ送るので、テレビに番号は出ない
    if (auth === 'ok' && this.auth.kind === 'pin' && !this.justPaired) await this.renewCookie();
    this.justPaired = false;
    this.connected = true;
  }

  async disconnect() {
    this.connected = false;
  }

  async getStatus(): Promise<TvStatus> {
    if (!this.connected) return { connected: false, powerOn: false };
    const [power] = await this.rpc<[{ status: string }]>('system', 'getPowerStatus');
    const status: TvStatus = { connected: true, powerOn: power.status === 'active' };
    if (!status.powerOn) return status;

    try {
      const [vols] = await this.rpc<[{ target: string; volume: number; mute: boolean }[]]>(
        'audio',
        'getVolumeInformation',
      );
      const speaker = vols.find((v) => v.target === 'speaker') ?? vols[0];
      if (speaker) {
        status.volume = speaker.volume;
        status.muted = speaker.mute;
      }
    } catch {
      // 音量が取れない状態（アプリ表示中など）は無視
    }
    try {
      const [playing] = await this.rpc<[{ dispNum?: string; title?: string; programTitle?: string }]>(
        'avContent',
        'getPlayingContentInfo',
      );
      status.channel = [playing.dispNum, playing.title, playing.programTitle].filter(Boolean).join(' ');
    } catch {
      // 放送以外（アプリ・HDMI 入力）を表示中はエラーになるので無視
    }
    return status;
  }

  async sendKey(key: RemoteKey) {
    if (key === 'power') {
      // トグルより確実なので、REST API で現在の状態を見てから切り替える
      const s = await this.getStatus();
      await this.rpc('system', 'setPowerStatus', [{ status: !s.powerOn }]);
      return;
    }
    const code = KEY_NAMES[key].map((n) => this.codes.get(n)).find(Boolean);
    if (!code) throw new TvError('このテレビはこのボタンに対応していません。');
    await this.sendIrcc(code);
  }

  async setChannel(num: ChannelNumber) {
    await this.sendKey(`num${num}`);
  }

  private apps?: { title: string; uri: string }[];

  /** テレビに入っているアプリの一覧（要認証。1回取得したら使い回す） */
  async getApps() {
    if (!this.apps) {
      const [list] = await this.rpc<[{ title: string; uri: string }[]]>('appControl', 'getApplicationList');
      this.apps = list ?? [];
    }
    return this.apps;
  }

  async launchApp(app: TvApp) {
    // テレビに入っているアプリの一覧から名前で探して起動（URI は機種で違うため決め打ちしない）
    const target = findApp(await this.getApps(), app);
    if (!target) {
      throw new TvError(`テレビに「${TV_APP_LABELS[app]}」アプリが見つかりません。`);
    }
    try {
      await this.rpc('appControl', 'setActiveApp', [{ uri: target.uri }]);
    } catch (e) {
      // 41402: 受け付けたが起動完了は不明 → 成功扱い
      if (e instanceof TvError && e.message.includes('41402')) return;
      if (e instanceof TvError && e.message.includes('41401')) {
        throw new TvError(`「${TV_APP_LABELS[app]}」を起動できませんでした。テレビで別の操作中でないか確認してください。`);
      }
      throw e;
    }
  }

  // ---- PIN 登録 ----

  /**
   * 認証が通るかを、テレビに番号を出さずに調べる（認証が必要な getApplicationList を使う）。
   * 待機中などで判断できないときは 'unknown'。
   */
  private async checkAuth(): Promise<'ok' | 'denied' | 'unknown'> {
    let res: Response;
    try {
      res = await fetchWithTimeout(
        `http://${this.host}/sony/appControl`,
        {
          method: 'POST',
          headers: this.headers('application/json'),
          body: JSON.stringify({ method: 'getApplicationList', id: 1, params: [], version: '1.0' }),
        },
        REGISTER_TIMEOUT_MS,
      );
    } catch (e) {
      logNetError('checkAuth', e);
      // iOS では 401 の応答が返らず時間切れになることがある（actRegister と同じ）
      if (e instanceof FetchTimeoutError && (await getInterfaceInfo(this.host, PROBE_TIMEOUT_MS))) return 'denied';
      throw unreachableError();
    }
    if (res.status === 401 || res.status === 403) return 'denied';
    const json = (await res.json().catch(() => ({}))) as { error?: [number, string]; result?: unknown };
    const code = json.error?.[0];
    if (code === 401 || code === 403) return 'denied';
    return json.result ? 'ok' : 'unknown';
  }

  /** クッキーの期限を延ばす。失敗しても今のクッキーは使えるので無視する */
  private async renewCookie() {
    if (this.auth.kind !== 'pin') return;
    const r = await actRegister(this.host, this.auth.clientId, undefined, this.cookie).catch(() => null);
    if (r?.ok) this.cookie = r.cookie ?? this.cookie;
  }

  /**
   * 登録を申し込み、テレビに番号を出す。
   * 番号の表示中にもう一度申し込むとテレビが「登録はキャンセルされました」と取り消すため、
   * 直前に申し込んでいれば送り直さない（renew: true で出し直し）。
   */
  async startPairing({ renew = false } = {}): Promise<PairingStart> {
    if (this.auth.kind !== 'pin') return 'alreadyPaired';
    const key = `${this.host}|${this.auth.clientId}`;
    if (!renew && Date.now() - (pinRequestedAt.get(key) ?? 0) < PIN_VISIBLE_MS) return 'pinShown';
    pinRequestedAt.set(key, Date.now());
    let r: Awaited<ReturnType<typeof actRegister>>;
    try {
      r = await actRegister(this.host, this.auth.clientId, undefined, this.cookie);
    } catch (e) {
      pinRequestedAt.delete(key);
      throw e;
    }
    if (r.status === 401 || r.rpcError === 401) return 'pinShown';
    pinRequestedAt.delete(key);
    if (r.ok) {
      this.cookie = r.cookie ?? this.cookie;
      this.justPaired = true;
      return 'alreadyPaired';
    }
    throw pairingError(r.rpcError);
  }

  async completePairing(pin: string) {
    if (this.auth.kind !== 'pin') return;
    const clean = pin.replace(/\D/g, '');
    if (clean.length !== 4) throw new TvError('テレビに表示された4桁の番号を入力してください。');
    const r = await actRegister(this.host, this.auth.clientId, clean);
    if (r.ok) {
      this.cookie = r.cookie;
      this.justPaired = true;
      pinRequestedAt.delete(`${this.host}|${this.auth.clientId}`);
      return;
    }
    if (r.status === 401 || r.rpcError === 401) {
      throw new WrongPinError('番号が違うか、時間切れです。');
    }
    throw pairingError(r.rpcError);
  }

  // ---- 通信 ----

  private headers(contentType: string): Record<string, string> {
    const h: Record<string, string> = { 'Content-Type': contentType };
    if (this.auth.kind === 'psk' && this.auth.psk) h['X-Auth-PSK'] = this.auth.psk;
    if (this.auth.kind === 'pin' && this.cookie) h.Cookie = `auth=${this.cookie}`;
    return h;
  }

  private async rpc<T = unknown>(
    service: string,
    method: string,
    params: unknown[] = [],
    version = '1.0',
  ): Promise<T> {
    const res = await this.request(`/sony/${service}`, {
      method: 'POST',
      headers: this.headers('application/json'),
      body: JSON.stringify({ method, id: 1, params, version }),
    });
    const json = (await res.json()) as RpcOk<T> | RpcError;
    if ('error' in json) {
      const [code, msg] = json.error;
      if (code === 403 || code === 401) throw this.authError();
      throw new TvError(`テレビがエラーを返しました（${code}: ${msg}）`);
    }
    return json.result;
  }

  private async sendIrcc(code: string) {
    const body =
      '<?xml version="1.0"?>' +
      '<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/">' +
      '<s:Body><u:X_SendIRCC xmlns:u="urn:schemas-sony-com:service:IRCC:1">' +
      `<IRCCCode>${code}</IRCCCode>` +
      '</u:X_SendIRCC></s:Body></s:Envelope>';
    const init = {
      method: 'POST',
      headers: {
        ...this.headers('text/xml; charset=UTF-8'),
        SOAPACTION: '"urn:schemas-sony-com:service:IRCC:1#X_SendIRCC"',
      },
      body,
    };
    let res = await this.request(this.irccPath, init, true);
    if (res.status === 404 && this.irccPath === '/sony/ircc') {
      // 古い機種は大文字のパス
      this.irccPath = '/sony/IRCC';
      res = await this.request(this.irccPath, init, true);
    }
    if (res.status === 403 || res.status === 401) throw this.authError();
    if (!res.ok) throw new TvError(`ボタンを送れませんでした（HTTP ${res.status}）`);
  }

  private async request(path: string, init: RequestInit, allowErrorStatus = false): Promise<Response> {
    try {
      const res = await fetchWithTimeout(`http://${this.host}${path}`, init, TIMEOUT_MS);
      if (!allowErrorStatus && (res.status === 403 || res.status === 401)) throw this.authError();
      if (!allowErrorStatus && !res.ok) throw new TvError(`テレビとの通信に失敗しました（HTTP ${res.status}）`);
      return res;
    } catch (e) {
      if (e instanceof TvError) throw e;
      logNetError(path, e);
      throw unreachableError();
    }
  }

  private authError() {
    return this.auth.kind === 'pin'
      ? new NeedsPairingError('テレビへの登録が切れています。「設定」タブで登録し直してください。')
      : new TvError('事前共有キーが違うか、テレビ側でIPコントロールが有効になっていません。');
  }
}

/** 通信失敗の元の理由を開発中だけログに出す（画面には分かりやすい文言だけを出すため） */
function logNetError(where: string, e: unknown) {
  if (typeof __DEV__ !== 'undefined' && __DEV__) console.warn(`[BRAVIA] ${where} の通信に失敗:`, e);
}

const unreachableError = () =>
  new TvError(
    'テレビに接続できません。IPアドレス、テレビの電源（待機中でも可）、スマホとテレビが同じWi-Fiにあるかを確認してください。',
  );

/** 40005: 画面がオフ（番号を表示できない） */
const pairingError = (code?: number) =>
  code === 40005
    ? new TvError('テレビの画面がついていないため番号を表示できません。テレビの電源を入れてから、もう一度お試しください。')
    : remoteControlOffError();

const remoteControlOffError = () =>
  new TvError(
    'テレビに登録できませんでした。テレビの設定で［モバイル機器設定］の［リモートコントロール機能］がオンになっているか確認してください。',
  );
