# 引き継ぎメモ（Claude Code で作業を始める前に読む）

claude.ai のチャットで開発してきた経緯・判断の理由・未検証事項をまとめたもの。
コードと一緒に更新していく。

## 1. 前提（オーナーの環境と希望）

- テレビ：**ソニー BRAVIA KJ-49X8500C**（2015年の Android TV。IP 192.168.0.32、REST API interfaceVersion 3.9.0）
- 録画：**テレビ本体（外付け HDD）**。レコーダーはなし
- やりたいこと：スマホで番組表から予約、リモコン操作、ほか色々。**最終的にストア公開**
- 開発：外出先からも開発したい（スマホから Codespaces）。今後は家の PC の Claude Code が中心
- 集合住宅の可能性あり → 他の部屋のテレビを誤って登録しない配慮が必要（PIN 登録で解決済み）
- UI・ドキュメントは日本語

## 2. 現状できていること

| 機能 | 状態 | 場所 |
| --- | --- | --- |
<<<<<<< HEAD
| リモコン画面（電源・音量・十字・1〜12ch・色・番組表・録画） | **実機 OK**（iPhone + Expo Go、2026-12-07） | `src/app/(tabs)/index.tsx` |
| BRAVIA ドライバー（REST API + IRCC-IP） | **実機 OK**（http のまま。HTTPS 不要） | `src/drivers/BraviaDriver.ts` |
| PIN 登録（テレビ画面の4桁）＋事前共有キー | PIN は**実機 OK**（iOS 向けの回避策あり、3章）。事前共有キーは未確認 | 同上、`src/components/PinModal.tsx` |
| Wi-Fi 内のテレビ自動検出＋機種名特定 | **実機 OK**（PC の tv:probe・iPhone とも） | `src/discovery/` |
| 登録前の機種名確認ステップ（確認前はテレビに番号を出さない） | 実装済み | `src/components/ConfirmTvModal.tsx` |
=======
| リモコン画面（電源・音量・十字・1〜12ch・色・番組表・録画） | 実装済み・実機未確認 | `src/app/(tabs)/index.tsx` |
| BRAVIA ドライバー（REST API + IRCC-IP） | 実装済み・実機未確認 | `src/drivers/BraviaDriver.ts` |
| PIN 登録（テレビ画面の4桁）＋事前共有キー | 実装済み・実機未確認 | 同上、`src/components/PinModal.tsx` |
| Wi-Fi 内のテレビ自動検出＋機種名特定 | 実装済み・実機未確認 | `src/discovery/` |
| 登録前の機種名確認ステップ | 実装済み | `src/components/ConfirmTvModal.tsx` |
| YouTube・Prime Video 起動ボタン | 実装済み・実機未確認 | `BraviaDriver.launchApp`, `findApp` |
>>>>>>> df919096c8ba171930ca6b935ee3e63cae92f10a
| 設定の保存（秘密情報は SecureStore） | 実装済み | `src/settings.ts` |
| 番組表・録画予約画面 | **デモデータ**。BRAVIA では予約不可の案内を表示 | `src/app/(tabs)/guide.tsx` 他 |
| Codespaces 自動起動（最新取り込み・ngrok トンネル・スマホで開くページ） | 実装済み・**トンネルは未確認** | `scripts/start-dev.sh`, `scripts/status-server.mjs` |
| 仮の BRAVIA とテスト（21件） | `npm test` | `dev/fake-bravia.mjs`, `tests/` |

## 3. 調査で分かったこと・判断の理由

### BRAVIA の API
- 公式: https://pro-bravia.sony.net/develop/integrate/rest-api/spec/
- **録画予約・番組表（EPG）の API は公開仕様にない** → アプリ内の番組表から直接予約はできない。
  代替として「番組表」ボタン（テレビの EPG を開く）と「録画」ボタン（視聴中を録画）を用意。
  アプリから予約したい場合は、録画予約 API を持つ機器（自宅の EPGStation 等）を別ドライバーとして足す案
- `system/getInterfaceInformation` は**認証不要**で機種名を返す → 自動検出に使用
- `system/getRemoteControllerInfo` でボタン名→IRCC コードの対応表が取れる（機種で名前が違う可能性 → `npm run tv:probe` で照合）
- 電源は IRCC のトグルより `setPowerStatus` が確実なのでそちらを使用
- アプリ起動: `appControl/getApplicationList`（要認証）で一覧 → `setActiveApp {uri}`。URI は機種で違う可能性があるので
  **アプリ名で探す**（`findApp`。YouTube は「YouTube Kids/Music」を避けて完全一致優先、Prime Video は日本語表記も）。
  エラー 41402（受付済み・完了不明）は成功扱い、41401 は起動失敗

### 認証（PIN 登録を既定にした理由）
- オーナーが「事前共有キーは面倒」→ PIN 登録を既定に。事前共有キーも選択可
- 流れ: `accessControl/actRegister`（clientid, nickname, level: private）→ 未登録なら 401 でテレビ画面に PIN →
  `Authorization: Basic base64(":PIN")` で再送 → `Set-Cookie: auth=...`
- クッキーは数週間で失効するが、**同じ clientid で actRegister を PIN なしで送れば更新できる**（`connect()` のたびに更新）
- 参考: https://github.com/breunigs/bravia-auth-and-remote （auth.sh / reauth.sh）
- clientid は再認証に使えるため秘密情報扱い（expo-crypto の UUID、SecureStore に保存）
- PIN はテレビ画面にしか出ないので、集合住宅で隣のテレビを誤登録する心配がない
- テレビ側の準備は［遠隔操作］（リモートデバイス設定）をオンにするだけ（メニュー名は機種で違う可能性）

### 注意: 新しい機種の仕様変更
- EU 向けの 2025年8月以降の機種は RED-DA 対応で **HTTPS 必須**、認証設定も変わったという報告あり
  （https://community.home-assistant.io/t/unable-to-add-bravia-k-55s30-to-bravia-tv-integration/919669 ）
- 日本モデルで同様の変更があるかは未確認。実機でつながらなければ最初に疑う（KJ-49X8500C は http で動いた）

### iOS で PIN 登録が「接続できません」になる問題（実機で判明・回避済み）
- 未登録時の actRegister にテレビは 0.2 秒で `401` + `WWW-Authenticate: Basic realm="Private Page"` を返し、画面に PIN を出す
  （PC から確認。本文は `{"error":[401,"Unauthorized"]}`）
- ところが iPhone（Expo Go、SDK 58 の expo/fetch）ではこの応答が JS に返らず、タイムアウトまで止まる。
  Basic 認証のチャレンジを iOS の URLSession（＋開発時のネットワーク監視）が処理するためと思われる。開発ビルド・本番でも起きるかは未確認
- 回避: actRegister が時間切れで、かつ認証不要の getInterfaceInformation は返る → 401 とみなす
  （PIN なし→「PIN 表示」、PIN あり→「番号違い」）。待ち時間は 3 秒（`REGISTER_TIMEOUT_MS`）。
  テストは仮テレビの `hang401` オプションで再現
- 正しい PIN のときは 200 が返るので普通に登録でき、クッキーも（ネイティブのクッキー保存で）効いている
- 開発中は通信失敗の元の理由を `[BRAVIA]` 付きで Metro のログに出す

### 登録前の確認でテレビに番号を出さない
- 以前は「接続テスト」で actRegister を送っていたため、確認画面の「はい」より先にテレビに PIN が出ていた
- `TvDriver.identify()`（認証なし・副作用なし。BRAVIA は getInterfaceInformation）で機種名だけ取って確認画面を出し、
  「はい」で startPairing するように変更。前回と同じテレビなら従来どおり connect

### Expo / 開発環境
- Expo SDK 58。`npx expo install` はこの環境では api.expo.dev に届かず失敗したため、
  `node_modules/expo/bundledNativeModules.json` のバージョンを見て npm で入れた（家の PC では `npx expo install` を使う）
- **SDK 58 の Expo Go は Expo アカウントへのログインが必要**（PC は `npx expo login`、Expo Go も同じアカウント）。
  オーナーは Google で作ったアカウント（`tv-remote-dev`）。Expo Go のログイン画面には Google ボタンがないが、
  「New to Expo? Sign up」→ ウェブ画面の「Sign in」→ Google で既存アカウントに入れた
- Expo Go のホームに開発サーバーが自動で出ないときは、QR か Safari で `exp://<PCのIP>:<ポート>` を開く
- SDK 58 の `--tunnel`（Expo 独自トンネル）は **Expo アカウントへのログインが必要** → ログイン不要の `--tunnel ngrok`（`@expo/ngrok`）を使用
- Codespaces 上ではスマホのカメラで QR が読めない（同じスマホで見ている）ので、タップで開ける `exp://` リンクのページ（ポート 8082）を用意
- ブラウザ版（Web プレビュー）からはテレビに接続できない（LAN 外・CORS）。実機確認は Expo Go か開発ビルドで

### PC なしでスマホだけで動かす
- EAS Update で公開 → Expo Go で開く（`npm run phone:setup` / `phone:publish`）。Apple の有料登録は不要
- Expo Go で開けるのは自分（または所属組織）が所有するプロジェクトだけ（2026年5月から）。同じ Expo アカウントでのログインが前提
- runtimeVersion は appVersion ポリシー（EAS CLI のコードに Expo Go が対応と明記）
- 専用アプリ化（ホーム画面アイコン）は Apple Developer Program + EAS Build。`npm run phone:build`。
  bundleIdentifier は仮に `com.piropiro0371.tvremote`（Apple に登録する前なら変更可。ストア公開後は変更不可）
- 注意：Expo の古い文書には「runtimeVersion 付きの更新は Expo Go で開けない」との記述も残る。開けなければ `runtimeVersion` を sdkVersion ポリシーにして試す

## 4. 実機で未確認のこと（家の PC で最初にやる）

<<<<<<< HEAD
2026-12-07 に確認したもの:
- [x] `npm run tv:probe` でテレビが見つかるか、機種名が取れるか → KJ-49X8500C
- [x] `npm run tv:probe -- <IP>` でボタン名を照合 → ボタン 117 個、アプリのボタンはすべてあり（`KEY_NAMES` 変更不要）
- [x] 未登録時の actRegister が 401 か → 401（PC から確認）
- [x] HTTPS が必須の機種でないか → http で動く
- [x] Expo Go（iPhone・同じ Wi-Fi）で、自動検出 → 機種名確認 → PIN → リモコン操作 → 試したボタンはすべて OK（iOS の回避策込み）

まだのもの:
- [ ] ［遠隔操作］オフ時に actRegister が何を返すか（`remoteControlOffError` の条件を調整）
- [ ] React Native で `Set-Cookie` が読めるか（読めなくてもネイティブのクッキー保存で動くことは確認済み）
- [ ] 数週間後、クッキー失効後に PIN なしで再接続できるか
- [ ] identify 対応後、確認画面の「はい」を押してから PIN が出ること（コード・テストは対応済み）
- [ ] 待機中からの電源 ON（Wake-on-LAN なしで `setPowerStatus` が効くか）
- [ ] iPhone のローカルネットワーク許可ダイアログが出るか（Expo Go では Expo Go 自身の許可になる）
- [ ] 開発ビルド・本番で iOS の 401 が普通に受け取れるか（受け取れても回避策は害なし）
- [ ] Android 実機
=======
- [ ] `npm run tv:probe` でテレビが見つかるか、機種名が取れるか
- [ ] `npm run tv:probe -- <IP>` でボタン名を照合し、足りないものを `KEY_NAMES` に追加
- [ ] `npm run tv:probe -- <IP> --pair --key mute` で PIN 登録・クッキー更新・ボタン送信が動くか
  - 未登録時の actRegister が本当に 401 か、［遠隔操作］オフ時に何が返るか（`remoteControlOffError` の条件を調整）
  - React Native で `Set-Cookie` が読めるか（読めなくてもネイティブのクッキー保存で動く想定）
- [ ] `npm run tv:probe -- <IP> --pair --app youtube`（と `primeVideo`）でアプリ名の照合と起動ができるか。
  見つからなければ実機のアプリ名を `APP_TITLES` に追加
- [ ] HTTPS が必須の機種でないか（http で応答がなければ要調査）
- [ ] Expo Go（同じ Wi-Fi）で、自動検出 → 機種名確認 → PIN → リモコン操作 の一連の流れ
- [ ] iPhone のローカルネットワーク許可ダイアログが出るか
- [ ] `npm run phone:publish` で公開した版が、PC を切った状態で Expo Go から開けるか
>>>>>>> df919096c8ba171930ca6b935ee3e63cae92f10a
- [ ] Codespaces の ngrok トンネルと「スマホで開く」ページ（この環境からは ngrok に届かず未確認）

## 5. 次の作業候補（優先順）

1. 上の実機確認と修正
2. 待機中からの電源 ON（Wake-on-LAN。UDP 送信のためネイティブモジュール → 開発ビルド）
3. 番組データの取得元を決める（正規ライセンスのデータのみ。スクレイピング禁止）
4. 公開準備: Android の平文 HTTP 許可（`expo-build-properties` の usesCleartextTraffic）、アイコン、プライバシーポリシー、
   ライセンス決定（テンプレートの LICENSE は Expo 名義だったので削除済み）、`eas build` / `eas submit`
5. 他メーカー対応（`Probe` と `TvDriver` を追加するだけで画面は変更不要）

## 6. 作業のしかた

- 画面から特定メーカーの処理を直接呼ばない（`TvDriver` / `EpgProvider` 経由）。詳細は `AGENTS.md`
- 完了前に `npm run typecheck` / `npm run lint` / `npm test`
- 実機がないときは `npm run fake-tv`（事前共有キー 1234 / PIN 4321）。ブラウザから試すなら `LENIENT=1 npm run fake-tv`
- コミットは日本語で、何を・なぜを書く
