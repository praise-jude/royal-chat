# Security documentation

- **Sessions**: random token, only its SHA-256 hash is stored; cookie `rc_session` (HttpOnly) or Bearer token. Suspended users are rejected on every request.
- **Passwords**: stored hashed (see `server/auth.ts`). Rate limits on sign-in, codes, PINs, broadcasts and uploads (in memory).
- **End-to-end encryption**: opt-in per chat, tweetnacl (established library), keys generated on the device; the server stores only ciphertext and wrapped keys. Admins cannot read encrypted chats. Features that need readable text (polls, pins, drafts, view-once, moderation) are disabled or limited in encrypted chats.
- **Chat lock**: PIN (4–8 digits) hashed with scrypt + random salt; locked chats are refused by the server (HTTP 423) until the session is unlocked for 10 minutes; list previews are hidden.
- **Uploads**: type-checked, served with `nosniff` and a sandbox CSP; only conversation members can download; view-once pictures can be opened only by the receiver, once.
- **Moderation**: plaintext messages are checked against a word list/threat patterns; flagged items go to admins. Encrypted content is never scanned.
- **Admin**: separate `is_admin` flag, every action written to `admin_log`. Not yet built: role-based admin permissions and multi-factor authentication (planned in Phase 9).
- **Known gaps**: in-memory rate limiter (single server), no automated backups, no formal penetration test yet.
