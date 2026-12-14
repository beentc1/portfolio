#!/bin/bash
# SERO 로컬 실행 — Finder에서 더블클릭하거나 터미널에서 ./serve.command
cd "$(dirname "$0")" || exit 1
PORT="${PORT:-8080}"
while lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; do PORT=$((PORT+1)); done
URL="http://localhost:$PORT/index.html#start"
echo "SERO → $URL"
echo "종료하려면 이 창에서 Ctrl+C"
( sleep 1; open "$URL" ) &
if command -v python3 >/dev/null 2>&1; then
  exec python3 -m http.server "$PORT" --bind 127.0.0.1
else
  exec npx --yes http-server -p "$PORT" -a 127.0.0.1 -c-1 .
fi
