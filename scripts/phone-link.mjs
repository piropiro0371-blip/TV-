// 公開したアプリを Expo Go で直接開くリンクを表示する（iPhone のショートカットに登録する用）。
//   npm run phone:link
import { readFileSync } from 'node:fs';

const { expo } = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
const projectId = expo.extra?.eas?.projectId;

if (!projectId) {
  console.error('まだ Expo の設定がありません。先に npm run phone:setup を実行してください。');
  process.exitCode = 1;
} else {
  // runtimeVersion は appVersion ポリシーなので version と同じ
  console.log(`exp://u.expo.dev/${projectId}?runtime-version=${expo.version}&channel-name=preview`);
}
