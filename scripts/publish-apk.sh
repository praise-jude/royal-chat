#!/bin/bash
# Publish a new Android build on the website's download page.
# Usage: scripts/publish-apk.sh <apk-url-from-expo> [label]
# Runs on the developer's computer; it uses the existing SSH key to make the SERVER download the file
# (so nothing big goes through this computer), check it, and swap it in without any gap.
set -euo pipefail
URL="${1:?Give the APK link from expo.dev}"
LABEL="${2:-$(date +%Y.%m.%d)}"
HOST="${ROYAL_HOST:-root@102.203.116.79}"
KEY="${ROYAL_KEY:-$HOME/.ssh/royalman_vps}"
DIR=/var/lib/royal-chat-downloads
ssh -i "$KEY" -o BatchMode=yes -o IdentitiesOnly=yes "$HOST" "set -e
cd $DIR
curl -fsSL '$URL' -o new.apk.part
python3 - <<'PY'
import zipfile, sys
z = zipfile.ZipFile('new.apk.part')
assert z.testzip() is None, 'damaged download'
assert 'AndroidManifest.xml' in z.namelist(), 'not an APK'
PY
SHA=\$(sha256sum new.apk.part | cut -d' ' -f1)
SIZE=\$(stat -c %s new.apk.part)
printf '{\"version\":\"%s\",\"builtAt\":\"%s\",\"sha256\":\"%s\",\"size\":%s}\n' '$LABEL' \"\$(date -u +%Y-%m-%dT%H:%M:%SZ)\" \"\$SHA\" \"\$SIZE\" > royal-chat.json.part
chown royalchat:royalchat new.apk.part royal-chat.json.part
mv -f new.apk.part royal-chat.apk
mv -f royal-chat.json.part royal-chat.json
echo \"published \$SIZE bytes, sha256 \$SHA\""
