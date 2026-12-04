#!/bin/bash
# Run ON THE SERVER to connect a FREE AI service for Royal AI. The key is typed silently and never echoed or logged.
#   ssh -t -i ~/.ssh/royalman_vps root@<server> /usr/local/bin/royal-chat-set-ai
set -euo pipefail
ENV=/opt/royal-chat/.env

echo "Which free AI service did you get a key from?"
echo "  1) Groq        (fast, free: console.groq.com)"
echo "  2) Google Gemini (free: aistudio.google.com)"
echo "  3) OpenRouter  (free models: openrouter.ai)"
read -r -p "Type 1, 2 or 3: " CHOICE
case "$CHOICE" in
  1) PROVIDER=groq ;;
  2) PROVIDER=gemini ;;
  3) PROVIDER=openrouter ;;
  *) echo "Type 1, 2 or 3."; exit 1 ;;
esac
read -r -s -p "API key (hidden): " KEY; echo
[[ -n "$KEY" ]] || { echo "The key is empty."; exit 1; }

OWNER=$(stat -c "%U:%G" "$ENV")
cp "$ENV" "$ENV.bak"
grep -v -E '^(AI_PROVIDER|AI_API_KEY|AI_MODEL|AI_BASE_URL)=' "$ENV.bak" > "$ENV"
{
  echo "AI_PROVIDER=$PROVIDER"
  echo "AI_API_KEY=$KEY"
} >> "$ENV"
chmod 600 "$ENV"
chown "$OWNER" "$ENV"
rm -f "$ENV.bak"
systemctl restart royal-chat
sleep 2
systemctl is-active royal-chat
echo "Done. Royal AI is now on."
