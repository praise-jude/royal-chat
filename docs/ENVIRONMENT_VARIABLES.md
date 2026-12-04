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
| `PAYSTACK_SECRET_KEY` | Paystack payments (`sk_live_…`). Without it, checkout says payments are not switched on |
| `APP_URL` | Public address used for payment return links (default https://royalchat.royalmancloud.com) |
| `FCM_SERVICE_ACCOUNT_FILE` | Firebase service-account file for phone push (default /etc/royal-chat/fcm-service-account.json) |
| `MAIL_PROVIDER`, `MAIL_API_KEY`, `MAIL_FROM` | Email codes for sign-up, sign-in and password reset (`resend` or `brevo`; set with `/usr/local/bin/royal-chat-set-mail`). `console` is a test mode that writes codes to the log; never leave it on |
| `DOWNLOADS_DIR` | Where the Android app file for the download page is kept (default /var/lib/royal-chat-downloads) |
| `EXPO_PUBLIC_API_URL` | Phone app → server URL |
Secrets live in the server's service environment (set with `/usr/local/bin/royal-chat-set-sms` for SMS keys), not in the repository.
