// 「スマホで開く」ページ（Codespace のポート 8082）。
// 開発サーバーのログからトンネルの URL を読み取り、Expo Go で開くリンクを表示する。
// スマホで Codespace を見ていると QR コードは読めないので、タップで開けるリンクにしている。
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.STATUS_PORT ?? 8082);
const LOG = process.env.EXPO_LOG ?? '/tmp/expo-dev.log';
const GITLOG = process.env.GIT_LOG ?? '/tmp/git-pull.log';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const read = (f) => {
  try {
    return readFileSync(f, 'utf8');
  } catch {
    return '';
  }
};
// eslint-disable-next-line no-control-regex
const stripAnsi = (s) => s.replace(/\u001b\[[0-9;]*m/g, '');
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const isLocalHost = (h) => /^(localhost|127\.|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(h);

/**
 * ログと、開発サーバーが Expo Go に渡す情報（manifest の hostUri）から状態を読み取る。
 * トンネルが有効なら hostUri がトンネルの外部アドレスになるので、それを Expo Go のリンクにする。
 */
export function readStatus(logText, hostUri) {
  const log = stripAnsi(logText);
  const m = log.match(/Waiting on (https?:\/\/\S+)/);
  const serverUrl = m?.[1];
  let expoGoUrl;
  if (hostUri && !isLocalHost(hostUri)) {
    expoGoUrl = `exp://${hostUri}`;
  } else if (serverUrl) {
    const host = serverUrl.replace(/^https?:\/\//, '');
    if (!isLocalHost(host)) expoGoUrl = serverUrl.replace(/^http/, 'exp');
  }
  const failed = /Tunnel connection has been closed|CommandError|ngrok tunnel took too long/.test(log);
  return { serverUrl, expoGoUrl, failed, ready: !!serverUrl, tail: log.split('\n').slice(-15).join('\n') };
}

/** 開発サーバーの manifest から hostUri を取る（起動前・失敗時は undefined） */
async function fetchHostUri() {
  try {
    const res = await fetch('http://localhost:8081/', {
      headers: { 'expo-platform': 'ios', accept: 'application/expo+json,application/json' },
      signal: AbortSignal.timeout(3000),
    });
    const json = await res.json();
    return json?.extra?.expoClient?.hostUri;
  } catch {
    return undefined;
  }
}

function webPreviewUrl() {
  const name = process.env.CODESPACE_NAME;
  const domain = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN;
  return name && domain ? `https://${name}-8081.${domain}` : 'http://localhost:8081';
}

function page(hostUri) {
  const s = readStatus(read(LOG), hostUri);
  const git = stripAnsi(read(GITLOG)).trim();
  const refresh = s.expoGoUrl || s.failed ? '' : '<meta http-equiv="refresh" content="5">';
  let main;
  if (s.expoGoUrl) {
    main = `
      <a class="btn" href="${esc(s.expoGoUrl)}">📱 Expo Go でアプリを開く</a>
      <p class="sub">タップすると Expo Go が起動します（先に App Store / Google Play で「Expo Go」を入れてください）。</p>
      <p class="url">${esc(s.expoGoUrl)}</p>`;
  } else if (s.failed) {
    main = `<p class="warn">スマホ用のトンネルを作れませんでした。下の「再起動」を押してください。何度も失敗するときはログを確認してください。</p>`;
  } else if (s.ready) {
    main = `<p class="sub">⏳ スマホ用のトンネルを準備しています…（このページは自動で更新されます）</p>`;
  } else {
    main = `<p class="sub">⏳ 起動しています…（1〜2分。このページは自動で更新されます）</p>`;
  }
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">${refresh}
<title>TVリモコン 開発</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;padding:20px;background:#101318;color:#EEF1F5;font-family:-apple-system,system-ui,sans-serif;line-height:1.6}
  h1{font-size:20px;margin:0 0 16px}
  .card{background:#1A1F27;border-radius:14px;padding:16px;margin-bottom:14px}
  .btn{display:block;text-align:center;background:#4FA3FF;color:#101318;font-weight:700;font-size:18px;
       padding:16px;border-radius:12px;text-decoration:none}
  .btn2{display:block;text-align:center;border:1px solid #2F3845;color:#EEF1F5;padding:12px;border-radius:10px;
        text-decoration:none;margin-top:10px;background:none;width:100%;font-size:15px}
  .sub{color:#9AA4B2;font-size:14px}.warn{color:#F5D90A}
  .url{color:#9AA4B2;font-size:12px;word-break:break-all}
  pre{white-space:pre-wrap;word-break:break-all;color:#9AA4B2;font-size:11px;margin:0}
  summary{color:#9AA4B2;font-size:13px}
</style></head><body>
<h1>TVリモコン 開発サーバー</h1>
<div class="card">${main}</div>
<div class="card">
  <a class="btn2" href="${esc(webPreviewUrl())}" target="_blank">🖥 ブラウザでプレビュー（テレビ接続なし）</a>
  <form method="post" action="/restart" onsubmit="return confirm('最新コードを取り込んで再起動しますか？')">
    <button class="btn2" type="submit">🔄 最新コードを取り込んで再起動</button>
  </form>
</div>
<div class="card"><details><summary>最新コードの取り込み結果</summary><pre>${esc(git || '（まだありません）')}</pre></details>
<details><summary>サーバーのログ（最後の15行）</summary><pre>${esc(s.tail)}</pre></details></div>
</body></html>`;
}

function restart() {
  const cmd = 'pkill -f "expo start" ; sleep 1 ; bash scripts/start-dev.sh';
  spawn('bash', ['-c', cmd], { cwd: ROOT, detached: true, stdio: 'ignore' }).unref();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  http
    .createServer(async (req, res) => {
      if (req.method === 'POST' && req.url === '/restart') {
        restart();
        res.writeHead(303, { Location: '/' });
        return res.end();
      }
      const html = page(await fetchHostUri());
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(html);
    })
    .listen(PORT, () => console.log(`status page on ${PORT}`));
}
