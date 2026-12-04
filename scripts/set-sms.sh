#!/bin/bash
# Run ON THE SERVER to connect Twilio for phone sign-up codes. Values are typed silently and never echoed or logged.
#   ssh -t -i ~/.ssh/royalman_vps root@<server> /usr/local/bin/royal-chat-set-sms
set -euo pipefail
ENV=/opt/royal-chat/.env

read -r -p "Twilio Account SID (starts with AC): " SID
read -r -s -p "Twilio Auth Token (hidden): " TOKEN; echo
read -r -p "Twilio phone number that sends texts, e.g. +12025550123: " FROM

[[ "$SID" =~ ^AC[0-9a-f]{32}$ ]] || { echo "That doesn't look like an Account SID."; exit 1; }
[[ -n "$TOKEN" ]] || { echo "Auth token is empty."; exit 1; }
[[ "$FROM" =~ ^\+[1-9][0-9]{7,14}$ ]] || { echo "Number must look like +12025550123."; exit 1; }

OWNER=$(stat -c "%U:%G" "$ENV")
cp "$ENV" "$ENV.bak"
grep -v -E '^(SMS_PROVIDER|TWILIO_ACCOUNT_SID|TWILIO_AUTH_TOKEN|TWILIO_FROM|TWILIO_MESSAGING_SERVICE_SID)=' "$ENV.bak" > "$ENV"
{
  echo "SMS_PROVIDER=twilio"
  echo "TWILIO_ACCOUNT_SID=$SID"
  echo "TWILIO_AUTH_TOKEN=$TOKEN"
  echo "TWILIO_FROM=$FROM"
} >> "$ENV"
chmod 600 "$ENV"
chown "$OWNER" "$ENV"
rm -f "$ENV.bak"
systemctl restart royal-chat
sleep 2
systemctl is-active royal-chat
echo "Done. Phone sign-up is now on."
