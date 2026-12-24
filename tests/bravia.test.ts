/// <reference types="node" />
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { type FakeBravia, startFakeBravia } from '../dev/fake-bravia.mjs';
import { BraviaDriver } from '@/drivers/BraviaDriver';
import { NeedsPairingError, type TvDriver, WrongPinError } from '@/drivers/TvDriver';

let tv: FakeBravia;
before(async () => {
  tv = await startFakeBravia();
});
after(() => tv.close());

describe('事前共有キー', () => {
  it('キーが違うとエラー', async () => {
    const d = new BraviaDriver(tv.host, { kind: 'psk', psk: 'wrong' });
    await assert.rejects(d.connect(), /事前共有キー/);
  });

  it('つながらない IP はわかりやすいエラー', async () => {
    const d = new BraviaDriver('127.0.0.1:9', { kind: 'psk', psk: '1234' });
    await assert.rejects(d.connect(), /接続できません/);
  });

  it('電源・音量・状態・ボタン', async () => {
    const d = new BraviaDriver(tv.host, { kind: 'psk', psk: '1234' });
    await d.connect();
    assert.equal(d.modelName, 'KJ-55X85K');
    assert.equal(d.name, `ソニー KJ-55X85K（${tv.host}）`);

    let s = await d.getStatus();
    assert.equal(s.powerOn, false);
    await d.sendKey('power');
    s = await d.getStatus();
    assert.equal(s.powerOn, true);
    assert.equal(s.channel, '011 テストTV 夕方のニュース');

    const before = s.volume ?? 0;
    await d.sendKey('volumeUp');
    assert.equal((await d.getStatus()).volume, before + 1);

    await d.sendKey('ok');
    await d.setChannel(12);
    await d.sendKey('guide');
    await d.sendKey('rec');
    assert.deepEqual(tv.state.keys.slice(-4), ['Confirm', 'Num12', 'EPG', 'Rec']);
  });

  it('テレビにないボタンはエラー', async () => {
    const d = new BraviaDriver(tv.host, { kind: 'psk', psk: '1234' });
    await d.connect();
    await assert.rejects(d.sendKey('yellow'), /対応していません/);
  });

  it('アプリからの録画予約は非対応（API にないため）', () => {
    const d: TvDriver = new BraviaDriver(tv.host, { kind: 'psk', psk: '1234' });
    assert.equal(d.scheduleRecording, undefined);
  });
});

describe('PIN 登録', () => {
  const id = `tvremote:test-${Date.now()}`;

  it('登録前の確認（identify）ではテレビに番号を出さない', async () => {
    const d = new BraviaDriver(tv.host, { kind: 'pin', clientId: `tvremote:identify-${Date.now()}` });
    assert.deepEqual(await d.identify(), { model: 'KJ-55X85K' });
    assert.equal(tv.state.pinShownFor, null);
    await assert.rejects(new BraviaDriver('127.0.0.1:9', { kind: 'pin', clientId: 'x' }).identify(), /接続できません/);
  });

  it('未登録なら NeedsPairingError（機種名は取れている）', async () => {
    const d = new BraviaDriver(tv.host, { kind: 'pin', clientId: id });
    await assert.rejects(d.connect(), NeedsPairingError);
    assert.equal(d.modelName, 'KJ-55X85K');
  });

  it('番号違い → WrongPinError、正しい番号で登録', async () => {
    const d = new BraviaDriver(tv.host, { kind: 'pin', clientId: id });
    assert.equal(await d.startPairing(), 'pinShown');
    await assert.rejects(d.completePairing('12'), /4桁/);
    await assert.rejects(d.completePairing('0000'), WrongPinError);
    await d.completePairing('4321');
    await d.connect();
    assert.equal((await d.getStatus()).connected, true);
    await d.sendKey('volumeUp');
  });

  it('登録済みの識別子で申し込むと取り消されるが、新しい識別子なら登録できる', async () => {
    const before = tv.state.cancelled;
    const old = new BraviaDriver(tv.host, { kind: 'pin', clientId: id });
    await assert.rejects(old.connect(), NeedsPairingError);
    await old.startPairing();
    assert.equal(tv.state.cancelled, before + 1);
    assert.equal(tv.state.pinShownFor, null);

    const d = new BraviaDriver(tv.host, { kind: 'pin', clientId: `${id}-new` });
    assert.equal(await d.startPairing(), 'pinShown');
    assert.equal(tv.state.cancelled, before + 1);
    await d.completePairing('4321');
    await d.connect();
    assert.equal((await d.getStatus()).connected, true);
    tv.state.cancelled = 0;
  });

  it('アプリ再起動後は、端末に残ったクッキーで再接続して期限を延ばす', async () => {
    // iOS はクッキーを自動で保存・送信する。Node の fetch にはないので再現する
    const real = globalThis.fetch;
    const jar = [...tv.state.cookies].at(-1);
    globalThis.fetch = (url, init) =>
      real(url, { ...init, headers: { Cookie: `auth=${jar}`, ...(init?.headers as Record<string, string>) } });
    try {
      const count = tv.state.cookies.size;
      const d = new BraviaDriver(tv.host, { kind: 'pin', clientId: id });
      await d.connect();
      assert.equal(tv.state.cookies.size, count + 1);
      assert.equal(tv.state.pinShownFor, null);
    } finally {
      globalThis.fetch = real;
    }
  });

  it('登録が切れていても、番号の申し込みは1回だけ（テレビに取り消されない）', async () => {
    const auth = { kind: 'pin', clientId: `tvremote:expired-${Date.now()}` } as const;
    // 起動時のリモコン画面 → 設定画面の接続テスト → 確認画面の「はい」（それぞれ別のタイミング）
    await assert.rejects(new BraviaDriver(tv.host, auth).connect(), NeedsPairingError);
    const d = new BraviaDriver(tv.host, auth);
    await assert.rejects(d.connect(), NeedsPairingError);
    assert.equal(tv.state.pinShownFor, null, '「はい」の前に番号を出さない');
    assert.equal(await d.startPairing(), 'pinShown');
    // ボタンの押し直しや別画面からの申し込みが重なっても送らない
    assert.equal(await new BraviaDriver(tv.host, auth).startPairing(), 'pinShown');
    assert.equal(tv.state.cancelled, 0);
    await d.completePairing('4321');
    await d.connect();
    assert.equal((await d.getStatus()).connected, true);
    assert.equal(tv.state.cancelled, 0);
  });

  it('別のスマホは別に登録が必要', async () => {
    const d = new BraviaDriver(tv.host, { kind: 'pin', clientId: 'tvremote:other' });
    await assert.rejects(d.connect(), NeedsPairingError);
  });
});

describe('PIN 登録（iOS: 401 の応答が返らない場合）', () => {
  let ios: FakeBravia;
  before(async () => {
    ios = await startFakeBravia({ hang401: true });
  });
  after(() => ios.close());
  const id = `tvremote:ios-${Date.now()}`;

  it('時間切れでも PIN 表示・番号違いとして扱い、正しい番号で登録できる', async () => {
    const d = new BraviaDriver(ios.host, { kind: 'pin', clientId: id });
    await assert.rejects(d.connect(), NeedsPairingError);
    assert.equal(await d.startPairing(), 'pinShown');
    await assert.rejects(d.completePairing('0000'), WrongPinError);
    await d.completePairing('4321');
    await d.connect();
    assert.equal((await d.getStatus()).connected, true);
  });

  it('テレビ自体に届かないときは「接続できません」のまま', async () => {
    const d = new BraviaDriver('127.0.0.1:9', { kind: 'pin', clientId: id });
    await assert.rejects(d.connect(), /接続できません/);
  });
});
