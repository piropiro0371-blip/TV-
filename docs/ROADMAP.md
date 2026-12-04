# ロードマップ

## フェーズ1：土台（済）
- [x] Expo + TypeScript + Expo Router のプロジェクト
- [x] GitHub Codespaces で開発できる環境（`.devcontainer/`）
- [x] CI（型チェック・Lint・Web ビルド）
- [x] リモコン / 番組表 / 録画予約 の画面（モックで動作）

## フェーズ2：実機のテレビにつなぐ
対象メーカーを決めて `src/drivers/` にドライバーを追加する。主な候補と接続方式：

| メーカー / OS | 方式 | 備考 |
| --- | --- | --- |
| Sony BRAVIA | LAN 経由の REST API（IRCC） | テレビ側で「簡易IP制御」と事前共有キーの設定が必要 |
| Android TV / Google TV 搭載機 | Android TV Remote プロトコル | ペアリング（PINコード）が必要 |
| LG webOS | WebSocket（SSAP） | 初回にテレビ側で接続許可 |
| Panasonic VIERA / シャープ AQUOS / 東芝 REGZA | 機種ごとの LAN 制御 | 公開仕様が少なく、機種ごとに調査が必要 |

- LAN 内のテレビ検出（SSDP / mDNS）は Expo Go に入っていないネイティブモジュールが必要になる可能性が高い → その時点で `eas build --profile development` で開発ビルドに切り替える
- 赤外線（IR）は iPhone に送信機がなく、Android も一部機種のみ。LAN 制御を基本とする

## フェーズ3：番組表と録画予約
番組データの取得元を決めて `src/epg/` に実装する。

- **テレビ／レコーダー本体から取得**：対応機種なら最も確実（例：レコーダーの LAN 予約機能）
- **自宅サーバー（Mirakurun / EPGStation 等）**：チューナーを持つ人向け。番組表と録画予約の API がそろっている
- **外部の番組データ API**：公開アプリで使う場合は **商用利用・再配布が許可された正規ライセンスのデータ** を使うこと。番組表サイトのスクレイピングは利用規約違反になりやすいので避ける

## フェーズ4：公開に向けて
- 設定画面（接続するテレビの選択・ペアリング情報の保存）
- オンボーディング（初回の接続手順の案内）
- アイコン・スプラッシュ・アプリ名の決定
- プライバシーポリシー（LAN 内の機器情報を扱うため）
- `eas build` でストア用ビルド → `eas submit` で App Store / Google Play に提出
  - App Store：Apple Developer Program（年額）が必要
  - Google Play：デベロッパー登録（初回のみ）が必要
- メーカー名・ロゴを使う場合は各社の商標ガイドラインを確認（「〇〇対応」という表記にとどめる等）
