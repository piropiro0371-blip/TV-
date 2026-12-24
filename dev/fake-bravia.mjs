// テスト用の「仮の BRAVIA」。実機がなくてもドライバー・自動検出・PIN 登録を試せる。
//
// 使い方:
//   node dev/fake-bravia.mjs            → http://127.0.0.1:8765 で起動（ブラウザからも呼べるよう CORS 許可）
//   LENIENT=1 node dev/fake-bravia.mjs  → ブラウザ試験用（ブラウザはクッキーを読めないため、登録済みなら許可）
//   テストからは startFakeBravia() を import して使う
//
// 実機の仕様（調査結果）に合わせている点:
//   - /sony/system getInterfaceInformation / getRemoteControllerInfo は認証不要
//   - 事前共有キーは X-Auth-PSK ヘッダー
//   - /sony/accessControl actRegister: 未登録なら画面に PIN を出して 401、
//     Authorization: Basic base64(":PIN") で登録 → Set-Cookie auth=...、
//     登録済みの clientid ＋ 有効なクッキーなら PIN なしで新しいクッキー
//     （登録済みでクッキーがない・切れていると、番号が一瞬出てすぐ取り消される）
//   - /sony/ircc は SOAP（X_SendIRCC）
//   - /sony/appControl getApplicationList（要認証）/ setActiveApp {uri}
// 実機と違う可能性がある点: エラー時の HTTP ステータス、［遠隔操作］オフ時の応答
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const CODES = [
  ['TvPower', 'AAAAAQAAAAEAAAAVAw=='],
  ['VolumeUp', 'AAAAAQAAAAEAAAASAw=='],
  ['VolumeDown', 'AAAAAQAAAAEAAAATAw=='],
  ['Mute', 'AAAAAQAAAAEAAAAUAw=='],
  ['Confirm', 'AAAAAQAAAAEAAABlAw=='],
  ['Num1', 'AAAAAQAAAAEAAAAAAw=='],
  ['Num12', 'AAAAAQAAAAEAAAALAw=='],
  ['EPG', 'AAAAAgAAAKQAAABbAw=='],
  ['Rec', 'AAAAAgAAAJcAAAAgAw=='],
].map(([name, value]) => ({ name, value }));

const DEFAULT_APPS = [
  { title: 'YouTube Kids', uri: 'com.sony.dtv.com.google.android.apps.youtube.kids.ShellActivity' },
  { title: 'YouTube', uri: 'com.sony.dtv.com.google.android.youtube.tv.ShellActivity' },
  { title: 'Prime Video', uri: 'com.sony.dtv.com.amazon.amazonvideo.livingroom.StartupActivity' },
  { title: 'Netflix', uri: 'com.sony.dtv.com.netflix.ninja.MainActivity' },
];

/**
 * @param {{ port?: number, psk?: string, pin?: string, lenient?: boolean, model?: string, cors?: boolean, hang401?: boolean, apps?: {title: string, uri: string}[] }} [opts]
 *   hang401: actRegister の 401 を返さず黙る（iOS で 401 の応答が受け取れない状態の再現）
 */
export function startFakeBravia(opts = {}) {
  const {
    port = 0,
    psk = '1234',
    pin = '4321',
    lenient = false,
    model = 'KJ-55X85K',
    cors = false,
    hang401 = false,
    apps = DEFAULT_APPS,
  } = opts;
  const state = {
    power: false,
    volume: 15,
    mute: false,
    registered: new Set(),
    cookies: new Set(),
    pinShownFor: null,
    /** 番号の表示中に次の申し込みが来て「登録はキャンセルされました」になった回数 */
    cancelled: 0,
    /** 受け取ったボタン名の履歴 */
    keys: [],
    /** 起動したアプリの URI */
    activeApp: null,
  };
  const newCookie = () => {
    const c = 'tok' + Math.random().toString(36).slice(2);
    state.cookies.add(c);
    return c;
  };

  const server = http.createServer((req, res) => {
    if (cors) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Headers', '*');
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        return res.end();
      }
    }
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const cookie = (req.headers.cookie || '').match(/auth=([A-Za-z0-9]+)/)?.[1];
      const authed =
        req.headers['x-auth-psk'] === psk ||
        (cookie && state.cookies.has(cookie)) ||
        (lenient && state.registered.size > 0);

      if (req.url === '/sony/ircc') {
        if (!authed) {
          res.writeHead(403);
          return res.end();
        }
        const code = body.match(/<IRCCCode>(.*)<\/IRCCCode>/)?.[1];
        const name = CODES.find((c) => c.value === code)?.name ?? code;
        state.keys.push(name);
        if (name === 'VolumeUp') state.volume++;
        if (name === 'VolumeDown') state.volume--;
        res.writeHead(200);
        return res.end('<ok/>');
      }

      let rpc = {};
      try {
        rpc = JSON.parse(body || '{}');
      } catch {}
      const { method, params } = rpc;
      const send = (o, headers = {}) => {
        res.writeHead(200, { 'Content-Type': 'application/json', ...headers });
        res.end(JSON.stringify({ ...o, id: rpc.id ?? 1 }));
      };

      if (req.url === '/sony/accessControl' && method === 'actRegister') {
        const id = params?.[0]?.clientid;
        const basic = (req.headers.authorization || '').replace('Basic ', '');
        const given = basic ? Buffer.from(basic, 'base64').toString().replace(/^:/, '') : null;
        const setCookie = () => ({ 'Set-Cookie': `auth=${newCookie()}; Path=/sony/; Max-Age=1209600` });
        if (given !== null) {
          if (state.pinShownFor === id && given === pin) {
            state.registered.add(id);
            state.pinShownFor = null;
            return send({ result: [] }, setCookie());
          }
          if (hang401) return;
          res.writeHead(401);
          return res.end();
        }
        if (state.registered.has(id)) {
          if (cookie && state.cookies.has(cookie)) return send({ result: [] }, setCookie());
          // 登録済みの識別子でもクッキーがなければ、番号が一瞬出てすぐ取り消される（実機 KJ-49X8500C）
          state.cancelled++;
          state.pinShownFor = null;
          if (hang401) return;
          res.writeHead(401);
          return res.end();
        }
        if (state.pinShownFor) {
          // 番号の表示中にもう一度申し込まれると、テレビは登録を取り消す
          state.pinShownFor = null;
          state.cancelled++;
        } else {
          state.pinShownFor = id; // テレビ画面に PIN が出た状態
        }
        if (hang401) return;
        res.writeHead(401);
        return res.end();
      }

      if (method === 'getInterfaceInformation') {
        return send({
          result: [{ productCategory: 'tv', productName: 'BRAVIA', modelName: model, serverName: '', interfaceVersion: '6.2.0' }],
        });
      }
      if (method === 'getRemoteControllerInfo') {
        return send({ result: [{ bundled: true, type: 'IR_REMOTE_BUNDLE_TYPE_AEP_N' }, CODES] });
      }
      if (!authed) return send({ error: [403, 'Forbidden'] });
      if (method === 'getPowerStatus') return send({ result: [{ status: state.power ? 'active' : 'standby' }] });
      if (method === 'setPowerStatus') {
        state.power = params[0].status;
        return send({ result: [] });
      }
      if (method === 'getVolumeInformation') {
        return send({
          result: [[{ target: 'speaker', volume: state.volume, mute: state.mute, maxVolume: 100, minVolume: 0 }]],
        });
      }
      if (method === 'getApplicationList') return send({ result: [apps] });
      if (method === 'setActiveApp') {
        const uri = params?.[0]?.uri;
        if (!apps.some((a) => a.uri === uri)) return send({ error: [41401, 'Failed to launch'] });
        state.activeApp = uri;
        state.power = true;
        return send({ result: [] });
      }
      if (method === 'getPlayingContentInfo') {
        return send({ result: [{ dispNum: '011', title: 'テストTV', programTitle: '夕方のニュース' }] });
      }
      send({ error: [12, 'No Such Method'] });
    });
  });

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      const { port: actual } = server.address();
      resolve({
        host: `127.0.0.1:${actual}`,
        state,
        close: () => new Promise((r) => {
          server.close(r);
          server.closeAllConnections();
        }),
      });
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  startFakeBravia({ port: 8765, cors: true, lenient: process.env.LENIENT === '1' }).then((tv) =>
    console.log(`仮の BRAVIA: http://${tv.host}（事前共有キー 1234 / PIN 4321）`),
  );
}
