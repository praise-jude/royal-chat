// Static sample data taken from the Royal Chat Phase 1 prototype.
// There is no backend yet: everything the app shows comes from here.

export type Contact = {
  id: string;
  name: string;
  initials: string;
  tone?: "neutral" | "alt";
};

export type Message =
  | { id: string; kind: "text"; from: "them" | "me"; text: string; time: string; read?: boolean }
  | { id: string; kind: "file"; from: "them" | "me"; name: string; size: string; time: string };

export type Chat = {
  contact: Contact;
  time: string;
  preview: string;
  unread?: number;
  messages: Message[];
  typing?: boolean;
  online?: boolean;
};

export const chats: Chat[] = [
  {
    contact: { id: "amara", name: "Amara Chen", initials: "AC" },
    time: "9:42",
    preview: "Perfect, thank you!",
    unread: 2,
    online: true,
    typing: true,
    messages: [
      { id: "a1", kind: "text", from: "them", text: "Hey! Did you get a chance to look at the proposal?", time: "9:30" },
      { id: "a2", kind: "text", from: "me", text: "Yes, reviewing now. Looks solid.", time: "9:35", read: true },
      { id: "a3", kind: "text", from: "them", text: "Great, sent the updated files too.", time: "9:38" },
      { id: "a4", kind: "file", from: "them", name: "Q4_Proposal.pdf", size: "2.4 MB", time: "9:38" },
      { id: "a5", kind: "text", from: "me", text: "Perfect, thank you!", time: "9:42", read: true },
    ],
  },
  {
    contact: { id: "tunde", name: "Tunde Alabi", initials: "TA", tone: "neutral" },
    time: "9:10",
    preview: "Voice note · 0:42",
    messages: [
      { id: "t1", kind: "text", from: "them", text: "Voice note · 0:42", time: "9:10" },
    ],
  },
  {
    contact: { id: "design", name: "Design Team", initials: "DT", tone: "alt" },
    time: "Yesterday",
    preview: "Grace: Updated the deck, take a look",
    messages: [
      { id: "d1", kind: "text", from: "them", text: "Grace: Updated the deck, take a look", time: "Yesterday" },
    ],
  },
  {
    contact: { id: "priya", name: "Priya Nair", initials: "PN" },
    time: "Tue",
    preview: "Call ended · 12:04",
    messages: [
      { id: "p1", kind: "text", from: "them", text: "Call ended · 12:04", time: "Tue" },
    ],
  },
  {
    contact: { id: "lucas", name: "Lucas Mensah", initials: "LM", tone: "neutral" },
    time: "Mon",
    preview: "See you at 6",
    messages: [
      { id: "l1", kind: "text", from: "them", text: "See you at 6", time: "Mon" },
    ],
  },
];

export const settingsNav = [
  "Edit info",
  "Followers & features",
  "Plans & billing",
  "Broadcast lists",
  "Chat lock",
  "Contacts",
  "Chats & theme",
  "Notifications",
  "Privacy & security",
  "Language",
  "Accounts",
  "Royal Premium",
  "Auto-reply",
  "Invite friends",
  "Scheduled",
  "Royal Business",
] as const;

export type CallEntry = {
  id: string;
  name: string;
  initials: string;
  tone?: "neutral" | "alt";
  detail: string;
  when: string;
  missed?: boolean;
  video?: boolean;
};

export const calls: CallEntry[] = [
  { id: "c1", name: "Tunde Alabi", initials: "TA", tone: "neutral", detail: "Missed", when: "Today, 2:14 PM", missed: true },
  { id: "c2", name: "Priya Nair", initials: "PN", detail: "Outgoing video", when: "Yesterday", video: true },
  { id: "c3", name: "Design Team", initials: "DT", tone: "alt", detail: "Incoming group call", when: "Yesterday", video: true },
  { id: "c4", name: "Lucas Mensah", initials: "LM", tone: "neutral", detail: "Outgoing", when: "Monday" },
];

export const communities = [
  { id: "m1", kicker: "128 members", title: "Royal Chat Product Team", meta: "3 new announcements" },
  { id: "m2", kicker: "2,340 members", title: "Lagos Founders Circle", meta: "Grace posted a poll · 2h" },
  { id: "m3", kicker: "18,900 followers · Channel", title: "Global Remote Workers", meta: "New broadcast · Yesterday" },
];

export const statuses = [
  { id: "s1", name: "Fatima", initials: "FB", viewed: false, tone: undefined as "neutral" | "alt" | undefined },
  { id: "s2", name: "Kenji", initials: "KW", viewed: false, tone: "neutral" as "neutral" | "alt" | undefined },
  { id: "s3", name: "Noah", initials: "NW", viewed: true, tone: "alt" as "neutral" | "alt" | undefined },
];

export const channels = [
  { id: "h1", initials: "RC", title: "Royal Chat Official", latest: "New features in this release", time: "3h" },
  { id: "h2", initials: "LF", title: "Lagos Founders Circle", latest: "Demo day photos", time: "Yesterday" },
];

export type AiMessage = { id: string; from: "user" | "ai"; text: string; bullets?: string[]; caption?: string };

export const aiThread: AiMessage[] = [
  { id: "i1", from: "user", text: "Summarize my unread messages" },
  {
    id: "i2",
    from: "ai",
    text: "3 conversations need a reply",
    bullets: [
      "Amara Chen sent Q4 proposal files, waiting on your review",
      "Tunde Alabi left a voice note about tomorrow's meeting",
      "Design Team shared the updated deck",
    ],
  },
  { id: "i3", from: "user", text: "Translate Amara's last message to French" },
  {
    id: "i4",
    from: "ai",
    text: "“Super, merci de l'avoir envoyé rapidement.”",
    caption: "Original: English · Tap to view",
  },
];

// No model is connected yet (Phase 1 is UI only), so every new question gets this reply.
export const aiFallback = "Royal AI is not connected yet. This is a Phase 1 preview, so I cannot answer for real.";
