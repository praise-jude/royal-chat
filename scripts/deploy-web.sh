#!/usr/bin/env bash
# Build royal-chat-web in a CLEAN temp copy and ship it to the server (systemd service "royal-chat" on :3300).
# Building in a copy means a running `next dev` (or a locked node_modules) can never break or stale the deploy.
# Usage: scripts/deploy-web.sh        (uses ~/.ssh/royalman_vps; override with SSH_KEY / SERVER)
set -euo pipefail
SERVER="${SERVER:-root@102.203.116.79}"
KEY="${SSH_KEY:-$HOME/.ssh/royalman_vps}"
SSH_OPTS=(-i "$KEY" -o BatchMode=yes -o IdentitiesOnly=yes)
HERE="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

mkdir "$TMP/src"
(cd "$HERE/royal-chat-web" && tar --exclude=./node_modules --exclude=./.next --exclude=./.vercel -cf - .) | (cd "$TMP/src" && tar -xf -)

cd "$TMP/src"
# Separate commands on purpose: under `set -e`, a failure inside an `a && b` list does NOT stop the script.
npm ci
npm run lint
npm run build

mkdir -p "$TMP/pkg/.next"
cp -r .next/standalone/. "$TMP/pkg/"
cp -r .next/static "$TMP/pkg/.next/static"
cp -r public "$TMP/pkg/public"
test -f "$TMP/pkg/server.js"
(cd "$TMP/pkg" && tar -czf ../app.tgz .)

cd "$TMP"
scp "${SSH_OPTS[@]}" app.tgz "$SERVER:/tmp/royal-chat.tgz"
ssh "${SSH_OPTS[@]}" "$SERVER" '
  set -e
  cp -p /opt/royal-chat/.env /tmp/.env.keep          # database settings live only on the server
  rm -rf /opt/royal-chat/.next /opt/royal-chat/node_modules
  tar -xzf /tmp/royal-chat.tgz -C /opt/royal-chat && rm /tmp/royal-chat.tgz
  mv /tmp/.env.keep /opt/royal-chat/.env
  chown -R royalchat:royalchat /opt/royal-chat; chmod 600 /opt/royal-chat/.env
  systemctl restart royal-chat; sleep 4
  curl -fsS -o /dev/null -m 10 http://127.0.0.1:3300/welcome && echo "health ok"'
echo "Deployed."
