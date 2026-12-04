# Environment variables (names only – never commit values)

| Variable | Used for |
|---|---|
| `DATABASE_URL` | PostgreSQL connection |
| `UPLOAD_DIR` | Where uploaded files are stored |
| `OTP_SECRET` | Signing phone verification codes |
| `SMS_PROVIDER` | `twilio` or `termii` |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID`, `TWILIO_FROM`, `TWILIO_MESSAGING_SERVICE_SID` | Twilio Verify / SMS |
| `TERMII_API_KEY`, `TERMII_SENDER_ID` | Termii SMS |
| `TURN_URLS`, `TURN_USER`, `TURN_PASS` | Fixed TURN server (optional; Twilio TURN is also used) |
| `VAPID_PUBLIC`, `VAPID_PRIVATE`, `VAPID_SUBJECT` | Web push |
| `ANTHROPIC_API_KEY` | Real AI auto-replies (not set yet) |
| `EXPO_PUBLIC_API_URL` | Phone app → server URL |
Secrets live in the server's service environment (set with `/usr/local/bin/royal-chat-set-sms` for SMS keys), not in the repository.
