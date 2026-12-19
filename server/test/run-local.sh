#!/bin/sh
# Starts the server and a stand-in for GitHub on this PC, checks them, stops them.
# Usage: npm run test:local
cd "$(dirname "$0")/.." || exit 1
log=$(mktemp)
dev_garage=11111111-2222-4333-8444-555555555555
upload_key=upload-key-for-local-tests-only-0123
node test/fake-github.mjs 9911 &
github=$!
node node_modules/wrangler/bin/wrangler.js dev --port 8787 --persist-to "$(mktemp -d)" \
  --var GITHUB_API:http://127.0.0.1:9911 --var GITHUB_REPO:me/backup --var GITHUB_TOKEN:test \
  --var START_KEY:start-key-for-local-tests \
  --var "DEV_GARAGE:$dev_garage" --var "UPLOAD_KEY:$upload_key" \
  "$@" > "$log" 2>&1 &
server=$!
tries=0
until curl -s -o /dev/null http://127.0.0.1:8787/ || [ $tries -ge 40 ]; do
  tries=$((tries + 1))
  sleep 1
done
timeout 150 node test/server.mjs http://127.0.0.1:8787 http://127.0.0.1:9911
result=$?
[ $result -ne 0 ] ||
  timeout 60 node test/test-version.mjs http://127.0.0.1:8787 "$dev_garage" "$upload_key" || result=$?
[ $result -ne 0 ] || timeout 60 node test/reports.mjs http://127.0.0.1:8787 || result=$?
if [ -r "/proc/$server/winpid" ]; then
  # On Windows the server runs in child processes that outlive a plain kill.
  MSYS_NO_PATHCONV=1 taskkill /T /F /PID "$(cat "/proc/$server/winpid")" > /dev/null
fi
kill $server $github 2> /dev/null
[ $result -eq 0 ] || grep -iE "error|exception" "$log" | head -20
exit $result
