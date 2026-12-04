import type { Channel, EpgProvider, Program } from './EpgProvider';

const CHANNELS: Channel[] = [
  { id: 'ch1', name: 'チャンネル1', remoteNumber: 1 },
  { id: 'ch2', name: 'チャンネル2', remoteNumber: 2 },
  { id: 'ch4', name: 'チャンネル4', remoteNumber: 4 },
  { id: 'ch5', name: 'チャンネル5', remoteNumber: 5 },
  { id: 'ch6', name: 'チャンネル6', remoteNumber: 6 },
  { id: 'ch8', name: 'チャンネル8', remoteNumber: 8 },
];

const TITLES = ['朝のニュース', 'ドキュメンタリー', 'アニメ', 'バラエティ', 'ドラマ', 'スポーツ中継', '映画', '料理番組'];
const GENRES = ['ニュース', 'ドキュメンタリー', 'アニメ', 'バラエティ', 'ドラマ', 'スポーツ', '映画', '趣味'];

/** 架空の番組データを生成するダミー。実データ取得元が決まるまでの画面開発用。 */
export class MockEpgProvider implements EpgProvider {
  readonly name = 'デモ番組表（モック）';

  async getChannels() {
    return CHANNELS;
  }

  async getPrograms(from: Date, to: Date) {
    const programs: Program[] = [];
    CHANNELS.forEach((ch, ci) => {
      const t = new Date(from);
      t.setMinutes(0, 0, 0);
      let i = ci;
      while (t < to) {
        const minutes = [30, 60, 60, 90, 120][(i + ci) % 5];
        const start = new Date(t);
        const end = new Date(t.getTime() + minutes * 60_000);
        const k = i % TITLES.length;
        programs.push({
          id: `${ch.id}-${start.getTime()}`,
          channelId: ch.id,
          title: TITLES[k],
          genre: GENRES[k],
          start,
          end,
        });
        t.setTime(end.getTime());
        i++;
      }
    });
    return programs;
  }
}
