#!/usr/bin/env bash
# Codespace を開いたときに Web プレビュー用サーバーを自動起動する。
# すでに動いていれば何もしない。ログは /tmp/expo-web.log（`npm run web:log` で表示）。
set -u
cd "$(dirname "$0")/.."

PORT=8081
LOG=/tmp/expo-web.log

if curl -s -o /dev/null "http://localhost:${PORT}"; then
  echo "Web プレビューはすでに起動しています（ポート ${PORT}）"
  exit 0
fi

if [ ! -d node_modules ]; then
  echo "依存パッケージをインストールしています…"
  npm ci
fi

echo "Web プレビューを起動しています（ポート ${PORT}）…"
BROWSER=none setsid nohup npx expo start --web --port "${PORT}" >"${LOG}" 2>&1 < /dev/null &

# 最初の画面の準備ができるまで最大3分待つ
for _ in $(seq 1 90); do
  if curl -s -o /dev/null "http://localhost:${PORT}"; then
    echo "起動しました。「ポート」タブの ${PORT} を開いてください。"
    exit 0
  fi
  sleep 2
done

echo "起動に時間がかかっています。ログ: npm run web:log"
