import { BraviaDriver } from './drivers/BraviaDriver';
import { MockTvDriver } from './drivers/MockTvDriver';
import type { TvDriver } from './drivers/TvDriver';
import type { EpgProvider } from './epg/EpgProvider';
import { MockEpgProvider } from './epg/MockEpgProvider';
import type { Settings } from './settings';

/**
 * 設定に応じて使うドライバーを作る。
 * 新しいメーカーに対応するときは、ここに分岐を追加する。
 */
export function createTvDriver(s: Settings): TvDriver {
  switch (s.driver) {
    case 'bravia':
      return new BraviaDriver(
        s.host.trim(),
        s.auth === 'psk' ? { kind: 'psk', psk: s.psk } : { kind: 'pin', clientId: s.clientId },
        s.model,
      );
    case 'mock':
    default:
      return new MockTvDriver();
  }
}

/** 番組表データの取得元（正式なデータ元が決まるまではデモデータ） */
export function createEpgProvider(): EpgProvider {
  return new MockEpgProvider();
}
