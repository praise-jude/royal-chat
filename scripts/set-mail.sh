#!/bin/bash
# Run ON THE SERVER to connect the free email service that sends sign-up and sign-in codes.
# Values are typed silently and never echoed or logged.
#   ssh -t -i ~/.ssh/royalman_vps root@<server> /usr/local/bin/royal-chat-set-mail
set -euo pipefail
ENV=/opt/royal-chat/.env

echo "Which email service did you sign up for?"
echo "  1) Resend  (free: 3,000 emails a month)"
echo "  2) Brevo   (free: 300 emails a day)"
read -r -p "Type 1 or 2: " CHOICE
case "$CHOICE" in
  1) PROVIDER=resend ;;
  2) PROVIDER=brevo ;;
  *) echo "Type 1 or 2."; exit 1 ;;
esac
read -r -s -p "API key (hidden): " KEY; echo
read -r -p "Send emails from, e.g. Royal Chat <noreply@royalmancloud.com>: " FROM
[[ -n "$KEY" ]] || { echo "The key is empty."; exit 1; }
[[ "$FROM" == *"@"* ]] || { echo "The From address must contain an @."; exit 1; }

OWNER=$(stat -c "%U:%G" "$ENV")
cp "$ENV" "$ENV.bak"
grep -v -E '^(MAIL_PROVIDER|MAIL_API_KEY|MAIL_FROM)=' "$ENV.bak" > "$ENV"
{
  echo "MAIL_PROVIDER=$PROVIDER"
  echo "MAIL_API_KEY=$KEY"
  echo "MAIL_FROM=$FROM"
} >> "$ENV"
chmod 600 "$ENV"
chown "$OWNER" "$ENV"
rm -f "$ENV.bak"
systemctl restart royal-chat
sleep 2
systemctl is-active royal-chat
echo "Done. Email sign-up and sign-in codes are now on."
