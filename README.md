# TVリモコンアプリ

スマホからテレビを操作し、番組表から録画予約できるアプリ。iOS / Android / Web 対応（Expo + React Native + TypeScript）。

対応テレビ：**ソニー BRAVIA（Google TV / Android TV 搭載機）**。テレビがなくても「デモ」モードで動作確認できます。

## 実機のテレビにつなぐ（BRAVIA）

1. テレビの［遠隔操作］をオン（手順はアプリの「設定」タブに表示）
2. スマホをテレビと同じ Wi-Fi につなぎ、Codespace で `npm run tunnel` → Expo Go で QR を読み取る
3. アプリの「設定」タブで「テレビを自動で探す」→ 見つかったテレビ（機種名つき）を選ぶ →「接続テストして登録」→ 確認画面で機種名が手元のテレビと同じか確かめて「はい」→ テレビ画面に出る4桁の番号を入力
   （見つからないときは「ソニー BRAVIA」を選んで IP アドレスを直接入力。登録方法は「事前共有キー」も選べます）

> ブラウザ版（Codespaces の Web プレビュー）からはテレビに接続できません。家の LAN 内にあるテレビへはスマホのアプリから直接通信するためです。

### できること／できないこと

| 機能 | 対応 |
| --- | --- |
| 電源・音量・十字キー・決定・戻る・ホーム・入力切替・色ボタン | ○ |
| 1〜12 のチャンネル選局 | ○ |
| 状態表示（電源・音量・視聴中のチャンネル） | ○ |
| Wi-Fi 内のテレビの自動検出と機種名の特定 | ○（10〜20秒） |
| テレビの番組表を開く／いま見ている番組を録画 | ○（「番組表」「録画」ボタン） |
| アプリの番組表から録画予約 | ×（BRAVIA の公開 API に予約機能がないため。テレビの番組表で予約） |
| 番組データの取得 | ×（同上。アプリの番組表は現在デモデータ） |

## 画面

| タブ | 内容 |
| --- | --- |
| リモコン | 電源・数字・十字キー・音量・チャンネル・色ボタン |
| 番組表 | チャンネル×時間のグリッド。タップで録画予約 |
| 録画予約 | 予約一覧と取消 |

## クラウドで開発する（GitHub Codespaces）

PC にもスマホのブラウザにも何もインストール不要です。

1. GitHub のこのリポジトリを開く →「Code」→「Codespaces」タブ →「Create codespace on main」
2. 起動すると自動で `npm ci` が走ります（初回数分）
3. ターミナルで次のどちらかを実行

### A. ブラウザでプレビュー（いちばん簡単）

**Codespace を開くだけで Web プレビューが自動で起動します。** 1〜2分待ってから「ポート」タブの 8081 の地球儀マークを押すと表示されます。

スマホで見たい場合は「ポート」タブで 8081 を右クリック（長押し）→「ポートの表示範囲」→ Public にして URL をスマホで開く。

うまく表示されないとき：

```bash
npm run web:auto   # 起動（動いていれば何もしない）
npm run web:log    # ログを見る（Ctrl+C で抜ける）
npm run web:stop   # 止める
```

> 「Error forwarding port」と出るのはサーバーが止まっているとき。Codespace は30分ほど操作がないと自動停止するので、開き直せば自動で再起動します。

### B. 実機のスマホで動かす（Expo Go）

```bash
npm run tunnel
```

表示された QR コードをスマホの **Expo Go** アプリで読み取る。初回は `@expo/ngrok` のインストールを聞かれるので `Y`。

> 実機のテレビ（家のLAN内）に接続する機能は、Codespaces からではなく **スマホ上のアプリ** から通信します。そのため実機テストは B の方法で、テレビと同じ Wi-Fi に接続したスマホで行います。

## よく使うコマンド

```bash
npm run web:auto    # Web プレビューをバックグラウンドで起動
npm run web         # Web プレビュー（ターミナルで直接起動）
npm run tunnel      # Expo Go で実機確認
npm run typecheck   # 型チェック
npm run lint        # Lint
npx expo install <パッケージ>   # 依存追加（npm install ではなくこちらを使う）
```

push すると GitHub Actions で 型チェック・Lint・Web ビルドが自動実行されます。

## フォルダ構成

```
src/
  app/                 画面（Expo Router。ファイル = 画面）
    (tabs)/index.tsx      リモコン
    (tabs)/guide.tsx      番組表
    (tabs)/recordings.tsx 録画予約
  drivers/             テレビ操作
    TvDriver.ts           共通インターフェース
    BraviaDriver.ts       ソニー BRAVIA（REST API + IRCC-IP）
    MockTvDriver.ts       デモ用
  epg/                 番組表データ
    EpgProvider.ts        共通インターフェース
    MockEpgProvider.ts    デモ用
  discovery/           テレビの自動検出（同じWi-Fi内の各アドレスに問い合わせ）
  services.ts          設定に応じたドライバーの生成
  settings.ts          設定の保存（事前共有キーは端末の安全な保存領域）
  ServicesProvider.tsx 画面から useServices() で使う
```

他メーカー対応は `TvDriver` を実装したクラスを追加し、`services.ts` と設定画面の選択肢に足すだけで画面側は変更不要です。

ロードマップと公開に向けた注意点は [docs/ROADMAP.md](docs/ROADMAP.md) を参照。
