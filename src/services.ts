import { MockTvDriver } from './drivers/MockTvDriver';
import type { TvDriver } from './drivers/TvDriver';
import { MockEpgProvider } from './epg/MockEpgProvider';
import type { EpgProvider } from './epg/EpgProvider';

/**
 * 使うドライバーをここで切り替える。
 * 実機対応ドライバーを作ったら、ここを差し替える（将来は設定画面から選択）。
 */
export const tv: TvDriver = new MockTvDriver();
export const epg: EpgProvider = new MockEpgProvider();
