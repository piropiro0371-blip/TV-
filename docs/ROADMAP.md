# ロードマップ

## フェーズ1：土台（済）
- [x] Expo + TypeScript + Expo Router のプロジェクト
- [x] GitHub Codespaces で開発できる環境（`.devcontainer/`）
- [x] CI（型チェック・Lint・Web ビルド）
- [x] リモコン / 番組表 / 録画予約 の画面（モックで動作）

## フェーズ2：実機のテレビにつなぐ
- [x] ソニー BRAVIA ドライバー（`src/drivers/BraviaDriver.ts`）
  - 電源（setPowerStatus）・音量/状態（getVolumeInformation, getPlayingContentInfo）は REST API
  - ボタンは IRCC-IP。コードはテレビの getRemoteControllerInfo から取得
  - 認証は2通り。既定は PIN 登録（accessControl/actRegister → テレビ画面の4桁を Basic 認証で送信 → auth クッキー。以後は同じ clientid の actRegister で PIN なしに更新）。事前共有キー（X-Auth-PSK）も選択可
  - clientid（expo-crypto の UUID）と事前共有キーは expo-secure-store に保存
  - 注意：EU 向けの 2025年8月以降の機種は RED-DA 対応で HTTPS 必須・認証方式が変わっている報告あり。日本モデルで同様の変更があれば HTTPS 対応（自己署名証明書）が必要
- [x] 設定画面（テレビの種類・IP・事前共有キー・接続テスト）
- [ ] 実機での動作確認（ボタン名が機種で違う場合は `KEY_NAMES` に追加）
- [ ] 待機中からの電源ON（Wake-on-LAN。UDP 送信にネイティブモジュールが必要 → 開発ビルド）
- [x] テレビの自動検出と機種名の特定（`src/discovery/`）
  - スマホの IP（expo-network）から同じ /24 の 253 アドレスに getInterfaceInformation（認証不要）を問い合わせる。Expo Go で動く
  - 他メーカーは `Probe` 関数を `discovery/scan.ts` の PROBES に追加
  - 将来：/24 以外のネットワークや高速化のため mDNS（react-native-zeroconf）/ SSDP を検討（ネイティブモジュールのため開発ビルドが必要）
- [ ] 公開前：Android の平文 HTTP 許可（`expo-build-properties` の usesCleartextTraffic）を設定。iOS は app.json に設定済み（NSAllowsLocalNetworking / ローカルネットワーク利用の説明文）

### 録画予約について（BRAVIA）
BRAVIA の公開 REST API には録画予約・番組表取得の機能がない。現状の対応：
- リモコン画面の「番組表」でテレビの番組表を開き、アプリをリモコンとして予約する
- 「録画」で視聴中の番組を録画
- アプリの番組表から直接予約したい場合の選択肢：録画予約 API を持つ機器（自宅サーバーの EPGStation 等）を `TvDriver` / `EpgProvider` として追加する

他メーカーの主な接続方式（参考）：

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
