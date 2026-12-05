#!/usr/bin/env bash
# Codespace を開いたときに自動で実行される。コマンドを打たなくても次のことが済む：
#   1. GitHub の最新コードを取り込む（手元に未保存の変更があるときは何もしない）
#   2. 依存パッケージが変わっていればインストール
#   3. 開発サーバーをトンネル付きで起動（スマホの Expo Go から接続できる）
#   4. 「スマホで開く」ページ（ポート 8082）を起動
# すでに動いていれば 1〜3 は飛ばす。ログ: /tmp/expo-dev.log（`npm run dev:log`）
set -u
cd "$(dirname "$0")/.."

PORT=8081
LOG=/tmp/expo-dev.log
GITLOG=/tmp/git-pull.log
STATUS_PORT=8082

start_status_page() {
  if ! curl -s -o /dev/null "http://localhost:${STATUS_PORT}"; then
    setsid nohup node scripts/status-server.mjs >/tmp/status-server.log 2>&1 < /dev/null &
  fi
}

start_status_page

if curl -s -o /dev/null "http://localhost:${PORT}"; then
  echo "開発サーバーはすでに起動しています。「ポート」タブの ${STATUS_PORT}（スマホで開く）を開いてください。"
  exit 0
fi

# 1. 最新コードを取り込む
{
  echo "[$(date '+%H:%M:%S')] 最新コードの確認"
  branch=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "")
  if [ "$branch" != "main" ]; then
    echo "main 以外のブランチ（${branch}）なので取り込みはしません"
  elif ! git diff --quiet || ! git diff --cached --quiet; then
    echo "未保存の変更があるので取り込みはしません"
  else
    before=$(git rev-parse HEAD)
    if git pull --ff-only; then
      after=$(git rev-parse HEAD)
      if [ "$before" != "$after" ]; then
        echo "更新しました: $(git log --oneline -1)"
        if git diff --name-only "$before" "$after" | grep -qE '^package(-lock)?\.json$'; then
          echo "依存パッケージを更新します"
          npm ci
        fi
      else
        echo "すでに最新です"
      fi
    else
      echo "取り込みに失敗しました（ネットワークや競合を確認してください）"
    fi
  fi
} >"${GITLOG}" 2>&1
cat "${GITLOG}"

if [ ! -d node_modules ]; then
  echo "依存パッケージをインストールしています…"
  npm ci
fi

# 2. 開発サーバー（ngrok トンネル付き。Expo アカウントへのログイン不要。TUNNEL=0 でトンネルなし）
echo "開発サーバーを起動しています…"
TUNNEL_FLAG="--tunnel ngrok"
[ "${TUNNEL:-1}" = "0" ] && TUNNEL_FLAG=""
BROWSER=none setsid nohup npx expo start ${TUNNEL_FLAG} --port "${PORT}" >"${LOG}" 2>&1 < /dev/null &

# 起動を待つ（最大3分）
for _ in $(seq 1 90); do
  if grep -q "Waiting on" "${LOG}" 2>/dev/null; then
    echo "起動しました。「ポート」タブの ${STATUS_PORT}（スマホで開く）を開いてください。"
    exit 0
  fi
  if grep -q "CommandError" "${LOG}" 2>/dev/null; then
    echo "起動に失敗しました。「ポート」タブの ${STATUS_PORT} で状況を確認し、「再起動」を押してください。"
    tail -n 5 "${LOG}"
    exit 0
  fi
  sleep 2
done

echo "起動に時間がかかっています。ログ: npm run dev:log"
