# Handoff: Royal Chat — Phase 1 Prototype

## Overview
A static, high-fidelity UI prototype for Royal Chat, a messaging app. Covers onboarding, core 1:1 messaging, calls, communities, status/updates, settings, and an AI assistant ("Royal AI"), in both mobile and web/desktop layouts, with a light/dark theme toggle. This is Phase 1 scope only (per the project's phased roadmap) — no backend, auth, encryption, payments, or real-time behavior is implemented.

## About the Design Files
The file in this bundle (`Royal Chat Prototype.dc.html`) is a **design reference built in HTML** — a prototype showing intended look, content, and layout, not production code to copy directly. The task is to **recreate these designs in the target codebase's existing environment** (e.g. React Native + Expo for mobile, Next.js for web, per the project's stated preferred stack) using that codebase's established component patterns — or, if no environment exists yet, to scaffold the recommended stack and implement the designs there.

## Fidelity
**High-fidelity.** Colors, typography, spacing, and content are final-intent for Phase 1 UI. Treat exact hex values, spacing, and copy as the target; treat the phone/browser bezel chrome as illustrative framing only (not to be implemented — it's a presentation device for this prototype).

Note: there is no interactivity beyond a theme toggle — no working navigation, forms, or data. All screens are static snapshots of representative states (e.g. an open conversation, a populated chat list).

## Design System
Built on the **Modernist** design system: flat, architectural, Archivo typeface throughout, zero border radius, strong 2px dividers, a single red accent (#ec3013) on a light/dark neutral ground, flush-left alignment (including button labels). Full token sheet: `modernist-styles.css` (copied from `_ds/modernist-.../styles.css`). Read `modernist-readme.md` for full usage rules.

### Core tokens (light mode)
- `--color-bg`: #f3f2f2 (dark mode override used here: #171515)
- `--color-surface`: #eae9e9 (dark: #262323)
- `--color-text`: #201e1d (dark: #f3f2f2)
- `--color-accent`: #ec3013 (same both themes)
- `--color-divider`: color-mix(in srgb, #201e1d 40%, transparent) (dark: color-mix with #f3f2f2 25%)
- Accent ramp 100–900: see `modernist-styles.css` `:root`. Dark-mode body text in the accent uses accent-400 (#ff9783) instead of accent-700 (#ae1800) to keep 4.5:1+ contrast on the dark ground.
- Font: `--font-heading` / `--font-body` = "Archivo", weight 800 for headings.
- Radius: 0 everywhere. Rules: 2px solid dividers between major sections, 1px between list rows.

## Screens

### 1. Welcome
Full-bleed centered mobile screen, no header. Logo mark: 84×84 solid accent square with "R" mark (Archivo 800, 36px, color #f8f4f4). Headline "Royal Chat" (34px). Subcopy: "Messaging built for the world. Private, fast, and yours." Two full-width stacked buttons: primary "Create an account", ghost "I already have an account".

### 2. Phone number entry
Back chevron, "Enter your number" (h2), subcopy "We'll send a verification code by SMS." Row: country code field (72px, "+234") + phone input ("801 234 5678"). Primary button "Send code" pinned to bottom. Keyboard visible.

### 3. OTP verification
Back chevron, "Verify your number", subcopy shows the phone number. Six single-digit input boxes (20px Archivo, center-aligned); third box shown focused with accent border. Resend link with countdown ("Resend code (0:42)"). Primary "Verify" button at bottom.

### 4. Profile setup
Title "Set up your profile". Circular 96px dashed-border avatar placeholder with a camera icon. Three fields: Display name ("Amara Chen"), Username ("@amara.chen"), Email (optional, placeholder greyed). Primary "Continue" button.

### 5. Chats (main tab)
Header: "Chats" title, search/sparkle(AI)/new-chat icons right-aligned. List rows (46px circular initials avatar, name, timestamp, last-message preview, unread badge or read-receipt check icon). 5 sample contacts. Bottom tab bar: Chats (active), Calls, Communities, Updates, Settings — icon + label, active tab in accent color.

### 6. Chat conversation
Header: back chevron, 34px avatar, name "Amara Chen", "online" status (accent-700 light / accent-400 dark), call + video icons. Message thread: bubbles left (surface bg) / right (accent bg, white text), one file-attachment card, a read-receipt checkmark, and a 3-dot typing indicator. Bottom composer: attach icon, text input, mic icon. Keyboard visible.

### 7. New chat / contacts
Header: back + "New chat". Search field. Two quick actions in accent color: "New group", "New community" (each with icon). Alphabetically-sectioned contact list (section letter labels + avatar/name rows).

### 8. Calls
Header: "Calls" + new-call icon. List rows: avatar, name, call type + time (missed calls shown in accent color), trailing phone/video icon matching call type.

### 9. Communities
Header: "Communities" + new icon. List of `.card` elements (Modernist card component): kicker (member/follower count), title, meta (latest activity). Bottom tab bar, Communities active.

### 10. Updates / status
Header: "Updates". Horizontal scroll row of status circles: "My status" (dashed add circle), then contacts with accent ring = unviewed, divider ring = viewed. Below: "Channels" section with broadcast-style rows (icon avatar, title, latest post + time). Bottom tab bar, Updates active.

### 11. Settings
Header "Settings". Profile summary row (56px avatar, name, username + status, chevron). Grouped rows with icons: Privacy & security, Chats & theme, Notifications, Royal AI, Royal Business, Royal Pay, then a divider and "Log out" (accent color). Bottom tab bar, Settings active.

### 12. Royal AI assistant
Header: back + sparkle-icon avatar + "Royal AI" / "Private to you". Chat-style thread: user bubbles (accent, right), AI bubbles (surface, left) including a bulleted summary response and a translation example with an "Original: English · Tap to view" caption. Bottom composer: "Ask Royal AI anything" input + accent send button (sparkle/paper-plane icon).

### 13. Web — Chats (desktop)
1180×740 browser-chrome mockup. Left icon rail (72px): brand mark, Chats/Calls/Communities/Updates nav icons, user avatar pinned bottom. Middle list pane (320px): search + chat list. Right pane: open conversation matching screen 6's thread, with a "Send" button instead of a send icon.

### 14. Web — Settings (desktop)
Same icon rail. 260px settings nav (Privacy & security active/highlighted, Chats & theme, Notifications, Royal Business). Main pane: "Privacy & security" detail view — rows for Last seen & online, Read receipts (on/off segmented control), Two-step verification (Enable button), Blocked contacts (Manage link), Active sessions (View all link).

## Interactions & Behavior
- Only the theme toggle (top of page, "Light mode" / "Dark mode" button) is functional — it swaps the 4 CSS custom properties (`--color-bg`, `--color-surface`, `--color-text`, `--color-divider`) and the accent-text color used for small accent-colored labels.
- No other click targets, navigation, or form behavior is implemented. Treat every other screen as a static state snapshot for the developer to wire up real navigation/state around.

## State Management
Not applicable to this handoff beyond the theme flag (`light` | `dark`) shown above — the real app will need its own state for auth, messages, calls, etc. per the project's broader roadmap (out of scope for this prototype).

## Design Tokens
See `modernist-styles.css` for the complete token set (colors, ramps, spacing `--space-1..8`, radius `0`, shadows). Avatar/tag tint colors used in the mockups: `--color-accent-100/200/700/800`, `--color-accent-2-200/800`, `--color-neutral-200/300/800`.

## Assets
No photographic or external image assets — all icons are inline hand-drawn SVGs in a Lucide-style idiom (24px viewBox, 1.8–2px stroke, round caps/joins, `currentColor`). Avatars are initials-on-color-circle placeholders, not real images. Recreate icons with the actual Lucide icon set in the target codebase (the design system specifies Lucide).

## Files
- `Royal Chat Prototype.dc.html` — the full prototype (all 14 screens + theme toggle logic). View in a browser to see the live reference.
- `modernist-styles.css` — design system tokens and component classes referenced throughout.
- `modernist-readme.md` — full design system usage guide.
