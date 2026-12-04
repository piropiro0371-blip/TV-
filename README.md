# TVリモコンアプリ

スマホからテレビを操作し、番組表から録画予約できるアプリ。iOS / Android / Web 対応（Expo + React Native + TypeScript）。

現在は **デモ用のモック** で動作します（実機のテレビにはまだつながりません）。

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

```bash
npm run web
```

右下の通知「ポート 8081 を開く」→ ブラウザで表示。スマホで見たい場合は「ポート」タブで 8081 を右クリック →「ポートの表示範囲」→ Public にして URL をスマホで開く。

### B. 実機のスマホで動かす（Expo Go）

```bash
npm run tunnel
```

表示された QR コードをスマホの **Expo Go** アプリで読み取る。初回は `@expo/ngrok` のインストールを聞かれるので `Y`。

> 実機のテレビ（家のLAN内）に接続する機能は、Codespaces からではなく **スマホ上のアプリ** から通信します。そのため実機テストは B の方法で、テレビと同じ Wi-Fi に接続したスマホで行います。

## よく使うコマンド

```bash
npm run web         # Web プレビュー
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
    MockTvDriver.ts       デモ用
  epg/                 番組表データ
    EpgProvider.ts        共通インターフェース
    MockEpgProvider.ts    デモ用
  services.ts          使うドライバーの切り替え
```

実機対応は `TvDriver` / `EpgProvider` を実装したクラスを追加し、`services.ts` で差し替えるだけで画面側は変更不要です。

ロードマップと公開に向けた注意点は [docs/ROADMAP.md](docs/ROADMAP.md) を参照。
