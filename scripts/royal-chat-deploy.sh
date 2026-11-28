#!/bin/bash
# Install on the server as /usr/local/bin/royal-chat-deploy (chmod 755).
# It is the ONLY command the GitHub deploy key may run (see scripts/CI-DEPLOY.md).
# Reads a .tgz build on stdin, swaps it in, health-checks, and rolls back on failure.
set -euo pipefail
APP=/opt/royal-chat; STAGE=/opt/royal-chat.stage; PREV=/opt/royal-chat.prev
rm -rf "$STAGE"; mkdir "$STAGE"
head -c 200000000 | tar -xz -C "$STAGE"
[ -f "$STAGE/server.js" ] || { echo "bad build: server.js missing" >&2; exit 1; }
cp -p "$APP/.env" "$STAGE/.env"                      # database settings never leave the server
chown -R royalchat:royalchat "$STAGE"; chmod 600 "$STAGE/.env"
rm -rf "$PREV"; mv "$APP" "$PREV"; mv "$STAGE" "$APP"
systemctl restart royal-chat; sleep 4
if curl -fsS -o /dev/null -m 10 http://127.0.0.1:3300/welcome; then
  echo "deploy ok"
else
  echo "health check failed, rolling back" >&2
  rm -rf "$APP"; mv "$PREV" "$APP"; systemctl restart royal-chat; exit 1
fi
