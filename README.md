# TVリモコンアプリ

スマホからテレビを操作し、番組表から録画予約できるアプリ。iOS / Android / Web 対応（Expo + React Native + TypeScript）。

対応テレビ：**ソニー BRAVIA（Google TV / Android TV 搭載機）**。テレビがなくても「デモ」モードで動作確認できます。

## 実機のテレビにつなぐ（BRAVIA）

1. テレビの［モバイル機器設定］→［リモートコントロール機能］をオン（手順はアプリの「設定」タブに表示）
2. スマホをテレビと同じ Wi-Fi につなぎ、アプリを開く（家の PC なら `npm start` の QR、Codespaces ならポート 8082 →「Expo Go でアプリを開く」）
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
| YouTube・Prime Video の起動 | ○（テレビに入っているアプリを名前で探して起動） |
| アプリの番組表から録画予約 | ×（BRAVIA の公開 API に予約機能がないため。テレビの番組表で予約） |
| 番組データの取得 | ×（同上。アプリの番組表は現在デモデータ） |

## 画面

| タブ | 内容 |
| --- | --- |
| リモコン | 電源・数字・十字キー・音量・チャンネル・色ボタン |
| 番組表 | チャンネル×時間のグリッド。タップで録画予約 |
| 録画予約 | 予約一覧と取消 |
| 設定 | テレビの自動検出・登録（機種名の確認 → テレビ画面の番号） |

## 家のパソコンで開発する（Claude Code・おすすめ）

テレビと同じ Wi-Fi にあるパソコンなら、実機のテレビで試しながら開発できます。

1. Node.js 22 と Git を入れる
2. リポジトリを取得して準備
   ```bash
   git clone https://github.com/piropiro0371-blip/TV-.git
   cd TV-
   npm ci
   ```
3. Claude Code を入れて、このフォルダで起動（入れ方は https://docs.claude.com/en/docs/claude-code/overview ）
4. 最初にこう頼む：「docs/HANDOFF.md を読んで、実機で未確認のことから進めて」

アプリをスマホで動かすには `npm start` → 表示された QR コードをスマホで読み取る（Expo Go が必要。同じ Wi-Fi ならトンネル不要）。

実機のテレビを調べる開発用ツール：

```bash
npm run tv:probe                         # 同じネットワークのテレビを探す
npm run tv:probe -- 192.168.1.20         # 機種名とボタン一覧を調べて、アプリのボタン対応と照合
npm run tv:probe -- 192.168.1.20 --pair --key mute   # PIN 登録して消音ボタンを送る（2回送って元に戻す）
npm run tv:probe -- 192.168.1.20 --pair --app youtube  # アプリ一覧を表示して YouTube を起動（primeVideo も可）
```

## スマホだけで使う（PC を切っていても動く）

アプリを Expo のサーバー（EAS Update）に公開し、Expo Go から開きます。無料の Expo アカウントで使えます。

1. 最初の1回だけ（PC）：`npm run phone:setup` でログインと設定 → 変わった `app.json` をコミットして push
2. 公開（PC。アプリを更新したときも毎回）：`npm run phone:publish`
3. スマホの Expo Go で**同じ Expo アカウント**にログインし、プロジェクト一覧から「TVリモコン」を開く

2 が終われば PC は切って構いません。テレビの操作にはテレビと同じ Wi-Fi が必要です。

### ホーム画面にアイコンを置く

- **無料（Expo Go を開く近道）**：`npm run phone:link` のリンクを、iPhone の「ショートカット」アプリの「URLを開く」に登録 →「ホーム画面に追加」で `assets/icon.png` をアイコンに指定
- **専用アプリ（Apple Developer Program が必要）**：`npm run phone:build` で iPhone を登録してビルドし、表示されたリンクからインストール。以後の更新は `npm run phone:publish` で届く（ネイティブ部品を変えたときは再ビルド）

## クラウドで開発する（GitHub Codespaces・外出先から）

PC にもスマホのブラウザにも何もインストール不要です。GitHub のこのリポジトリを開く →「Code」→「Codespaces」タブ →「Create codespace on main」。

**Codespace を開くだけで、次のことが自動で行われます**（コマンド入力は不要）：

- GitHub の最新コードを取り込む（未保存の変更があるときはしない）
- 依存パッケージが変わっていればインストール
- 開発サーバーをスマホ用トンネル付きで起動

1〜2分待ってから「ポート」タブの **8082（スマホで開く）** の地球儀マークを押すと、次のページが開きます：

- **📱 Expo Go でアプリを開く** … タップすると実機のスマホでアプリが動く（テレビとの接続はこちらで）。先に「Expo Go」アプリを入れておく
- **🖥 ブラウザでプレビュー** … 画面の確認用（テレビには接続できない）
- **🔄 最新コードを取り込んで再起動** … 調子が悪いときや更新を反映したいとき

> 「Error forwarding port」と出るのはサーバーが止まっているとき。Codespace は30分ほど操作がないと自動停止するので、開き直せば自動で再起動します。
> 家の LAN 内にあるテレビへはスマホのアプリから直接通信するため、ブラウザ版からはテレビに接続できません。

手動で操作したいとき：

```bash
npm run dev:auto   # 起動（動いていれば何もしない）
npm run dev:log    # ログを見る（Ctrl+C で抜ける）
npm run dev:stop   # 止める
```

## よく使うコマンド

```bash
npm start           # 開発サーバー（同じ Wi-Fi のスマホから QR で接続）
npm run web         # Web プレビュー
npm run tunnel      # 別ネットワークのスマホから接続（ngrok トンネル）
npm run typecheck   # 型チェック
npm run lint        # Lint
npm test            # テスト（仮の BRAVIA を使う）
npm run fake-tv     # 仮の BRAVIA を起動（事前共有キー 1234 / PIN 4321）
npm run tv:probe    # 実機のテレビを調べる（家の PC から）
npx expo install <パッケージ>   # 依存追加（npm install ではなくこちらを使う）
```

push すると GitHub Actions で 型チェック・Lint・テスト・Web ビルドが自動実行されます。

## フォルダ構成

```
src/
  app/                 画面（Expo Router。ファイル = 画面）
    (tabs)/index.tsx      リモコン
    (tabs)/guide.tsx      番組表
    (tabs)/recordings.tsx 録画予約
    (tabs)/settings.tsx   設定（自動検出・登録）
  components/          確認画面・番号入力画面など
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
dev/fake-bravia.mjs    仮の BRAVIA（テスト・実機なしの確認用）
tests/                 テスト（npm test）
scripts/               Codespaces 自動起動・実機調査ツール
docs/                  引き継ぎメモ（HANDOFF.md）・ロードマップ
```

他メーカー対応は `TvDriver` を実装したクラスを追加し、`services.ts` と設定画面の選択肢に足すだけで画面側は変更不要です。

これまでの経緯・判断の理由・実機で未確認のことは [docs/HANDOFF.md](docs/HANDOFF.md)、ロードマップと公開に向けた注意点は [docs/ROADMAP.md](docs/ROADMAP.md) を参照。
