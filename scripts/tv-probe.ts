/// <reference types="node" />
/**
 * 家のパソコンから実機のテレビ（BRAVIA）を調べる開発用ツール。
 * パソコンとテレビが同じ Wi-Fi / LAN にあるときに使う（Codespaces からは届かない）。
 *
 *   npm run tv:probe                    同じネットワークのテレビを探す
 *   npm run tv:probe -- 192.168.1.20    機種名・ボタン一覧を調べ、アプリのボタン対応表と照合
 *   npm run tv:probe -- 192.168.1.20 --pair        PIN 登録を試す（テレビ画面の番号を入力）
 *   npm run tv:probe -- 192.168.1.20 --pair --key mute   登録後にボタンを送る（mute は2回送って元に戻す）
 *   npm run tv:probe -- 192.168.1.20 --pair --app youtube  登録後にアプリを起動（youtube / primeVideo）
 *
 * PIN 登録に使う識別子は ~/.tv-remote-probe-clientid に保存（アプリとは別の機器として登録される）。
 */
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { scanHosts, subnetHosts } from '@/discovery/scan';
import { BraviaDriver, findApp, KEY_NAMES } from '@/drivers/BraviaDriver';
import type { RemoteKey, TvApp } from '@/drivers/TvDriver';
import { NeedsPairingError } from '@/drivers/TvDriver';

const args = process.argv.slice(2);
const host = args.find((a) => !a.startsWith('--'));
const keyIdx = args.indexOf('--key');
const keyToSend = keyIdx >= 0 ? (args[keyIdx + 1] as RemoteKey) : undefined;
const appIdx = args.indexOf('--app');
const appToLaunch = appIdx >= 0 ? (args[appIdx + 1] as TvApp) : undefined;

async function rpc(h: string, service: string, method: string) {
  const res = await fetch(`http://${h}/sony/${service}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ method, id: 1, params: [], version: '1.0' }),
    signal: AbortSignal.timeout(5000),
  });
  return { status: res.status, json: (await res.json().catch(() => null)) as any };
}

async function discover() {
  const ips = Object.values(networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i!.address);
  if (ips.length === 0) {
    console.log('このパソコンの IPv4 アドレスが見つかりません。');
    return;
  }
  for (const ip of ips) {
    console.log(`${ip} と同じネットワーク（/24）を探しています…`);
    const found = await scanHosts(subnetHosts(ip), {
      onProgress: (d, t) => d % 50 === 0 && process.stdout.write(`  ${d}/${t}\n`),
    });
    if (found.length === 0) console.log('  見つかりませんでした');
    for (const tv of found) console.log(`  ✓ ${tv.maker} ${tv.model ?? ''}  ${tv.host}`);
  }
  console.log('\n詳しく調べるには: npm run tv:probe -- <IPアドレス>');
}

async function inspect(h: string) {
  console.log(`\n== ${h} ==`);
  const info = await rpc(h, 'system', 'getInterfaceInformation').catch((e) => ({ status: 0, json: String(e) }));
  console.log('getInterfaceInformation:', info.status, JSON.stringify(info.json));

  const rc = await rpc(h, 'system', 'getRemoteControllerInfo').catch((e) => ({ status: 0, json: String(e) }));
  const codes: { name: string }[] = rc.json?.result?.[1] ?? [];
  console.log(`getRemoteControllerInfo: ${rc.status}、ボタン ${codes.length} 個`);
  if (codes.length) {
    const names = new Set(codes.map((c) => c.name));
    console.log('  テレビのボタン名:', [...names].join(', '));
    const missing = (Object.entries(KEY_NAMES) as [RemoteKey, string[]][])
      .filter(([k, cands]) => k !== 'power' && !cands.some((c) => names.has(c)))
      .map(([k, cands]) => `${k}（候補: ${cands.join('/')}）`);
    console.log(
      missing.length
        ? `  ⚠ アプリのボタンでテレビに見つからないもの: ${missing.join(', ')}\n    → src/drivers/BraviaDriver.ts の KEY_NAMES に上のボタン名から追加する`
        : '  ✓ アプリのボタンはすべてテレビにあります',
    );
  }
}

function probeClientId() {
  const f = join(homedir(), '.tv-remote-probe-clientid');
  if (existsSync(f)) return readFileSync(f, 'utf8').trim();
  const id = `tvremote:probe-${randomUUID()}`;
  writeFileSync(f, id, { mode: 0o600 });
  return id;
}

async function pair(h: string) {
  console.log('\n== PIN 登録 ==');
  const tv = new BraviaDriver(h, { kind: 'pin', clientId: probeClientId() });
  try {
    await tv.connect();
    console.log('すでに登録済みです（PIN なしで接続できました）');
  } catch (e) {
    if (!(e instanceof NeedsPairingError)) throw e;
    const started = await tv.startPairing();
    if (started === 'pinShown') {
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const pin = await rl.question('テレビ画面に表示された4桁の番号: ');
      rl.close();
      await tv.completePairing(pin);
      console.log('登録しました');
    }
    await tv.connect();
  }
  console.log('状態:', JSON.stringify(await tv.getStatus()));
  const apps = await tv.getApps();
  console.log(`アプリ ${apps.length} 個:`, apps.map((a) => a.title).join(', '));
  for (const app of ['youtube', 'primeVideo'] as TvApp[]) {
    const hit = findApp(apps, app);
    console.log(hit ? `  ✓ ${app} → 「${hit.title}」` : `  ⚠ ${app} が見つかりません → APP_TITLES に名前を追加`);
  }
  if (appToLaunch) {
    await tv.launchApp(appToLaunch);
    console.log(`アプリ ${appToLaunch} を起動しました`);
  }
  if (keyToSend) {
    await tv.sendKey(keyToSend);
    console.log(`ボタン ${keyToSend} を送りました`);
    if (keyToSend === 'mute') {
      await new Promise((r) => setTimeout(r, 1500));
      await tv.sendKey('mute');
      console.log('もう一度 mute を送って元に戻しました');
    }
  }
}

(async () => {
  try {
    if (!host) return await discover();
    await inspect(host);
    if (args.includes('--pair')) await pair(host);
  } catch (e) {
    console.error('エラー:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  }
})();
