# Advanced features (how each works)

- **Follower-unlocked features**: admin sets the followers needed per feature (Admin → Features); `server/gates.ts` checks on each action; members see progress in Settings → Followers & features.
- **Polls / pins**: tables `polls`, `poll_votes`, `conversations.pinned_message_id`.
- **View once**: `messages.view_once`; the file endpoint allows only the receiver, and refuses ~60 s after first open.
- **Chat lock**: `users.chat_pin_hash`, `conversation_members.locked`, `sessions.lock_until`.
- **Broadcast lists**: `broadcast_lists`/`broadcast_members`; each recipient gets a normal message in their own direct chat; encrypted chats and blocked users are skipped.
- **Folders / reminders / drafts / delivered state** (migration 022): `chat_folders(+_items)`, `message_reminders` (sent by the 15-second scheduler in `server/scheduler.ts`), `conversation_members.draft`, `messages.delivered_at` (set when the recipient's app loads their chat list or opens the chat).
- **Top gifters**: kept in memory per live (`server/lives.ts`).
