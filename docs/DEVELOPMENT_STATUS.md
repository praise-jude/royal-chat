# Royalman Chat – development status

Last updated: 2026-12-04. Only items marked **Done** are implemented, connected to the real backend and tested.

## 1. Audit of the existing application (summary)
- **Web**: Next.js 16 (App Router, standalone build) in `royal-chat-web`, served by systemd unit `royal-chat` on 127.0.0.1:3300 behind a Cloudflare Tunnel at https://royalchat.royalmancloud.com (chat.royalmancloud.com also still works). Deploy = `git push` → GitHub Actions → restricted deploy script.
- **Phone**: Expo SDK 58 / React Native (Android APK via EAS) in `royal-chat-mobile`. No iOS build yet (needs an Apple developer account).
- **Database**: PostgreSQL 16, database `royalchat`, role `royalchat_app`. Migrations are numbered SQL files in `db/` (002–022), applied manually and additive.
- **Auth**: password sign-up/sign-in (username, email or phone), cookie session + Bearer token for the phone, phone codes via Twilio Verify (trial account: verified numbers only), password reset, rate limiting (in memory).
- **Realtime**: Server-Sent Events (`/api/events`) + polling fallbacks. WebRTC calls with STUN + Twilio TURN. Lives use a host→viewer WebRTC mesh (max 8 viewers).
- **Encryption**: opt-in per-chat end-to-end encryption using tweetnacl (NaCl box / secretbox, an established library). Text only on the phone.

## 2. Existing working features (do not break)
Chats (direct + groups, reactions, replies, edit, delete, forward, star, search, disappearing messages, voice notes, files, wallpapers, scheduled messages, auto-reply), E2E chats, voice/video calls, statuses (backgrounds, photos, likes, viewers), follow / friends, gifts and coins, Go Live (follow, gifts, hop between lives, top gifters), profiles (gallery, song, birthday, gender), verified tick, usernames and find-by-phone/email, Royal Business (profile, catalogue, quick replies), member home feed, polls, pinned messages, view-once photos, chat lock (PIN), broadcast lists, @mentions, status replies, follower-unlocked features (admin controlled), admin control center (stats, members, flagged abuse, lives, reports, announcements, activity log, feature gates), abuse/foul-language detection, Royal Premium (paid with coins), invites, languages (menus), phone app with most of the above.

## 3. Phase 1 (advanced messaging) – status
| Item | Status |
|---|---|
| Scheduled messages | Done (earlier) |
| Private chat lock | Done (earlier) |
| Message pinning, forwarding, editing, deletion, disappearing, reactions | Done (earlier) |
| Message bookmarks | Done (starred messages, earlier) |
| Message reminders | **Done (web)**: "Remind me" on any message; a notification arrives at the chosen time. Not on the phone yet. |
| Chat folders | **Done (web)**: create folders, add/remove chats from a chat's menu, filter tabs. Not on the phone yet. |
| Message states | **Done**: sent ✓, delivered ✓✓, read ✓✓ blue. "Pending" is shown while a message is still being sent. (web; phone shows sent/read only) |
| Draft synchronization | **Done (web)**: drafts are saved to the server and follow you between devices. Secure (encrypted) chats keep drafts on the device only, by design. |
| Voice note speed control | **Done (web)**: 1×, 1.5×, 2×. |
| Advanced search | Partial: per-chat search exists. Global search, document/media search: not built. |
| Voice-to-text, automatic translation, smart replies | **Not built** – need an AI/speech provider and API keys (see Phase 2) and a privacy consent design. |
| Large files / resumable uploads | Not built (current limit 25 MB, single request). |
| Offline composition and auto-sync | Not built (needs a service-worker outbox). |

## 4. Roadmap (not started unless stated)
2 Royalman AI · 3 Social + Reels · 4 Business (orders, cart, agents) · 5 Connect (group calls, screen share, recording) · 6 Pay (Paystack/Flutterwave; needs provider accounts and keys) · 7 Vault, Events, SOS, Family, Nearby · 8 Discover + Developer Centre · 9 Premium plans and admin expansion · 10 performance, security audit, production readiness.

Honest scale note: each phase is weeks of work. Several modules need things I cannot create from code alone: payment provider accounts and licensing (Pay), an AI provider key and budget (AI), a media server/CDN (Reels, large group calls), Firebase (phone push), an Apple developer account (iPhone).

## 5. Known issues / limits
- Twilio is a trial account (SMS only to verified numbers). The Auth Token was shared in chat earlier and should be rotated.
- No `ANTHROPIC_API_KEY` on the server, so "AI" auto-reply replies are not real AI yet.
- Lives are limited to 8 viewers (no media server).
- Rate limiting is in memory (resets on restart, single server).
- Phone: no background ringing for calls (needs Firebase); not yet tested on a real phone by the developer.
- Backups: one manual backup taken 2026-12-04; there is **no automatic nightly backup yet** (see DEPLOYMENT_GUIDE).

## 6. Rollback
See `DEPLOYMENT_GUIDE.md` → "Rollback".

## 7. Revenue and monetisation (2026-12-04)
Built: plan catalogue, Paystack checkout, verified webhook, entitlements, storage quota (1 GB free), Business Pro limits, Verified Business review, admin Pricing and Revenue tabs. **Not tested with real money**: needs `PAYSTACK_SECRET_KEY` and a Paystack webhook pointing to `/api/billing/webhook`.
Sellable now: Premium (monthly, yearly), Business Pro, storage packs, Verified Business. **Coming soon (feature not built, cannot be sold):** AI credits, creator tools, event ticketing fees, API access, video meetings Pro.

## 8. Royal Guard
Rule-based, on-server screening (no outside AI): categories, severity, learns from admin decisions, optional auto-suspend (default off). It is not a neural AI model.

## 9. Sign-up and sign-in (2026-12-04)
| Path | Status |
|---|---|
| Sign up with email + emailed code | Built and tested end to end. **Needs a mail key** (`royal-chat-set-mail`) before real members can use it. Until then it says "isn't switched on yet". |
| Sign in with email + password | Works |
| Sign in with an emailed code | Built and tested; needs the mail key |
| Password reset by email | Built and tested; needs the mail key |
| Sign up / in with phone number + text code | Built, but the Twilio account is a trial that only texts approved numbers. Needs a paid SMS sender (Twilio upgrade, or Termii) |
| Sign in with phone number + password | Works |
