#!/usr/bin/env bash
# Build royal-chat-web and ship it to the server (systemd service "royal-chat" on :3300).
# Usage: scripts/deploy-web.sh        (uses ~/.ssh/royalman_vps; override with SSH_KEY / SERVER)
set -euo pipefail
SERVER="${SERVER:-root@102.203.116.79}"
KEY="${SSH_KEY:-$HOME/.ssh/royalman_vps}"
SSH_OPTS=(-i "$KEY" -o BatchMode=yes -o IdentitiesOnly=yes)
HERE="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

cd "$HERE/royal-chat-web"
npm ci --silent && npm run build
mkdir -p "$TMP/pkg/.next"
cp -r .next/standalone/. "$TMP/pkg/"; cp -r .next/static "$TMP/pkg/.next/static"; cp -r public "$TMP/pkg/public"
(cd "$TMP" && tar -czf app.tgz -C pkg .)
scp "${SSH_OPTS[@]}" "$TMP/app.tgz" "$SERVER:/tmp/royal-chat.tgz"
ssh "${SSH_OPTS[@]}" "$SERVER" '
  set -e
  cp -p /opt/royal-chat/.env /tmp/.env.keep          # database settings live only on the server
  rm -rf /opt/royal-chat/.next /opt/royal-chat/node_modules
  tar -xzf /tmp/royal-chat.tgz -C /opt/royal-chat && rm /tmp/royal-chat.tgz
  mv /tmp/.env.keep /opt/royal-chat/.env
  chown -R royalchat:royalchat /opt/royal-chat; chmod 600 /opt/royal-chat/.env
  systemctl restart royal-chat; sleep 3; systemctl is-active royal-chat'
echo "Deployed."
