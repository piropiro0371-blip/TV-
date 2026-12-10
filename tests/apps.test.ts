/// <reference types="node" />
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { type FakeBravia, startFakeBravia } from '../dev/fake-bravia.mjs';
import { BraviaDriver, findApp } from '@/drivers/BraviaDriver';

describe('findApp（アプリ名の照合）', () => {
  const t = (...titles: string[]) => titles.map((title) => ({ title }));

  it('YouTube Kids / Music より YouTube を選ぶ', () => {
    assert.equal(findApp(t('YouTube Kids', 'YouTube Music', 'YouTube'), 'youtube')?.title, 'YouTube');
  });

  it('YouTube がなければ Kids は選ばない', () => {
    assert.equal(findApp(t('YouTube Kids', 'YouTube Music'), 'youtube'), undefined);
  });

  it('Prime Video の表記ゆれ（日本語・Amazon Prime Video）', () => {
    assert.equal(findApp(t('プライム・ビデオ'), 'primeVideo')?.title, 'プライム・ビデオ');
    assert.equal(findApp(t('Amazon Prime Video'), 'primeVideo')?.title, 'Amazon Prime Video');
  });
});

describe('BRAVIA でアプリ起動', () => {
  let tv: FakeBravia;
  before(async () => {
    tv = await startFakeBravia();
  });
  after(() => tv.close());

  it('YouTube と Prime Video を起動できる', async () => {
    const d = new BraviaDriver(tv.host, { kind: 'psk', psk: '1234' });
    await d.connect();
    await d.launchApp('youtube');
    assert.equal(tv.state.activeApp, 'com.sony.dtv.com.google.android.youtube.tv.ShellActivity');
    await d.launchApp('primeVideo');
    assert.match(tv.state.activeApp ?? '', /amazonvideo/);
  });

  it('アプリがなければわかりやすいエラー', async () => {
    const tv2 = await startFakeBravia({ apps: [{ title: 'Netflix', uri: 'x' }] });
    try {
      const d = new BraviaDriver(tv2.host, { kind: 'psk', psk: '1234' });
      await d.connect();
      await assert.rejects(d.launchApp('primeVideo'), /「Prime Video」アプリが見つかりません/);
    } finally {
      await tv2.close();
    }
  });
});
