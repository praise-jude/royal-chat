"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactionIcon, { reaction } from "./ReactionIcon";
import { Archive, ArrowLeft, Ban, Bell, BellOff, Clock, Gift as GiftIcon, UserPlus, Check, CheckCheck, CornerUpLeft, FileText, Forward, Info, Lock, Mic, MoreHorizontal, Paperclip, Pencil, Phone, Pin, PinOff, BarChart3, Plus, Eye, LockKeyhole, FolderPlus, UserCheck, BellRing, Languages, ScanSearch, Search, Send, SquarePen, Star, Timer, Trash2, Users, Video, X } from "lucide-react";
import Avatar from "@/components/Avatar";
import ForwardDialog from "@/components/ForwardDialog";
import FriendsPanel from "@/components/FriendsPanel";
import GiftTray from "@/components/GiftTray";
import MemberProfile from "@/components/MemberProfile";
import PendingFiles from "@/components/PendingFiles";
import ProfilePanel from "@/components/ProfilePanel";
import VerifiedBadge from "@/components/VerifiedBadge";
import SearchAll from "@/components/SearchAll";
import { smartReplies } from "@/lib/smartReplies";
import { transcribe } from "@/lib/transcribe";
import { LANGUAGES, giveTranslateConsent, hasTranslateConsent, translateText } from "@/lib/translate";
import { isOffline, loadOutbox, newClientId, saveOutbox, uploadAny, type Queued } from "@/lib/transfer";
import StarredPanel from "@/components/StarredPanel";
import { enableEncryption, openFile, openMessages, safetyCode, sealFile, sealText, setupKeys, loadChat, type KeyState, type Plain } from "@/lib/e2e";
import GroupPanel from "@/components/GroupPanel";
import { useCall } from "@/components/CallProvider";
import { useLive } from "@/lib/live";
import { useT } from "@/lib/i18n";
import { useWallpaper } from "@/lib/wallpaper";
import { enablePush, pushState } from "@/lib/push";
import {
  DISAPPEAR,
  REACTIONS,
  api,
  disappearLabel,
  fileSize,
  peek,
  presenceText,
  shortTime,
  type Attachment,
  type ChatMessage,
  type Conversation,
  type Me,
  type Peer,
} from "@/lib/api";

function EncAttachment({ convId, attachmentId, file }: { convId: string; attachmentId: string; file: NonNullable<Plain["file"]> }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let revoked = "";
    openFile(convId, attachmentId, file)
      .then((b) => setUrl((revoked = URL.createObjectURL(b))))
      .catch(() => setFailed(true));
    return () => {
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [convId, attachmentId, file]);
  if (failed) return <em>🔒 Can’t open this file on this device</em>;
  if (!url) return <em>Decrypting…</em>;
  if (/^image\/(jpeg|png|gif|webp)$/.test(file.m)) return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className="att-img" src={url} alt={file.n} />
  );
  if (file.m.startsWith("audio/")) return <AudioPlayer src={url} label="Voice message" />;
  if (/^video\/(mp4|webm|quicktime)$/.test(file.m)) return <video className="att-img" controls src={url} />;
  return (
    <a className="att-file" href={url} download={file.n}>
      <FileText size={22} />
      <span>
        <strong>{file.n}</strong>
        <small>{fileSize(file.s)}</small>
      </span>
    </a>
  );
}

/** @name mentions in a message are highlighted. */
function withMentions(text: string) {
  return text.split(/(@[a-z0-9_.]{2,32})/gi).map((part, i) =>
    /^@[a-z0-9_.]{2,32}$/i.test(part) ? (
      <span key={i} className="mention">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

/** A picture that can be opened once by the receiver. */
function ViewOnce({ m }: { m: ChatMessage }) {
  const [open, setOpen] = useState(false);
  if (m.mine) return <em>📷 View once photo · {m.viewOnce?.opened ? "opened" : "not opened yet"}</em>;
  if (!m.attachment) return <em>📷 Photo · opened</em>;
  return (
    <>
      <button type="button" className="btn btn-secondary" onClick={() => setOpen(true)}>
        <Eye size={15} /> Tap to view once
      </button>
      {open && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="View once photo" onClick={() => setOpen(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/attachments/${m.attachment.id}`} alt="View once photo" style={{ maxWidth: "92vw", maxHeight: "88dvh", borderRadius: 16 }} />
          <small style={{ position: "fixed", bottom: 18, color: "#fff" }}>This picture disappears after you close it. Tap anywhere to close.</small>
        </div>
      )}
    </>
  );
}

/** Voice note / audio with a playback speed button (1x, 1.5x, 2x). */
function AudioPlayer({ src, label }: { src: string; label: string }) {
  const el = useRef<HTMLAudioElement>(null);
  const [rate, setRate] = useState(1);
  const [tr, setTr] = useState<{ status: string; text: string }>({ status: "", text: "" });
  async function doTranscribe() {
    if (tr.status && !tr.text) return;
    if (!localStorage.getItem("rc-stt-ok") && !window.confirm("Speech-to-text runs on your device. The first time, a small speech model (about 40 MB) is downloaded and kept. Your audio is not sent anywhere. Continue?")) return;
    localStorage.setItem("rc-stt-ok", "1");
    try {
      const blob = await (await fetch(src)).blob();
      const text = await transcribe(blob, (s) => setTr({ status: s, text: "" }));
      setTr({ status: "", text: text || "(no speech found)" });
    } catch (e) {
      setTr({ status: "", text: `Couldn't transcribe: ${(e as Error).message}` });
    }
  }
  const next = () => {
    const r = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
    setRate(r);
    if (el.current) el.current.playbackRate = r;
  };
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, maxWidth: "100%" }}>
      <audio ref={el} className="att-audio" controls preload="none" src={src} aria-label={label} onPlay={() => el.current && (el.current.playbackRate = rate)} />
      <button type="button" className="btn btn-ghost" style={{ minHeight: 30, padding: "0 8px", fontSize: 12 }} aria-label={`Playback speed ${rate}x. Change speed`} onClick={next}>
        {rate}×
      </button>
      <button type="button" className="btn btn-ghost" style={{ minHeight: 30, padding: "0 8px", fontSize: 12 }} onClick={doTranscribe} aria-label="Transcribe this voice note to text">
        Aa
      </button>
      {(tr.status || tr.text) && (
        <small className="text-muted" style={{ display: "block", flexBasis: "100%" }}>
          {tr.status || `📝 ${tr.text}`}
        </small>
      )}
    </span>
  );
}

function AttachmentView({ a }: { a: Attachment }) {
  const src = `/api/attachments/${a.id}`;
  if (/^image\/(jpeg|png|gif|webp)$/.test(a.mime))
    return (
      <a href={src} target="_blank" rel="noreferrer" className="att-img">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={a.name} loading="lazy" />
      </a>
    );
  if (a.mime.startsWith("audio/")) return <AudioPlayer src={src} label="Voice message" />;
  if (/^video\/(mp4|webm|quicktime)$/.test(a.mime)) return <video className="att-img" controls preload="metadata" src={src} />;
  return (
    <a className="att-file" href={src} download={a.name}>
      <FileText size={22} />
      <span>
        <strong>{a.name}</strong>
        <small>{fileSize(a.size)}</small>
      </span>
    </a>
  );
}

export default function ChatApp() {
  const [convs, setConvs] = useState<Conversation[]>(() => peek<{ conversations: Conversation[] }>("/conversations")?.conversations ?? []);
  const [loaded, setLoaded] = useState(() => !!peek("/conversations"));
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [peer, setPeer] = useState<Peer | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [picking, setPicking] = useState(false);
  const [find, setFind] = useState("");
  const [found, setFound] = useState<Me[]>([]);
  const calls = useCall();
  const [gActive, setGActive] = useState<{ count: number; video: boolean } | null>(null);
  const [groupMode, setGroupMode] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupSel, setGroupSel] = useState<Me[]>([]);
  const [showInfo, setShowInfo] = useState(false);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [showStarred, setShowStarred] = useState(false);
  const [pinned, setPinned] = useState<{ id: number; body: string } | null>(null);
  const [pollOpen, setPollOpen] = useState(false);
  const [viewOnceNext, setViewOnceNext] = useState(false);
  const [outbox, setOutbox] = useState<Queued[]>([]);
  const [searchAll, setSearchAll] = useState(false);
  const [trFor, setTrFor] = useState<ChatMessage | null>(null);
  const [trTo, setTrTo] = useState("en");
  const [trBusy, setTrBusy] = useState(false);
  const [trErr, setTrErr] = useState("");
  const [trAgree, setTrAgree] = useState(false);
  const [translations, setTranslations] = useState<Record<number, { text: string; to: string }>>({});
  const [upPct, setUpPct] = useState(0);
  const flushing = useRef(false);
  const [pin, setPin] = useState("");
  const [pinErr, setPinErr] = useState("");
  const [pollQ, setPollQ] = useState("");
  const [pollOpts, setPollOpts] = useState(["", ""]);
  const [pollMulti, setPollMulti] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const [folders, setFolders] = useState<{ id: string; name: string; chats: string[] }[]>([]);
  const [remindFor, setRemindFor] = useState<ChatMessage | null>(null);
  const [remindMsg, setRemindMsg] = useState("");
  const [schedOpen, setSchedOpen] = useState(false);
  const [schedAt, setSchedAt] = useState("");
  const [schedMsg, setSchedMsg] = useState("");
  const audioCtx = useRef<AudioContext | null>(null);
  const [headMenu, setHeadMenu] = useState(false);
  const [disappear, setDisappear] = useState<number | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const [results, setResults] = useState<{ id: number; mine: boolean; sender: string; body: string; at: string }[]>([]);
  const wallpaper = useWallpaper();
  const t = useT();
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [keyState, setKeyState] = useState<KeyState | null>(null);
  const [plain, setPlain] = useState<Record<number, Plain>>({});
  const [codeFor, setCodeFor] = useState<string | null>(null);
  const activeRef = useRef<string | null>(null);
  // The picture at the bottom of the side bar opens my profile (see Rail).
  useEffect(() => {
    const open = () => setShowProfile(true);
    const asked = setTimeout(() => {
      if (!sessionStorage.getItem("rc-open-profile")) return;
      sessionStorage.removeItem("rc-open-profile");
      open();
    });
    window.addEventListener("rc:profile", open);
    return () => {
      clearTimeout(asked);
      window.removeEventListener("rc:profile", open);
    };
  }, []);
  const textOf = (m: ChatMessage) => (m.enc ? (plain[m.id]?.locked ? "" : (plain[m.id]?.text ?? "")) : m.body);
  const wire = (t: string) => (convs.find((c) => c.id === activeId)?.encrypted && activeId ? sealText(activeId, { t }) : Promise.resolve(t));
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [forwarding, setForwarding] = useState<ChatMessage | null>(null);
  const [push, setPush] = useState<"on" | "off" | "denied" | "unsupported">("unsupported");
  const recorder = useRef<{ rec: MediaRecorder; start: number; cancel: boolean } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [showFriends, setShowFriends] = useState(false);
  const [friendReqs, setFriendReqs] = useState(0);
  const [announcement, setAnnouncement] = useState<{ id: number; title: string; body: string } | null>(null);
  const [quick, setQuick] = useState<{ id: number; shortcut: string; text: string }[]>([]);
  const [showGift, setShowGift] = useState(false);
  const [pending, setPending] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const thread = useRef<HTMLDivElement>(null);
  const lastTyping = useRef(0);

  const loadFolders = useCallback(() => {
    api<{ folders: { id: string; name: string; chats: string[] }[] }>("/folders")
      .then((r) => setFolders(r.folders))
      .catch(() => {});
  }, []);
  useEffect(() => {
    const t = setTimeout(loadFolders, 0);
    return () => clearTimeout(t);
  }, [loadFolders]);

  async function newFolder() {
    const name = window.prompt("Folder name (for example Work, Family, Customers)");
    if (!name?.trim()) return;
    try {
      await api("/folders", { body: { name } });
      loadFolders();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function toggleInFolder(f: { id: string; chats: string[] }) {
    if (!activeId) return;
    setHeadMenu(false);
    try {
      await api(`/folders/${f.id}/chats`, { method: "PUT", body: { conversationId: activeId, add: !f.chats.includes(activeId) } });
      loadFolders();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function remindAt(m: ChatMessage, when: Date) {
    try {
      await api("/reminders", { body: { conversationId: activeId, messageId: m.id, remindAt: when.toISOString() } });
      setRemindMsg("Reminder set ⏰");
      setTimeout(() => {
        setRemindFor(null);
        setRemindMsg("");
      }, 1200);
    } catch (e) {
      setRemindMsg((e as Error).message);
    }
  }

  const loadConvs = useCallback(async () => {
    try {
      const r = await api<{ conversations: Conversation[] }>("/conversations");
      setConvs(r.conversations);
      setLoaded(true);
    } catch {
      /* transient network error: the next poll retries */
    }
  }, []);

  useEffect(() => {
    pushState().then(setPush);
    api<{ user: Me }>("/me")
      .then((r) => {
        setMe(r.user);
        return setupKeys(r.user.id).then(setKeyState);
      })
      .catch(() => {});
    api<{ replies: { id: number; shortcut: string; text: string }[] }>("/business/replies").then((r) => setQuick(r.replies)).catch(() => {});
    api<{ announcement: { id: number; title: string; body: string } | null }>("/announcement")
      .then((r) => {
        if (r.announcement && localStorage.getItem("royal-ann") !== String(r.announcement.id)) setAnnouncement(r.announcement);
      })
      .catch(() => {});
    api<{ incoming: unknown[] }>("/friends").then((r) => setFriendReqs(r.incoming.length)).catch(() => {});
    api<{ following: Me[] }>("/follow")
      .then((r) => setFollowingIds(r.following.map((f) => f.id)))
      .catch(() => {});
    api<{ blocked: Me[] }>("/blocks")
      .then((r) => setBlockedIds(r.blocked.map((b) => b.id)))
      .catch(() => {});
  }, []);

  // Chat list refreshes every 4 seconds.
  useEffect(() => {
    const first = setTimeout(loadConvs, 0);
    const t = setInterval(loadConvs, 15000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [loadConvs]);

  const pull = useCallback(async () => {
    if (!activeId) return;
    try {
      const r = await api<{ messages: ChatMessage[]; peer: Peer; disappearSecs: number | null; pinned?: { id: number; body: string } | null }>(`/conversations/${activeId}/messages`);
      setMessages(r.messages);
      setPinned(r.pinned ?? null);
      setDisappear(r.disappearSecs);
      const id = activeId;
      void openMessages(id, r.messages).then((p) => activeRef.current === id && setPlain(p));
      setPeer(r.peer);
    } catch {
      /* retry on next tick */
    }
  }, [activeId]);

  // The open conversation refreshes every 1.5 seconds (messages, ticks, reactions, typing, presence).
  useEffect(() => {
    if (!activeId) return;
    const first = setTimeout(pull, 0);
    const t = setInterval(pull, 8000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [activeId, pull]);

  // Instant updates: the server pushes an event whenever something changes in a chat I belong to.
  // First tap anywhere unlocks sound (browser rule), so message beeps can play later.
  useEffect(() => {
    const unlock = () => {
      if (!audioCtx.current) {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AC) audioCtx.current = new AC();
      }
      void audioCtx.current?.resume();
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);
  const beep = useCallback(() => {
    const c = audioCtx.current;
    if (!c || c.state !== "running") return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(880, c.currentTime);
    o.frequency.setValueAtTime(1175, c.currentTime + 0.09);
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.18, c.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.22);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + 0.25);
  }, []);

  useLive((e) => {
    if (e.type !== "chat") return;
    if (me?.settings?.sounds !== false && (e.conversationId !== activeId || document.hidden)) beep();
    loadConvs();
    if (e.conversationId === activeId) void pull();
  });
  // "typing…" has no end event, so re-check shortly after it was last seen.
  const typing = peer?.typing;
  useEffect(() => {
    if (!typing) return;
    const t = setTimeout(pull, 4500);
    return () => clearTimeout(t);
  }, [typing, pull]);

  useEffect(() => {
    activeRef.current = activeId;
  }, [activeId]);

  // Drafts follow you between devices: load the saved draft when a chat opens, save changes shortly after typing stops.
  const convsRef = useRef(convs);
  useEffect(() => {
    convsRef.current = convs;
  }, [convs]);
  const draftSaved = useRef<{ id: string | null; text: string }>({ id: null, text: "" });
  useEffect(() => {
    const c = convsRef.current.find((x) => x.id === activeId);
    const text = c && !c.encrypted && !c.lockedNow ? (c.draft ?? "") : "";
    draftSaved.current = { id: activeId, text };
    setDraft(text);
  }, [activeId]);
  useEffect(() => {
    if (!activeId || editing) return;
    const c = convsRef.current.find((x) => x.id === activeId);
    if (!c || c.encrypted || c.lockedNow || draftSaved.current.id !== activeId || draftSaved.current.text === draft) return;
    const t = setTimeout(() => {
      draftSaved.current = { id: activeId, text: draft };
      api(`/conversations/${activeId}/prefs`, { method: "PATCH", body: { draft } }).catch(() => {});
    }, 800);
    return () => clearTimeout(t);
  }, [draft, activeId, editing]);
  useEffect(() => {
    if (keyState !== "ready") return;
    const t = setTimeout(pull, 0);
    return () => clearTimeout(t);
  }, [keyState, pull]);

  const lastId = messages.length ? messages[messages.length - 1].id : 0;
  // Stay at the bottom as new messages arrive, and keep staying there while a photo or video finishes loading
  // (its height is only known after it loads, which used to leave the newest photo half hidden behind the message box).
  const stickToBottom = useRef(true);
  useEffect(() => {
    stickToBottom.current = true;
    thread.current?.scrollTo({ top: thread.current.scrollHeight });
  }, [lastId, activeId]);

  // People search for "new chat".
  useEffect(() => {
    if (find.trim().length < 2) return;
    const t = setTimeout(() => {
      api<{ users: Me[] }>(`/users?q=${encodeURIComponent(find.trim())}`)
        .then((r) => setFound(r.users))
        .catch(() => setFound([]));
    }, 250);
    return () => clearTimeout(t);
  }, [find]);

  useEffect(() => {
    if (!searching || !activeId || searchQ.trim().length < 2) return;
    const t = setTimeout(() => {
      api<{ results: typeof results }>(`/conversations/${activeId}/search?q=${encodeURIComponent(searchQ.trim())}`)
        .then((r) => setResults(r.results))
        .catch(() => setResults([]));
    }, 250);
    return () => clearTimeout(t);
  }, [searching, searchQ, activeId]);

  // Coming from the dashboard ("Ask about this"): open that chat with the message ready to send.
  useEffect(() => {
    if (!loaded) return;
    try {
      const raw = sessionStorage.getItem("royal-draft");
      if (!raw) return;
      sessionStorage.removeItem("royal-draft");
      const d = JSON.parse(raw) as { id: string; text: string };
      const t = setTimeout(() => {
        open(d.id);
        setDraft(d.text);
      }, 0);
      return () => clearTimeout(t);
    } catch {}
  }, [loaded]);

  const active = convs.find((c) => c.id === activeId) ?? null;
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const pool = q ? convs : convs.filter((c) => c.archived === showArchived);
    const folder = filter.startsWith("folder:") ? folders.find((f) => f.id === filter.slice(7)) : null;
    const byTab = pool.filter((c) => (folder ? folder.chats.includes(c.id) : filter === "unread" ? c.unread > 0 : filter === "people" ? c.kind === "direct" : filter === "groups" ? c.kind === "group" : true));
    return q ? byTab.filter((c) => c.other.displayName.toLowerCase().includes(q) || c.other.username.includes(q)) : byTab;
  }, [convs, query, showArchived, filter, folders]);
  const unreadTotal = convs.filter((c) => !c.archived).reduce((n, c) => n + (c.unread > 0 ? 1 : 0), 0);
  const shownResults = active?.encrypted
    ? searchQ.trim().length < 2
      ? []
      : messages
          .filter((m) => !m.deleted && textOf(m).toLowerCase().includes(searchQ.trim().toLowerCase()))
          .slice(-30)
          .reverse()
          .map((m) => ({ id: m.id, mine: m.mine, sender: m.sender, body: textOf(m).slice(0, 200), at: m.at }))
    : results;
  const archivedCount = convs.filter((c) => c.archived).length;

  function open(id: string) {
    setActiveId(id);
    setPending([]);
    setPlain({});
    setMessages([]);
    setPeer(null);
    setReplyTo(null);
    setMenuFor(null);
    setShowInfo(false);
    setHeadMenu(false);
    setSearching(false);
    setSearchQ("");
    setResults([]);
    setEditing(null);
    setMobileOpen(true);
    setConvs((cs) => cs.map((c) => (c.id === id ? { ...c, unread: 0 } : c)));
  }

  async function startChat(username: string) {
    try {
      const { id } = await api<{ id: string }>("/conversations", { body: { username } });
      setPicking(false);
      setFind("");
      setFound([]);
      await loadConvs();
      open(id);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (pending.length && activeId && !editing) {
      const files = pending;
      setPending([]);
      setDraft("");
      const vo = viewOnceNext && files.length === 1 && files[0].type.startsWith("image/");
      setViewOnceNext(false);
      for (let i = 0; i < files.length; i++) await sendFile(files[i], files[i].name, undefined, i === 0 ? body : "", vo);
      return;
    }
    if (!body || !activeId) return;
    if (editing) {
      const target = editing;
      setEditing(null);
      setDraft("");
      try {
        await api(`/conversations/${activeId}/messages/${target.id}`, { method: "PATCH", body: { body: await wire(body) } });
        await pull();
        loadConvs();
      } catch (err) {
        setEditing(target);
        setDraft(body);
        setError((err as Error).message);
      }
      return;
    }
    const reply = replyTo;
    setDraft("");
    setReplyTo(null);
    setError("");
    const clientId = newClientId();
    const sealed = await wire(body);
    try {
      await api(`/conversations/${activeId}/messages`, { body: { body: sealed, replyTo: reply?.id, clientId } });
      await pull();
      loadConvs();
    } catch (err) {
      if (isOffline(err)) {
        // No internet: keep the message safely on this device and send it automatically when we're back online.
        const q = [...loadOutbox(), { clientId, convId: activeId, body: sealed, replyTo: reply?.id, at: Date.now() }];
        saveOutbox(q);
        setOutbox(q);
        return;
      }
      setDraft(body);
      setReplyTo(reply);
      setError((err as Error).message);
    }
  }

  const flushOutbox = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    try {
      let q = loadOutbox();
      for (const item of q) {
        try {
          await api(`/conversations/${item.convId}/messages`, { body: { body: item.body, replyTo: item.replyTo, clientId: item.clientId } });
          q = q.filter((x) => x.clientId !== item.clientId);
        } catch (err) {
          if (isOffline(err)) break;
          q = q.filter((x) => x.clientId !== item.clientId); // the server refused it for good (blocked, chat gone…)
        }
      }
      saveOutbox(q);
      setOutbox(q);
      void pull();
      void loadConvs();
    } finally {
      flushing.current = false;
    }
  }, [pull, loadConvs]);

  useEffect(() => {
    const t0 = setTimeout(() => {
      setOutbox(loadOutbox());
      if (loadOutbox().length) void flushOutbox();
    }, 0);
    const onOnline = () => void flushOutbox();
    window.addEventListener("online", onOnline);
    const iv = setInterval(() => loadOutbox().length && void flushOutbox(), 8000);
    return () => {
      clearTimeout(t0);
      window.removeEventListener("online", onOnline);
      clearInterval(iv);
    };
  }, [flushOutbox]);

  function onType(v: string) {
    setDraft(v);
    // Tell the server we're typing, at most once every 2 seconds.
    if (activeId && v && Date.now() - lastTyping.current > 2000) {
      lastTyping.current = Date.now();
      api(`/conversations/${activeId}/typing`, { method: "POST", body: {} }).catch(() => {});
    }
  }

  async function react(m: ChatMessage, emoji: string) {
    setMenuFor(null);
    const mineNow = m.reactions.find((r) => r.mine)?.emoji;
    await api(`/conversations/${activeId}/messages/${m.id}/reaction`, {
      method: "PUT",
      body: { emoji: mineNow === emoji ? null : emoji },
    }).catch((e) => setError((e as Error).message));
    pull();
  }

  async function remove(m: ChatMessage) {
    setMenuFor(null);
    if (!window.confirm("Delete this message for everyone?")) return;
    await api(`/conversations/${activeId}/messages/${m.id}`, { method: "DELETE" }).catch((e) => setError((e as Error).message));
    pull();
    loadConvs();
  }

  async function runTranslate() {
    if (!trFor) return;
    setTrErr("");
    if (!hasTranslateConsent()) {
      if (!trAgree) return setTrErr("Please tick the box to agree first.");
      giveTranslateConsent();
    }
    setTrBusy(true);
    try {
      const r = await translateText(textOf(trFor), trTo);
      setTranslations((t) => ({ ...t, [trFor.id]: { text: r.text, to: trTo } }));
      setTrFor(null);
    } catch (e) {
      setTrErr((e as Error).message);
    } finally {
      setTrBusy(false);
    }
  }

  function openFromSearch(convId: string, mid: number) {
    setSearchAll(false);
    open(convId);
    setTimeout(() => jumpTo(mid), 1500);
  }

  async function votePoll(m: ChatMessage, option: number) {
    await api(`/conversations/${activeId}/messages/${m.id}/vote`, { body: { option } }).catch((e) => setError((e as Error).message));
    pull();
  }

  async function pinMessage(m: ChatMessage | null) {
    setMenuFor(null);
    try {
      if (m) await api(`/conversations/${activeId}/pin`, { method: "PUT", body: { messageId: m.id } });
      else await api(`/conversations/${activeId}/pin`, { method: "DELETE" });
      pull();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function sendPoll() {
    try {
      await api(`/conversations/${activeId}/polls`, { body: { question: pollQ, options: pollOpts, multi: pollMulti } });
      setPollOpen(false);
      setPollQ("");
      setPollOpts(["", ""]);
      setPollMulti(false);
      pull();
      loadConvs();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function star(m: ChatMessage) {
    setMenuFor(null);
    await api(`/conversations/${activeId}/messages/${m.id}/star`, { method: m.starred ? "DELETE" : "PUT" }).catch((e) => setError((e as Error).message));
    pull();
  }

  function startEdit(m: ChatMessage) {
    setMenuFor(null);
    setReplyTo(null);
    setEditing(m);
    setDraft(textOf(m));
  }

  async function unlockChats(e: React.FormEvent) {
    e.preventDefault();
    setPinErr("");
    try {
      await api("/me/chat-lock/unlock", { body: { pin } });
      setPin("");
      loadConvs();
      pull();
    } catch (err) {
      setPinErr((err as Error).message);
    }
  }

  async function setPrefs(patch: { pinned?: boolean; muted?: boolean; archived?: boolean; locked?: boolean }) {
    if (!activeId) return;
    setHeadMenu(false);
    try {
      await api(`/conversations/${activeId}/prefs`, { method: "PATCH", body: patch });
      if (patch.archived) {
        setActiveId(null);
        setMobileOpen(false);
      }
      loadConvs();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function setDisappearing(secs: number | null) {
    if (!activeId) return;
    setHeadMenu(false);
    try {
      await api(`/conversations/${activeId}`, { method: "PATCH", body: { disappearSecs: secs } });
      await pull();
      loadConvs();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function toggleFollowChat() {
    const who = active;
    if (!who || who.kind !== "direct") return;
    const now = followingIds.includes(who.other.id);
    try {
      await api(`/follow/${who.other.id}`, { method: now ? "DELETE" : "PUT" });
      setFollowingIds((ids) => (now ? ids.filter((i) => i !== who.other.id) : [...ids, who.other.id]));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function toggleBlock() {
    setHeadMenu(false);
    const who = active;
    if (!who || who.kind !== "direct") return;
    const isBlockedNow = blockedIds.includes(who.other.id);
    if (!isBlockedNow && !window.confirm(`Block ${who.other.displayName}? They won't be able to message or call you.`)) return;
    try {
      await api(`/blocks/${who.other.id}`, { method: isBlockedNow ? "DELETE" : "PUT" });
      setBlockedIds((ids) => (isBlockedNow ? ids.filter((i) => i !== who.other.id) : [...ids, who.other.id]));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function turnOnEncryption() {
    setHeadMenu(false);
    if (!activeId) return;
    if (!window.confirm("Turn on end-to-end encryption for this chat?\n\nNew messages will be readable only by the people in the chat, not even by our server. This can't be turned off. Search on the server, previews and notification text won't show message content. Older messages stay as they are.")) return;
    try {
      await enableEncryption(activeId);
      await loadConvs();
      await pull();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function verifyCode() {
    setHeadMenu(false);
    if (!activeId || !me) return;
    try {
      const { info } = await loadChat(activeId, true);
      const mine = info.members.find((m) => m.id === me.id)?.publicKey;
      const theirs = info.members.find((m) => m.id !== me.id)?.publicKey;
      if (mine && theirs) setCodeFor(safetyCode(mine, theirs));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function forwardText(m: ChatMessage, ids: string[]) {
    const text = textOf(m);
    if (!text) throw new Error("Files and voice notes from secure chats can't be forwarded.");
    let n = 0;
    for (const id of ids) {
      const target = convs.find((c) => c.id === id);
      const body = target?.encrypted ? await sealText(id, { t: text }) : text;
      await api(`/conversations/${id}/messages`, { body: { body, forwarded: true } });
      n += 1;
    }
    return n;
  }

  function jumpTo(id: number) {
    const el = document.getElementById(`msg-${id}`);
    if (!el) return setError("That message is older than the 200 most recent ones.");
    setSearching(false);
    el.scrollIntoView({ block: "center" });
    el.classList.add("flash");
    setTimeout(() => el.classList.remove("flash"), 1600);
  }

  const presets = () => {
    const pad = (n: number) => String(n).padStart(2, "0");
    const local = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const now = new Date();
    const inHour = new Date(now.getTime() + 3600_000);
    const tonight = new Date(now);
    tonight.setHours(20, 0, 0, 0);
    if (tonight.getTime() < now.getTime() + 60_000) tonight.setDate(tonight.getDate() + 1);
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(9, 0, 0, 0);
    return { now: local(new Date(now.getTime() + 120_000)), list: [["In 1 hour", local(inHour)], ["Tonight 8pm", local(tonight)], ["Tomorrow 9am", local(tomorrow)]] as const };
  };

  async function scheduleSend() {
    if (!activeId || !draft.trim() || !schedAt) return;
    try {
      const body = await wire(draft.trim());
      await api("/scheduled", { body: { conversationId: activeId, body, sendAt: new Date(schedAt).toISOString(), replyTo: replyTo?.id } });
      setSchedMsg("Scheduled ✓ You can cancel it in Settings → Scheduled.");
      setDraft("");
      setReplyTo(null);
      setTimeout(() => setSchedOpen(false), 1400);
    } catch (e) {
      setSchedMsg((e as Error).message);
    }
  }

  function addFiles(list: FileList | File[] | null | undefined) {
    const files = Array.from(list ?? []).filter((f) => f.size > 0);
    if (!files.length) return;
    const big = files.find((f) => f.size > 200 * 1024 * 1024);
    if (big) return setError(`${big.name} is over 200 MB. Files can be up to 200 MB.`);
    setError("");
    setPending((p) => [...p, ...files].slice(0, 10));
  }

  async function sendFile(file: Blob, name: string, durationMs?: number, caption = "", viewOnce = false) {
    if (!activeId) return;
    setBusy(true);
    setError("");
    try {
      if (convs.find((c) => c.id === activeId)?.encrypted) {
        const sealed = await sealFile(activeId, file);
        const attachment = await uploadAny(activeId, sealed.blob, "secure-file.bin", durationMs, setUpPct);
        const text = await sealText(activeId, { t: caption, a: { n: name, m: file.type || "application/octet-stream", s: file.size, d: durationMs ?? null, x: sealed.nonce } });
        await api(`/conversations/${activeId}/messages`, { body: { body: text, attachmentId: attachment.id, replyTo: replyTo?.id } });
      } else {
        const attachment = await uploadAny(activeId, file, name, durationMs, setUpPct);
        await api(`/conversations/${activeId}/messages`, { body: { attachmentId: attachment.id, body: caption, replyTo: replyTo?.id, viewOnce: viewOnce || undefined } });
      }
      setReplyTo(null);
      await pull();
      loadConvs();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleRecord() {
    if (recorder.current) {
      recorder.current.rec.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      const state = { rec, start: Date.now(), cancel: false };
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        recorder.current = null;
        setRecording(false);
        if (state.cancel || !chunks.length) return;
        const type = rec.mimeType.split(";")[0] || "audio/webm";
        const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        void sendFile(new Blob(chunks, { type }), `voice-note.${ext}`, Date.now() - state.start);
      };
      recorder.current = state;
      rec.start();
      setRecording(true);
    } catch {
      setError("Allow microphone access to record voice notes.");
    }
  }

  function cancelRecord() {
    if (recorder.current) {
      recorder.current.cancel = true;
      recorder.current.rec.stop();
    }
  }

  async function createGroup() {
    try {
      const { id } = await api<{ id: string }>("/conversations/group", { body: { name: groupName.trim(), usernames: groupSel.map((u) => u.username) } });
      setPicking(false);
      setGroupMode(false);
      setGroupName("");
      setGroupSel([]);
      setFind("");
      setFound([]);
      await loadConvs();
      open(id);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const isGroup = active?.kind === "group";
  const activeGroupId = active?.id;
  useEffect(() => {
    if (!isGroup || !activeGroupId) return;
    const check = () => api<{ active: boolean; count?: number; video?: boolean }>(`/group-calls?conversationId=${activeGroupId}`).then((r) => setGActive(r.active ? { count: r.count ?? 1, video: r.video !== false } : null)).catch(() => {});
    const t0 = setTimeout(check, 0);
    const iv = setInterval(check, 5000);
    return () => {
      clearTimeout(t0);
      clearInterval(iv);
      setGActive(null);
    };
  }, [isGroup, activeGroupId]);
  const headline = !active ? "" : isGroup ? (peer?.typing ? `${peer.typingNames.join(", ") || "Someone"} typing…` : `${active.memberCount} members`) : peer ? presenceText(peer) : "";

  return (
    <div className="chats" data-open={mobileOpen}>
      <section className="list-pane" aria-label="Chat list">
        <div className="pane-head">
          <h2>Chats</h2>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Friends" title="Friends" onClick={() => setShowFriends(true)} style={{ position: "relative" }}>
            <UserPlus size={20} strokeWidth={1.8} />
            {friendReqs > 0 && <span className="badge" style={{ position: "absolute", top: 0, right: 0, minWidth: 16, height: 16, fontSize: 10, padding: "0 4px" }}>{friendReqs}</span>}
          </button>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Starred messages" title="Starred messages" onClick={() => setShowStarred(true)}>
            <Star size={20} strokeWidth={1.8} />
          </button>
          <button type="button" className="btn btn-ghost btn-icon head-profile" aria-label="My profile" title="My profile" onClick={() => setShowProfile(true)}>
            <Avatar name={me?.displayName ?? "Me"} size={28} userId={me?.id} v={me?.avatarV} />
          </button>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Search everything" title="Search messages, photos and files in all chats" onClick={() => setSearchAll(true)}>
            <ScanSearch size={20} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="New chat"
            title="New chat"
            onClick={() => setPicking((p) => !p)}
          >
            {picking ? <X size={20} /> : <SquarePen size={20} strokeWidth={1.8} />}
          </button>
        </div>

        {picking ? (
          <div className="search">
            <div className="seg" role="tablist" style={{ display: "flex", gap: 6, marginBottom: 8 }}>
              <button type="button" role="tab" aria-selected={!groupMode} className={`btn ${groupMode ? "btn-ghost" : "btn-primary"}`} onClick={() => setGroupMode(false)}>
                New chat
              </button>
              <button type="button" role="tab" aria-selected={groupMode} className={`btn ${groupMode ? "btn-primary" : "btn-ghost"}`} onClick={() => setGroupMode(true)}>
                <Users size={14} /> New group
              </button>
            </div>
            {groupMode && (
              <>
                <input className="input" placeholder="Group name" aria-label="Group name" value={groupName} maxLength={80} onChange={(e) => setGroupName(e.target.value)} style={{ marginBottom: 8 }} />
                {groupSel.length > 0 && (
                  <div className="chips">
                    {groupSel.map((u) => (
                      <button key={u.id} type="button" className="chip" onClick={() => setGroupSel((g) => g.filter((x) => x.id !== u.id))} aria-label={`Remove ${u.displayName}`}>
                        {u.displayName} <X size={12} />
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
            <input
              className="input"
              placeholder="Username, phone number or email"
              aria-label="Find people"
              value={find}
              onChange={(e) => setFind(e.target.value)}
              autoFocus
            />
            <div style={{ paddingTop: 8 }}>
              {find.trim().length < 2 ? (
                <p className="text-muted" style={{ padding: 8 }}>
                  Type a username or name, or someone’s exact phone number or email.
                </p>
              ) : found.length === 0 ? (
                <p className="text-muted" style={{ padding: 8 }}>
                  No one found.
                </p>
              ) : (
                found.map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    className="row"
                    onClick={() => (groupMode ? setGroupSel((g) => (g.some((x) => x.id === u.id) ? g : [...g, u])) : startChat(u.username))}
                  >
                    <Avatar name={u.displayName} size={40} />
                    <div className="row-main">
                      <div className="row-top">
                        <span>
                          {u.displayName}
                          {u.verified && <VerifiedBadge />}
                        </span>
                      </div>
                      <div className="row-preview text-muted">@{u.username}</div>
                    </div>
                  </button>
                ))
              )}
            </div>
            {groupMode && (
              <button type="button" className="btn btn-primary" style={{ width: "100%", marginTop: 8 }} disabled={!groupName.trim() || groupSel.length === 0} onClick={createGroup}>
                Create group ({groupSel.length})
              </button>
            )}
          </div>
        ) : (
          <div className="search" style={{ position: "relative" }}>
            <Search size={16} aria-hidden style={{ position: "absolute", left: 26, top: 22, opacity: 0.55 }} />
            <input
              className="input"
              style={{ paddingLeft: 32 }}
              placeholder="Search"
              aria-label="Search chats"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        )}

        {!picking && (
          <div className="chat-tabs" role="tablist" aria-label="Filter chats">
            {([
              ["all", "All"],
              ["unread", "Unread"],
              ["people", "People"],
              ["groups", "Groups"],
            ] as const).map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}>
                {t(label)}
                {k === "unread" && unreadTotal > 0 && <b>{unreadTotal}</b>}
              </button>
            ))}
            {folders.map((f) => (
              <button key={f.id} type="button" role="tab" aria-selected={filter === `folder:${f.id}`} onClick={() => setFilter(`folder:${f.id}`)} onDoubleClick={() => window.confirm(`Delete the folder "${f.name}"? Your chats stay.`) && api(`/folders/${f.id}`, { method: "DELETE" }).then(() => { setFilter("all"); loadFolders(); })}>
                📁 {f.name}
              </button>
            ))}
            <button type="button" role="tab" aria-selected="false" aria-label="New folder" title="New folder" onClick={newFolder}>
              +
            </button>
          </div>
        )}
        {announcement && (
          <button type="button" className="notify-banner" style={{ textAlign: "left", display: "block" }} onClick={() => { localStorage.setItem("royal-ann", String(announcement.id)); setAnnouncement(null); }} aria-label="Dismiss announcement">
            <strong>📣 {announcement.title}</strong>
            <span style={{ display: "block", opacity: 0.85 }}>{announcement.body}</span>
            <small className="text-muted">Tap to dismiss</small>
          </button>
        )}
        {(keyState === "missing" || keyState === "mismatch") && (
          <button type="button" className="notify-banner" onClick={() => setShowProfile(true)}>
            <Lock size={16} /> Restore your encryption key to open secure chats
          </button>
        )}
        {push === "off" && (
          <button type="button" className="notify-banner" onClick={() => enablePush().then(setPush)}>
            <Bell size={16} /> Turn on message notifications
          </button>
        )}
        <div className="rows">
          {loaded && convs.length === 0 && (
            <p className="text-muted" style={{ padding: 16 }}>
              No chats yet. Tap the pencil to find someone by username.
            </p>
          )}
          {loaded && convs.length > 0 && visible.length === 0 && (
            <p className="text-muted" style={{ padding: 16 }}>
              No chats match “{query}”.
            </p>
          )}
          {!query.trim() && (archivedCount > 0 || showArchived) && (
            <button type="button" className="row" onClick={() => setShowArchived((v) => !v)}>
              <Archive size={20} />
              <div className="row-main">
                <div className="row-top">
                  <span>{showArchived ? "Back to chats" : "Archived"}</span>
                  {!showArchived && <span className="row-time text-muted">{archivedCount}</span>}
                </div>
              </div>
            </button>
          )}
          {visible.map((c) => (
            <button key={c.id} type="button" className="row" aria-current={c.id === activeId} onClick={() => open(c.id)}>
              <Avatar name={c.other.displayName} size={46} online={c.online} userId={c.kind === "direct" ? c.other.id : undefined} v={c.other.avatarV} />
              <div className="row-main">
                <div className="row-top">
                  <span>
                    {c.other.displayName}
                    {c.other.verified && <VerifiedBadge />}
                  </span>
                  <span className="row-time text-muted">
                    {c.locked && <LockKeyhole size={12} aria-label="Locked" />} {c.pinned && <Pin size={12} aria-label="Pinned" />} {c.muted && <BellOff size={12} aria-label="Muted" />} {c.last ? shortTime(c.last.at) : ""}
                  </span>
                </div>
                <div className="row-preview text-muted">
                  {c.last ? `${c.last.mine ? "You: " : c.last.sender ? `${c.last.sender}: ` : ""}${c.last.body}` : "Say hello"}
                </div>
              </div>
              {c.unread ? <span className="badge">{c.unread}</span> : null}
            </button>
          ))}
        </div>
      </section>

      <section
        className={`convo ${dragging ? "dragging" : ""}`}
        aria-label={active ? `Conversation with ${active.other.displayName}` : "Conversation"}
        onDragOver={(e) => {
          if (active && e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            setDragging(true);
          }
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDragging(false);
        }}
        onDrop={(e) => {
          setDragging(false);
          if (active && e.dataTransfer.files.length) {
            e.preventDefault();
            addFiles(e.dataTransfer.files);
          }
        }}
      >
        {active ? (
          <>
            {active.lockedNow && (
              <form className="lock-overlay" onSubmit={unlockChats} aria-label="Locked chat">
                <LockKeyhole size={36} />
                <strong>This chat is locked</strong>
                <small className="text-muted">Enter your chat PIN to open locked chats for 10 minutes.</small>
                <input className="input" type="password" inputMode="numeric" autoComplete="off" maxLength={8} aria-label="Chat PIN" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} autoFocus style={{ textAlign: "center", letterSpacing: 6, width: 160 }} />
                {pinErr && <small role="alert">{pinErr}</small>}
                <button type="submit" className="btn btn-primary" disabled={pin.length < 4}>
                  Unlock
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => { setActiveId(null); setMobileOpen(false); }}>
                  Back
                </button>
              </form>
            )}
            <header className="convo-head">
              <button
                type="button"
                className="btn btn-ghost btn-icon back-btn"
                aria-label="Back to chats"
                onClick={() => setMobileOpen(false)}
              >
                <ArrowLeft size={20} />
              </button>
              <button type="button" aria-label={isGroup ? "Group" : `${active.other.displayName}'s profile`} onClick={() => (isGroup ? setShowInfo(true) : setProfileId(active.other.id))} style={{ all: "unset", cursor: "pointer", display: "flex", alignItems: "center", gap: 12, minWidth: 0, flex: 1 }}>
              <Avatar name={active.other.displayName} size={38} online={isGroup ? false : (peer?.online ?? active.online)} userId={isGroup ? undefined : active.other.id} v={active.other.avatarV} />
              <div className="who">
                <strong>{active.other.displayName}{active.other.verified && <VerifiedBadge />}{active.encrypted && <Lock size={12} aria-label="End-to-end encrypted" style={{ marginLeft: 6, opacity: 0.7 }} />}</strong>
                <div className={peer?.typing || (!isGroup && peer?.online) ? "status-online" : "text-muted"} style={{ fontSize: 12 }}>
                  {headline}
                </div>
              </div>
              </button>
              {!isGroup && (
                <button type="button" className={`btn follow-btn ${followingIds.includes(active.other.id) ? "btn-secondary" : "btn-primary"}`} style={{ padding: "6px 12px", fontSize: 13 }} aria-pressed={followingIds.includes(active.other.id)} aria-label={followingIds.includes(active.other.id) ? "Following. Tap to unfollow" : "Follow"} onClick={toggleFollowChat}>
                  {followingIds.includes(active.other.id) ? <UserCheck size={16} /> : <UserPlus size={16} />}
                  <span className="follow-text">{followingIds.includes(active.other.id) ? "Following" : "Follow"}</span>
                </button>
              )}
              <button type="button" className="btn btn-ghost btn-icon hide-narrow" aria-label="Search in chat" onClick={() => setSearching((v) => !v)}>
                <Search size={20} strokeWidth={1.8} />
              </button>
              <div style={{ position: "relative" }}>
                <button type="button" className="btn btn-ghost btn-icon" aria-label="Chat options" onClick={() => setHeadMenu((v) => !v)}>
                  <MoreHorizontal size={20} />
                </button>
                {headMenu && (
                  <div className="menu head-menu" role="menu">
                    <button type="button" role="menuitem" className="menu-narrow-only" onClick={() => { setHeadMenu(false); setSearching(true); }}>
                      <Search size={14} /> Search in chat
                    </button>
                    <button type="button" role="menuitem" onClick={() => setPrefs({ pinned: !active.pinned })}>
                      <Pin size={14} /> {active.pinned ? "Unpin chat" : "Pin chat"}
                    </button>
                    {folders.map((f) => (
                      <button key={f.id} type="button" role="menuitem" onClick={() => toggleInFolder(f)}>
                        <FolderPlus size={14} /> {f.chats.includes(active.id) ? `Remove from ${f.name}` : `Add to ${f.name}`}
                      </button>
                    ))}
                    <button type="button" role="menuitem" onClick={() => setPrefs({ locked: !active.locked })}>
                      <LockKeyhole size={14} /> {active.locked ? "Unlock chat" : "Lock chat"}
                    </button>
                    <button type="button" role="menuitem" onClick={() => setPrefs({ muted: !active.muted })}>
                      <BellOff size={14} /> {active.muted ? "Unmute notifications" : "Mute notifications"}
                    </button>
                    <button type="button" role="menuitem" onClick={() => setPrefs({ archived: !active.archived })}>
                      <Archive size={14} /> {active.archived ? "Unarchive chat" : "Archive chat"}
                    </button>
                    {!isGroup && (
                      <button type="button" role="menuitem" onClick={() => { setHeadMenu(false); setShowGift(true); }}>
                        <GiftIcon size={14} /> Send a gift
                      </button>
                    )}
                    {!isGroup && (
                      <button type="button" role="menuitem" onClick={toggleBlock}>
                        <Ban size={14} /> {blockedIds.includes(active.other.id) ? "Unblock" : "Block"} {active.other.displayName.split(" ")[0]}
                      </button>
                    )}
                    {!active.encrypted && keyState === "ready" && (
                      <button type="button" role="menuitem" onClick={turnOnEncryption}>
                        <Lock size={14} /> Turn on end-to-end encryption
                      </button>
                    )}
                    {active.encrypted && !isGroup && (
                      <button type="button" role="menuitem" onClick={verifyCode}>
                        <Lock size={14} /> Verify security code
                      </button>
                    )}
                    <div className="menu-label text-muted">
                      <Timer size={14} /> Disappearing messages
                    </div>
                    {DISAPPEAR.map((d) => (
                      <button key={d.label} type="button" role="menuitem" disabled={isGroup && false} onClick={() => setDisappearing(d.secs)}>
                        {d.secs === disappear ? "✓ " : "\u00a0\u00a0\u00a0"}
                        {d.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {isGroup && (
                <button type="button" className="btn btn-ghost btn-icon" aria-label="Group info" onClick={() => setShowInfo((v) => !v)}>
                  <Info size={20} strokeWidth={1.8} />
                </button>
              )}
              <button type="button" className="btn btn-ghost btn-icon" aria-label={isGroup ? "Group voice call" : "Voice call"} disabled={!!calls?.inCall} onClick={() => (isGroup ? calls?.startGroupCall(active.id, active.other.displayName, false) : calls?.startCall(active.id, false))}>
                <Phone size={20} strokeWidth={1.8} />
              </button>
              <button type="button" className="btn btn-ghost btn-icon" aria-label={isGroup ? "Group video call" : "Video call"} disabled={!!calls?.inCall} onClick={() => (isGroup ? calls?.startGroupCall(active.id, active.other.displayName, true) : calls?.startCall(active.id, true))}>
                <Video size={20} strokeWidth={1.8} />
              </button>
            </header>
            {isGroup && gActive && !calls?.inGroupCall && (
              <div role="status" style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 14px", background: "rgba(61,220,132,.15)" }}>
                <span style={{ flex: 1 }}>{gActive.video ? "📹" : "📞"} A group call is happening now ({gActive.count} in the call)</span>
                <button type="button" className="btn btn-primary" onClick={() => calls?.startGroupCall(active.id, active.other.displayName, gActive.video)}>
                  Join
                </button>
              </div>
            )}

            {searching && (
              <div className="search-panel">
                <input className="input" autoFocus placeholder="Search in this chat" aria-label="Search in this chat" value={searchQ} onChange={(e) => setSearchQ(e.target.value)} />
                {searchQ.trim().length >= 2 && shownResults.length === 0 && <p className="text-muted">No messages found.</p>}
                {shownResults.map((r) => (
                  <button key={r.id} type="button" className="row" onClick={() => jumpTo(r.id)}>
                    <div className="row-main">
                      <div className="row-top">
                        <span>{r.mine ? "You" : r.sender}</span>
                        <span className="row-time text-muted">{shortTime(r.at)}</span>
                      </div>
                      <div className="row-preview text-muted">{r.body}</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
            {pinned && (
              <div className="pinned-banner">
                <button type="button" onClick={() => jumpTo(pinned.id)} aria-label="Go to pinned message">
                  <Pin size={14} /> <span>{pinned.body}</span>
                </button>
                <button type="button" className="btn btn-ghost btn-icon" aria-label="Unpin message" onClick={() => pinMessage(null)}>
                  <PinOff size={14} />
                </button>
              </div>
            )}
            {disappear && (
              <div className="disappear-banner text-muted">
                <Timer size={14} /> New messages disappear after {disappearLabel(disappear)}
              </div>
            )}
            <div
              className={`thread wp-${wallpaper}`}
              role="log"
              aria-live="polite"
              ref={thread}
              onScroll={(e) => {
                const t = e.currentTarget;
                stickToBottom.current = t.scrollHeight - t.scrollTop - t.clientHeight < 240;
              }}
              onLoadCapture={(e) => {
                if (stickToBottom.current && e.target instanceof HTMLImageElement) thread.current?.scrollTo({ top: thread.current.scrollHeight });
              }}
              onLoadedMetadataCapture={() => {
                if (stickToBottom.current) thread.current?.scrollTo({ top: thread.current.scrollHeight });
              }}
              onClick={() => setMenuFor(null)} style={{ fontSize: me?.settings?.fontSize === "large" ? 18 : me?.settings?.fontSize === "small" ? 13 : undefined }}>
              {messages.length === 0 && <p className="text-muted">No messages yet. Say hello.</p>}
              {messages.map((m) => (
                <div key={m.id} id={`msg-${m.id}`} className={`msg ${m.mine ? "mine" : ""}`}>
                  <div className={`bubble ${m.mine ? "mine" : ""} ${m.deleted ? "deleted" : ""}`}>
                    {isGroup && !m.mine && <strong className="sender">
                        {m.sender}
                        {m.senderVerified && <VerifiedBadge size={13} />}
                      </strong>}
                    {m.forwarded && !m.deleted && (
                      <div className="text-muted" style={{ fontSize: 12 }}>
                        <Forward size={12} /> Forwarded
                      </div>
                    )}
                    {m.replyTo && !m.deleted && (
                      <div className="quote">
                        <strong>{m.replyTo.mine ? "You" : isGroup ? "Reply" : active.other.displayName}</strong>
                        <div>{m.replyTo.deleted ? "Message deleted" : m.replyTo.enc ? (plain[-m.id]?.locked ? "🔒 Locked" : (plain[-m.id]?.text ?? "…")) : m.replyTo.body}</div>
                      </div>
                    )}
                    {m.deleted ? <em>This message was deleted</em> : null}
                    {m.viewOnce && !m.deleted && <ViewOnce m={m} />}
                    {m.attachment && !m.viewOnce &&
                      (m.enc ? (
                        plain[m.id]?.file ? <EncAttachment convId={activeId!} attachmentId={m.attachment.id} file={plain[m.id].file!} /> : <em>🔒 Attachment</em>
                      ) : (
                        <AttachmentView a={m.attachment} />
                      ))}
                    {m.poll && !m.deleted && (
                      <div className="poll" role="group" aria-label={`Poll: ${m.poll.question}`}>
                        <strong>📊 {m.poll.question}</strong>
                        <small className="text-muted">{m.poll.multi ? "Select one or more" : "Select one"}</small>
                        {m.poll.options.map((o, i) => {
                          const pct = m.poll!.voters ? Math.round((o.votes / m.poll!.voters) * 100) : 0;
                          return (
                            <button key={i} type="button" className={`poll-opt ${o.mine ? "mine" : ""}`} aria-pressed={o.mine} onClick={() => votePoll(m, i)}>
                              <i style={{ width: `${pct}%` }} />
                              <span>
                                {o.mine ? "✓ " : ""}
                                {o.text}
                              </span>
                              <b>{o.votes}</b>
                            </button>
                          );
                        })}
                        <small className="text-muted">
                          {m.poll.voters} {m.poll.voters === 1 ? "vote" : "votes"}
                        </small>
                      </div>
                    )}
                    {!m.deleted && !m.poll && !m.viewOnce && (m.enc ? (plain[m.id]?.locked ? <em>🔒 Can’t open this message on this device</em> : (plain[m.id]?.text ?? "")) : withMentions(m.body))}
                    {translations[m.id] && (
                      <div className="quote" style={{ marginTop: 6 }}>
                        <small className="text-muted">🌐 {LANGUAGES.find((l) => l[0] === translations[m.id].to)?.[1] ?? translations[m.id].to}</small>
                        <div>{translations[m.id].text}</div>
                      </div>
                    )}
                    {m.auto && !m.deleted && <small className="text-muted" style={{ display: "block" }}>🤖 Auto-reply</small>}
                    <div className="meta" style={{ justifyContent: m.mine ? "flex-end" : "flex-start" }}>
                      {m.starred && <Star size={12} fill="currentColor" aria-label="Starred" />}
                      {m.edited && !m.deleted && <span>edited</span>}
                      {m.expiresAt && !m.deleted && <Timer size={12} aria-label="Disappearing message" />}
                      {shortTime(m.at)}
                      {m.mine && !m.deleted && (m.read ? <CheckCheck size={14} className="tick-read" aria-label="Read" /> : m.delivered ? <CheckCheck size={14} aria-label="Delivered" /> : <Check size={14} aria-label="Sent" />)}
                    </div>
                  </div>
                  {m.reactions.length > 0 && (
                    <div className="reactions">
                      {m.reactions.map((r) => (
                        <button key={r.emoji} type="button" data-r={reaction(r.emoji)?.name} className={r.mine ? "mine" : ""} aria-pressed={r.mine} aria-label={`${reaction(r.emoji)?.label ?? r.emoji}, ${r.count}`} onClick={() => react(m, r.emoji)}>
                          <ReactionIcon emoji={r.emoji} size={15} />
                          {r.count > 1 ? <b>{r.count}</b> : null}
                        </button>
                      ))}
                    </div>
                  )}
                  {!m.deleted && (
                    <div className="msg-actions">
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        aria-label="Message actions"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMenuFor(menuFor === m.id ? null : m.id);
                        }}
                      >
                        <MoreHorizontal size={16} />
                      </button>
                      {menuFor === m.id && (
                        <div className="menu" role="menu" onClick={(e) => e.stopPropagation()}>
                          <div className="emoji-row">
                            {REACTIONS.map((emoji) => {
                              const on = m.reactions.some((r) => r.mine && r.emoji === emoji);
                              return (
                                <button key={emoji} type="button" role="menuitemcheckbox" aria-checked={on} data-r={reaction(emoji)?.name} title={reaction(emoji)?.label} aria-label={reaction(emoji)?.label} onClick={() => react(m, emoji)}>
                                  <ReactionIcon emoji={emoji} size={20} />
                                </button>
                              );
                            })}
                          </div>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setReplyTo(m);
                              setMenuFor(null);
                            }}
                          >
                            <CornerUpLeft size={14} /> Reply
                          </button>
                          {!m.enc && (
                            <button type="button" role="menuitem" onClick={() => pinMessage(pinned?.id === m.id ? null : m)}>
                              {pinned?.id === m.id ? <PinOff size={14} /> : <Pin size={14} />} {pinned?.id === m.id ? "Unpin" : "Pin to top"}
                            </button>
                          )}
                          {textOf(m) && !m.poll && (
                            <button type="button" role="menuitem" onClick={() => { setMenuFor(null); setTrErr(""); setTrFor(m); }}>
                              <Languages size={14} /> Translate
                            </button>
                          )}
                          <button type="button" role="menuitem" onClick={() => { setMenuFor(null); setRemindMsg(""); setRemindFor(m); }}>
                            <BellRing size={14} /> Remind me
                          </button>
                          <button type="button" role="menuitem" onClick={() => star(m)}>
                            <Star size={14} /> {m.starred ? "Unstar" : "Star"}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setForwarding(m);
                              setMenuFor(null);
                            }}
                          >
                            <Forward size={14} /> Forward
                          </button>
                          {m.mine && textOf(m) && (
                            <button type="button" role="menuitem" onClick={() => startEdit(m)}>
                              <Pencil size={14} /> Edit
                            </button>
                          )}
                          {m.mine && (
                            <button type="button" role="menuitem" onClick={() => remove(m)}>
                              <Trash2 size={14} /> Delete for everyone
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
              {outbox.filter((o) => o.convId === activeId).map((o) => (
                <div key={o.clientId} className="msg mine">
                  <div className="bubble mine" style={{ opacity: 0.75 }}>
                    {convs.find((c) => c.id === activeId)?.encrypted ? "🔒 Secure message" : o.body}
                    <div className="meta" style={{ justifyContent: "flex-end" }}>
                      <Clock size={12} aria-label="Waiting to send" /> Waiting for internet…
                    </div>
                  </div>
                </div>
              ))}
              {peer?.typing && (
                <div className="typing" aria-label="Someone is typing">
                  <i />
                  <i />
                  <i />
                </div>
              )}
            </div>

            {error && (
              <p role="alert" style={{ margin: 0, padding: "4px 16px", color: "var(--danger)", fontSize: 13 }}>
                {error}
              </p>
            )}
            {editing && (
              <div className="reply-bar">
                <div>
                  <strong>Editing message</strong>
                  <div className="text-muted">{textOf(editing).slice(0, 100)}</div>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon"
                  aria-label="Cancel edit"
                  onClick={() => {
                    setEditing(null);
                    setDraft("");
                  }}
                >
                  <X size={16} />
                </button>
              </div>
            )}
            {replyTo && (
              <div className="reply-bar">
                <div>
                  <strong>Replying to {replyTo.mine ? "yourself" : isGroup ? replyTo.sender : active.other.displayName}</strong>
                  <div className="text-muted">{textOf(replyTo).slice(0, 100) || (replyTo.attachment ? "Attachment" : "")}</div>
                </div>
                <button type="button" className="btn btn-ghost btn-icon" aria-label="Cancel reply" onClick={() => setReplyTo(null)}>
                  <X size={16} />
                </button>
              </div>
            )}
            {(() => {
              const last = messages[messages.length - 1];
              if (!last || last.mine || last.deleted || last.poll || last.viewOnce || draft.trim() || pending.length || editing) return null;
              const sug = smartReplies(textOf(last));
              return sug.length ? (
                <div className="chat-tabs" role="group" aria-label="Suggested replies" style={{ padding: "0 12px 6px" }}>
                  {sug.map((s) => (
                    <button key={s} type="button" onClick={() => setDraft(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              ) : null;
            })()}
            <PendingFiles files={pending} onRemove={(i) => setPending((p) => p.filter((_, j) => j !== i))} />
            {pending.length === 1 && pending[0].type.startsWith("image/") && !active.encrypted && (
              <label className="check-row" style={{ padding: "0 14px 6px" }}>
                <input type="checkbox" checked={viewOnceNext} onChange={(e) => setViewOnceNext(e.target.checked)} /> <Eye size={14} /> View once (disappears after it is opened)
              </label>
            )}
            {schedOpen && (
              <div className="sched-pop" role="dialog" aria-label="Send later">
                <strong>
                  <Clock size={15} style={{ verticalAlign: "-2px" }} /> Send later
                </strong>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {presets().list.map(([l, v]) => (
                    <button key={l} type="button" className="chip" aria-pressed={schedAt === v} onClick={() => setSchedAt(v)}>
                      {l}
                    </button>
                  ))}
                </div>
                <input className="input" type="datetime-local" aria-label="Pick date and time" min={presets().now} value={schedAt} onChange={(e) => setSchedAt(e.target.value)} />
                {schedMsg && <small role="status">{schedMsg}</small>}
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="btn btn-primary" disabled={!schedAt || !draft.trim()} onClick={scheduleSend}>
                    Schedule
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => setSchedOpen(false)}>
                    Close
                  </button>
                </div>
              </div>
            )}
            <form className="composer" onSubmit={send}>
              <input
                ref={fileInput}
                type="file"
                hidden
                multiple
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = "";
                }}
              />
              {recording ? (
                <>
                  <span className="rec-live" role="status">
                    <i /> Recording… tap send to share
                  </span>
                  <button type="button" className="btn btn-ghost btn-icon" aria-label="Cancel recording" onClick={cancelRecord}>
                    <X size={20} />
                  </button>
                  <button type="button" className="btn btn-primary btn-icon" aria-label="Send voice note" onClick={toggleRecord}>
                    <Send size={18} />
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="btn btn-ghost btn-icon" aria-label="Attach a photo or file" disabled={busy} onClick={() => fileInput.current?.click()}>
                    <Paperclip size={20} strokeWidth={1.8} />
                  </button>
                  {!active.encrypted && (
                    <button type="button" className="btn btn-ghost btn-icon" aria-label="Create a poll" onClick={() => setPollOpen(true)}>
                      <BarChart3 size={20} strokeWidth={1.8} />
                    </button>
                  )}
                  {draft.startsWith("/") && !draft.includes(" ") && quick.some((r) => r.shortcut.startsWith(draft.slice(1).toLowerCase())) && (
                    <div className="quick-pop" role="listbox" aria-label="Quick replies">
                      {quick
                        .filter((r) => r.shortcut.startsWith(draft.slice(1).toLowerCase()))
                        .map((r) => (
                          <button key={r.id} type="button" role="option" aria-selected="false" onClick={() => setDraft(r.text)}>
                            <strong>/{r.shortcut}</strong>
                            <small>{r.text}</small>
                          </button>
                        ))}
                    </div>
                  )}
                  <input
                    className="input"
                    placeholder={busy ? (upPct > 0 && upPct < 100 ? `Uploading… ${upPct}%` : "Uploading…") : pending.length ? "Add a caption…" : `Message ${active.other.displayName.split(" ")[0]}`}
                    aria-label="Message"
                    value={draft}
                    maxLength={4000}
                    onChange={(e) => onType(e.target.value)}
                    onPaste={(e) => {
                      if (e.clipboardData.files.length) {
                        e.preventDefault();
                        addFiles(e.clipboardData.files);
                      }
                    }}
                  />
                  {draft.trim() && !pending.length && !editing && (
                    <button type="button" className="btn btn-ghost btn-icon" aria-label="Schedule this message" title="Send later" aria-pressed={schedOpen} onClick={() => { setSchedMsg(""); setSchedAt(""); setSchedOpen((v) => !v); }}>
                      <Clock size={20} strokeWidth={1.8} />
                    </button>
                  )}
                  {draft.trim() || pending.length ? (
                    <button type="submit" className="btn btn-primary btn-icon send-btn" aria-label="Send" title="Send">
                      <Send size={19} />
                    </button>
                  ) : (
                    <button type="button" className="btn btn-ghost btn-icon" aria-label="Record a voice note" disabled={busy} onClick={toggleRecord}>
                      <Mic size={20} strokeWidth={1.8} />
                    </button>
                  )}
                </>
              )}
            </form>
            {showInfo && isGroup && activeId && (
              <GroupPanel
                convId={activeId}
                encrypted={!!active.encrypted}
                onClose={() => setShowInfo(false)}
                onChanged={loadConvs}
                onLeft={() => {
                  setShowInfo(false);
                  setActiveId(null);
                  setMobileOpen(false);
                  loadConvs();
                }}
              />
            )}
          </>
        ) : (
          <div style={{ display: "grid", placeItems: "center", height: "100%" }} className="text-muted">
            <p>Select a chat, or start a new one.</p>
          </div>
        )}
      </section>
      {showProfile && <ProfilePanel keyState={keyState} onKeyState={setKeyState} onClose={() => setShowProfile(false)} onSaved={(u) => { setMe(u); loadConvs(); window.dispatchEvent(new CustomEvent("rc:profile-saved", { detail: u })); }} />}
      {searchAll && <SearchAll onOpen={openFromSearch} onClose={() => setSearchAll(false)} />}

      {trFor && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="Translate message" onClick={() => setTrFor(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Translate message</h2>
            <p className="text-muted" style={{ margin: 0 }}>“{textOf(trFor).slice(0, 120)}”</p>
            <label>
              Translate into{" "}
              <select className="input" value={trTo} onChange={(e) => setTrTo(e.target.value)} aria-label="Translate into">
                {LANGUAGES.map(([c, n]) => (
                  <option key={c} value={c}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            {!hasTranslateConsent() && (
              <label className="check-row">
                <input type="checkbox" checked={trAgree} onChange={(e) => setTrAgree(e.target.checked)} />
                <span>I agree that the text of this message is sent to the free MyMemory translation service when I tap Translate. Nothing is sent automatically.</span>
              </label>
            )}
            {trErr && <p role="status">{trErr}</p>}
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setTrFor(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" disabled={trBusy} onClick={runTranslate}>
                {trBusy ? "Translating…" : "Translate"}
              </button>
            </div>
          </div>
        </div>
      )}

      {remindFor && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="Remind me" onClick={() => setRemindFor(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Remind me about this message</h2>
            {(() => {
              const now = new Date();
              const at = (d: number, h: number) => { const x = new Date(now); x.setDate(x.getDate() + d); x.setHours(h, 0, 0, 0); return x; };
              const tonight = at(0, 20).getTime() > now.getTime() + 60_000 ? at(0, 20) : at(1, 20);
              return ([["In 1 hour", new Date(now.getTime() + 3_600_000)], ["Tonight 8pm", tonight], ["Tomorrow 9am", at(1, 9)], ["In 3 days", at(3, 9)], ["Next week", at(7, 9)]] as const).map(([label, when]) => (
                <button key={label} type="button" className="btn btn-secondary" style={{ justifyContent: "space-between" }} onClick={() => remindAt(remindFor, when)}>
                  <span>{label}</span>
                  <small className="text-muted">{when.toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}</small>
                </button>
              ));
            })()}
            {remindMsg && <p role="status">{remindMsg}</p>}
          </div>
        </div>
      )}

      {pollOpen && (
        <div className="modal-back" role="dialog" aria-modal="true" aria-label="Create a poll" onClick={() => setPollOpen(false)}>
          <div className="modal poll-modal" onClick={(e) => e.stopPropagation()}>
            <h2>Create a poll</h2>
            <input className="input" placeholder="Ask a question" aria-label="Poll question" maxLength={200} value={pollQ} onChange={(e) => setPollQ(e.target.value)} autoFocus />
            {pollOpts.map((o, i) => (
              <input key={i} className="input" placeholder={`Option ${i + 1}`} aria-label={`Option ${i + 1}`} maxLength={100} value={o} onChange={(e) => setPollOpts(pollOpts.map((x, j) => (j === i ? e.target.value : x)))} />
            ))}
            {pollOpts.length < 10 && (
              <button type="button" className="btn btn-ghost" onClick={() => setPollOpts([...pollOpts, ""])}>
                <Plus size={14} /> Add option
              </button>
            )}
            <label className="check-row">
              <input type="checkbox" checked={pollMulti} onChange={(e) => setPollMulti(e.target.checked)} /> Allow several answers
            </label>
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setPollOpen(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" disabled={!pollQ.trim() || pollOpts.filter((x) => x.trim()).length < 2} onClick={sendPoll}>
                Send poll
              </button>
            </div>
          </div>
        </div>
      )}

      {showStarred && (
        <StarredPanel
          onClose={() => setShowStarred(false)}
          onOpen={(id) => {
            setShowStarred(false);
            open(id);
          }}
        />
      )}
      {showFriends && <FriendsPanel onClose={() => setShowFriends(false)} onOpenProfile={(id) => setProfileId(id)} onChanged={() => api<{ incoming: unknown[] }>("/friends").then((r) => setFriendReqs(r.incoming.length)).catch(() => {})} />}
      {profileId && (
        <MemberProfile
          userId={profileId}
          onClose={() => setProfileId(null)}
          onMessage={(u, text) => {
            setProfileId(null);
            setShowFriends(false);
            void startChat(u).then(() => text && setDraft(text));
          }}
        />
      )}
      {showGift && active && active.kind === "direct" && (
        <aside className="group-panel" aria-label="Send a gift" style={{ position: "fixed", zIndex: 40 }}>
          <div className="pane-head">
            <h2>Send a gift</h2>
            <button type="button" className="btn btn-ghost btn-icon" aria-label="Close" onClick={() => setShowGift(false)}>
              <X size={20} />
            </button>
          </div>
          <div style={{ padding: 16 }}>
            <p className="text-muted">Reward {active.other.displayName.split(" ")[0]} with a flower, a diamond or a crown. It shows up in your chat.</p>
            <GiftTray toUserId={active.other.id} toName={active.other.displayName} conversationId={active.id} onSent={() => { void pull(); loadConvs(); }} />
          </div>
        </aside>
      )}
      {codeFor && (
        <aside className="group-panel" aria-label="Security code" style={{ position: "fixed", zIndex: 40 }}>
          <div className="pane-head">
            <h2>Security code</h2>
            <button type="button" className="btn btn-ghost btn-icon" aria-label="Close" onClick={() => setCodeFor(null)}>
              <X size={20} />
            </button>
          </div>
          <div style={{ padding: 16 }}>
            <p className="text-muted">If this code is the same on both phones, nobody has tampered with your encrypted chat. Compare it in person or on a call.</p>
            <pre style={{ fontSize: 20, lineHeight: 1.8, textAlign: "center" }}>{codeFor}</pre>
          </div>
        </aside>
      )}
      {forwarding && (
        <ForwardDialog
          message={forwarding}
          convs={convs}
          send={forwarding.enc || !forwarding.attachment ? (ids) => forwardText(forwarding, ids) : undefined}
          onClose={() => setForwarding(null)}
          onDone={() => {
            setForwarding(null);
            loadConvs();
            pull();
          }}
        />
      )}
    </div>
  );
}
