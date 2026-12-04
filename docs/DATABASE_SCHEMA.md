# Database schema

PostgreSQL 16, database `royalchat`. Baseline tables (users, sessions, conversations, conversation_members, messages, attachments…) come from the initial schema; every later change is a numbered, additive file in `db/` (002–022). Source of truth: those files.

## db\002_communities_updates.sql
Communities (groups with posts) and Updates (24h status posts).

- New tables: communities, community_members, community_posts, statuses, status_views

## db\003_phone_signup.sql
Phone-number sign-up: accounts can exist without a password, identified by a verified phone number.

- New tables: phone_codes
- New columns: users.phone

## db\004_message_features.sql
Replies, reactions, delete-for-everyone, last seen.

- New tables: message_reactions
- New columns: messages.reply_to, messages.deleted_at, users.last_seen

## db\005_groups_media.sql
Group chats (with admins) and message attachments.

- New tables: conversation_members, attachments
- New columns: conversations.kind, conversations.title, conversations.created_by, messages.attachment_id

## db\006_push.sql
Push notification registrations (Expo for the mobile app, Web Push for browsers).

- New tables: push_tokens

## db\007_features.sql
Edit messages, forward, disappearing messages, pin/mute/archive chats, starred messages, profile photo + about.

- New tables: message_stars
- New columns: messages.edited_at, messages.forwarded, messages.expires_at, conversations.disappear_secs, conversation_members.pinned_at, conversation_members.muted, conversation_members.archived, users.about, users.avatar_v

## db\008_e2e.sql
End-to-end encryption: public keys, per-chat keys wrapped for each member, ciphertext flag on messages.

- New tables: conversation_keys
- New columns: users.public_key, conversations.encrypted, conversations.key_version, messages.enc, messages.key_version

## db\009_account.sql
Privacy settings, blocked contacts, session device names.

- New tables: blocks
- New columns: users.read_receipts, users.show_last_seen, sessions.user_agent

## db\010_email.sql
Sign up and log in with an email address as well as a username.

- New columns: users.email

## db\011_verified.sql
Verified (VIP) tick. Only set by the server owner, never by users.

- New columns: users.verified

## db\012_findable.sql
Whether people can find me by my exact phone number or email address (on by default).

- New columns: users.findable

## db\013_gifts_profiles.sql
Gifts (coins, wallet, gift history), profile photo gallery, profile song.

- New tables: wallets, gift_log, profile_photos, profile_music, friend_requests

## db\014_status_follow.sql
Statuses: background colours, photos, who viewed (with time), likes. Following people.

- New tables: status_likes, follows
- New columns: statuses.bg, statuses.photo_mime, status_views.viewed_at

## db\015_admin.sql
Admin control center: admin flag, suspensions, reports, announcements, audit log.

- New tables: reports, announcements, admin_log
- New columns: users.is_admin, users.suspended

## db\016_business.sql
Royal Business: business profile, product catalogue, quick replies.

- New tables: business_profiles, catalog_items, quick_replies

## db\017_moderation.sql
Automatic abuse detection: flagged content for admins to review, plus an admin-managed word list.

- New tables: flags, banned_words

## db\018_profile_settings.sql
Profile info (birthday, gender), language, settings, Premium, auto-reply, invites, scheduled messages, linked accounts.

- New tables: scheduled_messages, account_links
- New columns: users.birthday, users.gender, users.show_birthday, users.language, users.premium_until, users.settings, users.auto_reply, users.invited_by, messages.auto

## db\019_polls_pins.sql
Polls inside chats and a pinned message per conversation.

- New tables: polls, poll_votes
- New columns: conversations.pinned_message_id

## db\020_feature_gates.sql
Admin-controlled feature unlocks: a feature opens automatically once a member has enough followers.

- New tables: feature_gates

## db\021_viewonce_lock_broadcast.sql
View-once photos, chat lock (PIN), broadcast lists.

- New tables: broadcast_lists, broadcast_members
- New columns: messages.view_once, messages.view_once_opened_at, users.chat_pin_hash, conversation_members.locked, sessions.lock_until

## db\022_phase1_messaging.sql
Phase 1 messaging: delivered state, chat folders, message reminders, synced drafts. Additive only.

- New tables: chat_folders, chat_folder_items, message_reminders
- New columns: messages.delivered_at, conversation_members.draft
