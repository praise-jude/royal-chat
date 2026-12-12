import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, FlatList, Image, ImageBackground, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { Archive, ArrowLeft, BarChart3, Eye, LockKeyhole, Ban, PinOff, BellOff, Camera, Clock, Check, CheckCheck, CornerUpLeft, Ellipsis, FileText, Forward, Image as ImageIcon, Info, Lock, Mic, Paperclip, Pencil, Phone, Pin, Search, Send, Star, Timer, Trash2, UserCheck, UserPlus, Video, X } from "lucide-react-native";
import { AttachmentView } from "@/components/attachments";
import VerifiedBadge from "@/components/VerifiedBadge";
import { useCall } from "@/components/CallProvider";
import ReactionIcon, { ReactionPill, reaction } from "@/components/ReactionIcon";
import { Avatar, Button, Grad, Header, IconButton, IconTile, Screen, T, inputStyle } from "@/components/ui";
import { API_URL, DISAPPEAR, REACTIONS, api, disappearLabel, presenceText, shortTime, uploadFile, type ChatMessage, type Conversation, type Peer } from "@/lib/api";
import { enableEncryption, loadChat, openMessages, safetyCode, sealText, type Plain } from "@/lib/e2e";
import { useKeys } from "@/lib/keys";
import { useWallpaper } from "@/lib/wallpaper";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

function Bubble({ m, other, group, token, plain, replyPlain, onLongPress, onVote, onReact }: { m: ChatMessage; other: string; group: boolean; token: string | null; plain?: Plain; replyPlain?: Plain; onLongPress: () => void; onVote: (i: number) => void; onReact: (emoji: string) => void }) {
  const { colors } = useTheme();
  const [viewing, setViewing] = useState(false);
  const align = { maxWidth: "80%" as const, alignSelf: m.mine ? ("flex-end" as const) : ("flex-start" as const) };
  const body = (
    <>
      {group && !m.mine && !m.deleted ? (
        <T semi size={12} style={{ color: "#9fb1ff", marginBottom: 2 }}>
          {m.sender}
          {m.senderVerified ? " ✔" : ""}
        </T>
      ) : null}
      {m.replyTo && !m.deleted ? (
        <View style={{ marginBottom: 6, paddingVertical: 4, paddingHorizontal: 8, borderLeftWidth: 3, borderLeftColor: "#9fb1ff", borderRadius: 6, backgroundColor: "rgba(255,255,255,0.12)" }}>
          <T semi size={12} style={m.mine ? { color: fixed.onAccent } : undefined}>
            {m.replyTo.mine ? "You" : group ? "Reply" : other}
          </T>
          <T size={13} numberOfLines={2} style={m.mine ? { color: fixed.onAccent } : { opacity: 0.8 }}>
            {m.replyTo.deleted ? "Message deleted" : m.replyTo.enc ? (replyPlain?.locked ? "🔒 Locked" : (replyPlain?.text ?? "…")) : m.replyTo.body}
          </T>
        </View>
      ) : null}
      {m.forwarded && !m.deleted ? (
        <T size={11} style={{ opacity: 0.7 }}>
          ↪ Forwarded
        </T>
      ) : null}
      {m.viewOnce && !m.deleted ? (
        m.mine ? (
          <T style={{ fontStyle: "italic", color: fixed.onAccent }}>📷 View once photo · {m.viewOnce.opened ? "opened" : "not opened yet"}</T>
        ) : m.attachment ? (
          <Pressable accessibilityRole="button" onPress={() => setViewing(true)} style={{ paddingVertical: 6 }}>
            <T semi>👁 Tap to view once</T>
          </Pressable>
        ) : (
          <T style={{ fontStyle: "italic", opacity: 0.8 }}>📷 Photo · opened</T>
        )
      ) : null}
      {m.attachment && !m.deleted && !m.viewOnce ? (
        m.enc ? (
          <T style={{ fontStyle: "italic", opacity: 0.8 }}>🔒 Encrypted attachment. Open it on the website.</T>
        ) : (
          <AttachmentView a={m.attachment} token={token} mine={m.mine} />
        )
      ) : null}
      {m.poll && !m.deleted ? (
        <View style={{ gap: 6, minWidth: 220 }}>
          <T semi style={m.mine ? { color: fixed.onAccent } : undefined}>
            📊 {m.poll.question}
          </T>
          <T size={11} style={{ opacity: 0.7 }}>
            {m.poll.multi ? "Select one or more" : "Select one"}
          </T>
          {m.poll.options.map((o, i) => {
            const pct = m.poll!.voters ? Math.round((o.votes / m.poll!.voters) * 100) : 0;
            return (
              <Pressable key={i} accessibilityRole="button" accessibilityState={{ selected: o.mine }} onPress={() => onVote(i)} style={{ overflow: "hidden", flexDirection: "row", justifyContent: "space-between", paddingVertical: 9, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: o.mine ? "#8fa2ff" : "rgba(160,176,255,0.35)" }}>
                <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${pct}%`, backgroundColor: "rgba(111,134,255,0.35)" }} />
                <T size={14} style={m.mine ? { color: fixed.onAccent } : undefined}>
                  {o.mine ? "✓ " : ""}
                  {o.text}
                </T>
                <T semi size={13} style={m.mine ? { color: fixed.onAccent } : undefined}>
                  {o.votes}
                </T>
              </Pressable>
            );
          })}
          <T size={11} style={{ opacity: 0.7 }}>
            {m.poll.voters} {m.poll.voters === 1 ? "vote" : "votes"}
          </T>
        </View>
      ) : null}
      {(m.deleted || m.body) && !m.poll && !m.viewOnce ? (
        <T style={[m.mine ? { color: fixed.onAccent } : undefined, m.deleted ? { fontStyle: "italic", opacity: 0.7 } : undefined]}>
          {m.deleted ? "This message was deleted" : m.enc ? (plain?.locked ? "🔒 Can’t open this message on this phone" : (plain?.text ?? "")) : m.body}
        </T>
      ) : null}
      <View style={{ flexDirection: "row", justifyContent: m.mine ? "flex-end" : "flex-start", alignItems: "center", gap: 4 }}>
        <T size={11} style={m.mine ? { color: fixed.onAccent, opacity: 0.8 } : { opacity: 0.6 }}>
          {m.starred ? "★ " : ""}
          {m.edited && !m.deleted ? "edited · " : ""}
          {m.expiresAt && !m.deleted ? "⏱ " : ""}
          {shortTime(m.at)}
        </T>
        {m.mine && !m.deleted ? (m.read ? <CheckCheck size={14} color={fixed.onAccent} /> : <Check size={14} color={fixed.onAccent} />) : null}
      </View>
    </>
  );
  return (
    <Pressable onLongPress={m.deleted ? undefined : onLongPress} style={[align, { gap: 2 }]}>
      {m.attachment && m.viewOnce ? (
        <Modal visible={viewing} transparent animationType="fade" onRequestClose={() => setViewing(false)}>
          <Pressable onPress={() => setViewing(false)} style={{ flex: 1, backgroundColor: "#000", alignItems: "center", justifyContent: "center" }}>
            <Image source={{ uri: `${API_URL}/api/attachments/${m.attachment.id}`, headers: token ? { authorization: `Bearer ${token}` } : undefined }} resizeMode="contain" style={{ width: "100%", height: "85%" }} />
            <T size={12} style={{ color: "#fff", marginTop: 8 }}>
              This picture disappears after you close it. Tap to close.
            </T>
          </Pressable>
        </Modal>
      ) : null}
      {m.mine ? (
        <Grad style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderBottomRightRadius: 6, opacity: m.deleted ? 0.6 : 1 }}>{body}</Grad>
      ) : (
        <View style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderBottomLeftRadius: 6, backgroundColor: colors.surfaceStrong }}>{body}</View>
      )}
      {m.reactions.length > 0 ? (
        <View style={{ flexDirection: "row", gap: 4, alignSelf: m.mine ? "flex-end" : "flex-start", marginTop: -4, paddingHorizontal: 6 }}>
          {m.reactions.map((r) => (
            <Pressable
              key={r.emoji}
              accessibilityRole="button"
              accessibilityLabel={`${reaction(r.emoji)?.label ?? r.emoji}, ${r.count}`}
              accessibilityState={{ selected: r.mine }}
              hitSlop={6}
              onPress={() => onReact(r.emoji)}
              style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.88 : 1 }] })}
            >
              <ReactionPill emoji={r.emoji} count={r.count} mine={r.mine} />
            </Pressable>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

export default function Conversation_() {
  const { id, draft: draftParam } = useLocalSearchParams<{ id: string; draft?: string }>();
  const router = useRouter();
  const { colors, mode } = useTheme();
  const { token } = useSession();
  const [conv, setConv] = useState<Conversation | null>(null);
  const textOf = (m: ChatMessage) => (m.enc ? (plain[m.id]?.locked ? "" : (plain[m.id]?.text ?? "")) : m.body);
  const other = conv?.other ?? null;
  const group = conv?.kind === "group";
  const calls = useCall();
  const [attachSheet, setAttachSheet] = useState(false);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recStart = useRef(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [peer, setPeer] = useState<Peer | null>(null);
  const [pinned, setPinned] = useState<{ id: number; body: string } | null>(null);
  const [pollOpen, setPollOpen] = useState(false);
  const [viewOnceNext, setViewOnceNext] = useState(false);
  const [needPin, setNeedPin] = useState(false);
  const [pin, setPin] = useState("");
  const [pinErr, setPinErr] = useState("");
  const [pollQ, setPollQ] = useState("");
  const [pollOpts, setPollOpts] = useState(["", ""]);
  const [pollMulti, setPollMulti] = useState(false);
  const [pollErr, setPollErr] = useState("");
  const [draft, setDraft] = useState(draftParam ?? "");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [sheet, setSheet] = useState<ChatMessage | null>(null);
  const [error, setError] = useState("");
  const keys = useKeys();
  const wallpaper = useWallpaper();
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const { me } = useSession();
  const [plain, setPlain] = useState<Record<number, Plain>>({});
  const [disappear, setDisappear] = useState<number | null>(null);
  const [menu, setMenu] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchQ, setSearchQ] = useState("");
  const [serverHits, setServerHits] = useState<{ id: number; mine: boolean; sender: string; body: string; at: string }[]>([]);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [schedOpen, setSchedOpen] = useState(false);
  const [schedNote, setSchedNote] = useState("");
  const [forwarding, setForwarding] = useState<ChatMessage | null>(null);
  const [allConvs, setAllConvs] = useState<Conversation[]>([]);
  const [fwdSel, setFwdSel] = useState<string[]>([]);
  const [codeFor, setCodeFor] = useState<string | null>(null);
  const list = useRef<FlatList<ChatMessage>>(null);
  const lastTyping = useRef(0);

  const loadConv = useCallback(() => {
    api<{ conversations: Conversation[] }>("/conversations", { token })
      .then((r) => {
        setAllConvs(r.conversations);
        setConv(r.conversations.find((c) => c.id === id) ?? null);
      })
      .catch(() => {});
  }, [id, token]);
  useEffect(() => {
    const t = setTimeout(loadConv, 0);
    return () => clearTimeout(t);
  }, [loadConv]);

  const pull = useCallback(async () => {
    try {
      const r = await api<{ messages: ChatMessage[]; peer: Peer; disappearSecs: number | null; pinned?: { id: number; body: string } | null }>(`/conversations/${id}/messages`, { token });
      setMessages(r.messages);
      setPinned(r.pinned ?? null);
      setPeer(r.peer);
      setDisappear(r.disappearSecs);
      void openMessages(id, r.messages).then(setPlain);
    } catch (e) {
      if ((e as { status?: number }).status === 423) setNeedPin(true);
      if ((e as { status?: number }).status === 404) setError("This conversation doesn't exist.");
    }
  }, [id, token]);

  // Refresh every 1.5s while the screen is open (messages, ticks, reactions, typing, presence).
  useEffect(() => {
    const first = setTimeout(pull, 0);
    const t = setInterval(pull, 1500);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [pull, keys.state]);

  function onType(v: string) {
    setDraft(v);
    if (v && Date.now() - lastTyping.current > 2000) {
      lastTyping.current = Date.now();
      api(`/conversations/${id}/typing`, { token, method: "POST", body: {} }).catch(() => {});
    }
  }

  useEffect(() => {
    api<{ blocked: { id: string }[] }>("/blocks", { token })
      .then((r) => setBlockedIds(r.blocked.map((b) => b.id)))
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    api<{ following: { id: string }[] }>("/follow", { token })
      .then((r) => setFollowingIds(r.following.map((f) => f.id)))
      .catch(() => {});
  }, [token]);

  async function toggleFollowChat() {
    if (!conv || group) return;
    const now = followingIds.includes(conv.other.id);
    try {
      await api(`/follow/${conv.other.id}`, { token, method: now ? "DELETE" : "PUT" });
      setFollowingIds((ids) => (now ? ids.filter((i) => i !== conv.other.id) : [...ids, conv.other.id]));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function toggleBlock() {
    setMenu(false);
    if (!conv || group) return;
    const now = blockedIds.includes(conv.other.id);
    const run = async () => {
      try {
        await api(`/blocks/${conv.other.id}`, { token, method: now ? "DELETE" : "PUT" });
        setBlockedIds((ids) => (now ? ids.filter((i) => i !== conv.other.id) : [...ids, conv.other.id]));
      } catch (e) {
        setError((e as Error).message);
      }
    };
    if (now) void run();
    else Alert.alert(`Block ${conv.other.displayName}?`, "They won't be able to message or call you.", [{ text: "Cancel", style: "cancel" }, { text: "Block", style: "destructive", onPress: run }]);
  }

  function schedulePresets() {
    const now = new Date();
    const at = (d: number, h: number) => {
      const x = new Date(now);
      x.setDate(x.getDate() + d);
      x.setHours(h, 0, 0, 0);
      return x;
    };
    const tonight = at(0, 20).getTime() > now.getTime() + 60_000 ? at(0, 20) : at(1, 20);
    return [
      ["In 1 hour", new Date(now.getTime() + 3_600_000)],
      ["Tonight 8pm", tonight],
      ["Tomorrow 9am", at(1, 9)],
      ["Tomorrow 6pm", at(1, 18)],
      ["In 3 days", at(3, 9)],
    ] as const;
  }

  async function scheduleAt(when: Date) {
    const text = draft.trim();
    if (!text) return;
    try {
      await api("/scheduled", { token, body: { conversationId: id, body: await wire(text), sendAt: when.toISOString(), replyTo: replyTo?.id } });
      setDraft("");
      setReplyTo(null);
      setSchedNote("Scheduled ✓ Manage it in Settings → Scheduled messages.");
      setTimeout(() => setSchedOpen(false), 1500);
    } catch (e) {
      setSchedNote((e as Error).message);
    }
  }

  const wire = (t: string) => (conv?.encrypted ? sealText(id, { t }) : Promise.resolve(t));

  async function submit() {
    const body = draft.trim();
    if (!body) return;
    if (editing) {
      const target = editing;
      setEditing(null);
      setDraft("");
      try {
        await api(`/conversations/${id}/messages/${target.id}`, { token, method: "PATCH", body: { body: await wire(body) } });
        await pull();
      } catch (e) {
        setEditing(target);
        setDraft(body);
        setError((e as Error).message);
      }
      return;
    }
    const reply = replyTo;
    setDraft("");
    setReplyTo(null);
    setError("");
    try {
      await api(`/conversations/${id}/messages`, { token, body: { body: await wire(body), replyTo: reply?.id } });
      await pull();
    } catch (e) {
      setDraft(body);
      setReplyTo(reply);
      setError((e as Error).message);
    }
  }

  async function react(m: ChatMessage, emoji: string) {
    setSheet(null);
    const mineNow = m.reactions.find((r) => r.mine)?.emoji;
    await api(`/conversations/${id}/messages/${m.id}/reaction`, {
      token,
      method: "PUT",
      body: { emoji: mineNow === emoji ? null : emoji },
    }).catch((e) => setError((e as Error).message));
    pull();
  }

  function remove(m: ChatMessage) {
    setSheet(null);
    Alert.alert("Delete for everyone?", "The message is removed for both of you.", [
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await api(`/conversations/${id}/messages/${m.id}`, { token, method: "DELETE" }).catch((e) => setError((e as Error).message));
          pull();
        },
      },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  async function sendAttachment(file: { uri: string; name: string; mime: string }, durationMs?: number) {
    if (conv?.encrypted) {
      setError("Photos, files and voice notes in secure chats aren't on the phone yet. Use the website for those.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const att = await uploadFile(token, id, file, durationMs);
      const vo = viewOnceNext && file.mime.startsWith("image/");
      await api(`/conversations/${id}/messages`, { token, body: { attachmentId: att.id, replyTo: replyTo?.id, viewOnce: vo || undefined } });
      if (vo) setViewOnceNext(false);
      setReplyTo(null);
      await pull();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function vote(m: ChatMessage, option: number) {
    await api(`/conversations/${id}/messages/${m.id}/vote`, { token, body: { option } }).catch((e) => setError((e as Error).message));
    pull();
  }

  async function pinMessage(m: ChatMessage | null) {
    setSheet(null);
    try {
      if (m) await api(`/conversations/${id}/pin`, { token, method: "PUT", body: { messageId: m.id } });
      else await api(`/conversations/${id}/pin`, { token, method: "DELETE" });
      pull();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function sendPoll() {
    setPollErr("");
    try {
      await api(`/conversations/${id}/polls`, { token, body: { question: pollQ, options: pollOpts, multi: pollMulti } });
      setPollOpen(false);
      setPollQ("");
      setPollOpts(["", ""]);
      setPollMulti(false);
      pull();
    } catch (e) {
      setPollErr((e as Error).message);
    }
  }

  async function star(m: ChatMessage) {
    setSheet(null);
    await api(`/conversations/${id}/messages/${m.id}/star`, { token, method: m.starred ? "DELETE" : "PUT" }).catch((e) => setError((e as Error).message));
    pull();
  }

  function startEdit(m: ChatMessage) {
    setSheet(null);
    setReplyTo(null);
    setEditing(m);
    setDraft(textOf(m));
  }

  async function startForward(m: ChatMessage) {
    setSheet(null);
    setFwdSel([]);
    setForwarding(m);
  }

  async function sendForward() {
    const m = forwarding;
    if (!m) return;
    try {
      if (m.enc || !m.attachment) {
        const text = textOf(m);
        if (!text) throw new Error("Files and voice notes from secure chats can't be forwarded.");
        for (const cid of fwdSel) {
          const target = allConvs.find((c) => c.id === cid);
          await api(`/conversations/${cid}/messages`, { token, body: { body: target?.encrypted ? await sealText(cid, { t: text }) : text, forwarded: true } });
        }
      } else {
        await api("/forward", { token, body: { messageId: m.id, conversationIds: fwdSel } });
      }
      setForwarding(null);
    } catch (e) {
      setForwarding(null);
      setError((e as Error).message);
    }
  }

  async function unlockChats() {
    setPinErr("");
    try {
      await api("/me/chat-lock/unlock", { token, body: { pin } });
      setPin("");
      setNeedPin(false);
      loadConv();
      pull();
    } catch (e) {
      setPinErr((e as Error).message);
    }
  }

  async function prefs(patch: { pinned?: boolean; muted?: boolean; archived?: boolean; locked?: boolean }) {
    setMenu(false);
    try {
      await api(`/conversations/${id}/prefs`, { token, method: "PATCH", body: patch });
      if (patch.archived) router.back();
      else loadConv();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function setDisappearing(secs: number | null) {
    setMenu(false);
    try {
      await api(`/conversations/${id}`, { token, method: "PATCH", body: { disappearSecs: secs } });
      await pull();
      loadConv();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function turnOnEncryption() {
    setMenu(false);
    Alert.alert(
      "Turn on end-to-end encryption?",
      "New messages will be readable only by the people in this chat, not even by our server. This can't be turned off. Photos and files in secure chats aren't on the phone yet.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Turn on",
          onPress: async () => {
            try {
              await enableEncryption(id);
              loadConv();
              await pull();
            } catch (e) {
              setError((e as Error).message);
            }
          },
        },
      ],
    );
  }

  async function verifyCode() {
    setMenu(false);
    try {
      const { info } = await loadChat(id, true);
      const mine = info.members.find((x) => x.id === me?.id)?.publicKey;
      const theirs = info.members.find((x) => x.id !== me?.id)?.publicKey;
      if (mine && theirs) setCodeFor(safetyCode(mine, theirs));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  useEffect(() => {
    if (!searching || searchQ.trim().length < 2 || conv?.encrypted) return;
    const t = setTimeout(() => {
      api<{ results: typeof serverHits }>(`/conversations/${id}/search?q=${encodeURIComponent(searchQ.trim())}`, { token })
        .then((r) => setServerHits(r.results))
        .catch(() => setServerHits([]));
    }, 250);
    return () => clearTimeout(t);
  }, [searching, searchQ, id, token, conv?.encrypted]);
  const hits =
    searchQ.trim().length < 2
      ? []
      : conv?.encrypted
        ? messages
            .filter((m) => !m.deleted && textOf(m).toLowerCase().includes(searchQ.trim().toLowerCase()))
            .slice(-30)
            .reverse()
            .map((m) => ({ id: m.id, mine: m.mine, sender: m.sender, body: textOf(m).slice(0, 200), at: m.at }))
        : serverHits;

  function jumpTo(mid: number) {
    const i = messages.findIndex((m) => m.id === mid);
    if (i < 0) {
      setError("That message is older than the 200 most recent ones.");
      return;
    }
    setSearching(false);
    list.current?.scrollToIndex({ index: i, animated: true, viewPosition: 0.5 });
  }

  async function pickPhoto(camera: boolean) {
    setAttachSheet(false);
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError(camera ? "Allow camera access in Settings to take photos." : "Allow photo access in Settings to share pictures.");
      return;
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.8 };
    const r = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    const a = r.canceled ? null : r.assets[0];
    if (a) await sendAttachment({ uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, mime: a.mimeType ?? "image/jpeg" });
  }

  async function pickFile() {
    setAttachSheet(false);
    const r = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    const a = r.canceled ? null : r.assets[0];
    if (a) await sendAttachment({ uri: a.uri, name: a.name, mime: a.mimeType ?? "application/octet-stream" });
  }

  async function startRecording() {
    const perm = await AudioModule.requestRecordingPermissionsAsync();
    if (!perm.granted) {
      setError("Allow microphone access in Settings to record voice notes.");
      return;
    }
    try {
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      recStart.current = Date.now();
      setRecording(true);
    } catch {
      setError("Couldn't start recording.");
    }
  }

  async function stopRecording(send: boolean) {
    setRecording(false);
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
      const uri = recorder.uri;
      const ms = Date.now() - recStart.current;
      if (send && uri && ms > 500) await sendAttachment({ uri, name: "voice-note.m4a", mime: "audio/mp4" }, ms);
    } catch {
      setError("Couldn't save the recording.");
    }
  }

  const name = other?.displayName ?? "Chat";
  const subtitle = group ? (peer?.typing ? `${peer.typingNames.join(", ") || "Someone"} typing…` : `${conv?.memberCount ?? ""} members`) : peer ? presenceText(peer) : "";
  return (
    <Screen edges={["top", "bottom"]}>
      <Header
        left={
          <>
            <IconButton label="Back" onPress={() => router.back()}>
              <ArrowLeft size={22} color={colors.text} />
            </IconButton>
            <Avatar initials={name.slice(0, 2).toUpperCase()} size={38} online={group ? false : peer?.online} />
            <View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <T heavy>
                  {name}
                  {conv?.encrypted ? " 🔒" : ""}
                </T>
                {conv?.other.verified ? <VerifiedBadge /> : null}
              </View>
              {subtitle ? (
                <T size={12} style={peer?.typing || (!group && peer?.online) ? { color: fixed.online } : { opacity: 0.6 }}>
                  {subtitle}
                </T>
              ) : null}
            </View>
          </>
        }
        right={
          <>
            {!group && conv ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={followingIds.includes(conv.other.id) ? "Following. Tap to unfollow" : "Follow"}
                accessibilityState={{ selected: followingIds.includes(conv.other.id) }}
                onPress={toggleFollowChat}
                style={{ width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: followingIds.includes(conv.other.id) ? "rgba(255,255,255,0.15)" : "#6f6cff" }}
              >
                {followingIds.includes(conv.other.id) ? <UserCheck size={17} color="#fff" /> : <UserPlus size={17} color="#fff" />}
              </Pressable>
            ) : null}
            <IconButton label="Search in chat" onPress={() => setSearching((v) => !v)}>
              <Search size={22} color={colors.accentText} strokeWidth={1.8} />
            </IconButton>
            <IconButton label="Chat options" onPress={() => setMenu(true)}>
              <Ellipsis size={22} color={colors.accentText} strokeWidth={1.8} />
            </IconButton>
            {group ? (
              <IconButton label="Group info" onPress={() => router.push(`/group/${id}`)}>
                <Info size={22} color={colors.accentText} strokeWidth={1.8} />
              </IconButton>
            ) : null}
            <IconButton label={group ? "Group voice call" : "Voice call"} disabled={!group && !!calls?.inCall} onPress={() => (group ? router.push({ pathname: "/group-call/[id]", params: { id, video: "0", title: other?.displayName ?? "Group" } }) : calls?.startCall(id, false))}>
              <Phone size={22} color={colors.accentText} strokeWidth={1.8} />
            </IconButton>
            <IconButton label={group ? "Group video call" : "Video call"} disabled={!group && !!calls?.inCall} onPress={() => (group ? router.push({ pathname: "/group-call/[id]", params: { id, video: "1", title: other?.displayName ?? "Group" } }) : calls?.startCall(id, true))}>
              <Video size={22} color={colors.accentText} strokeWidth={1.8} />
            </IconButton>
          </>
        }
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <LinearGradient colors={[...wallpaper.colors]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        {wallpaper.doodle ? <ImageBackground source={require("../../../assets/doodle.png")} resizeMode="repeat" style={StyleSheet.absoluteFill} imageStyle={{ opacity: 0.9 }} /> : null}
        {pinned ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: "rgba(111,134,255,0.16)" }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go to pinned message" onPress={() => jumpTo(pinned.id)} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Pin size={14} color={colors.text} />
              <T size={13} numberOfLines={1} style={{ flex: 1 }}>
                {pinned.body}
              </T>
            </Pressable>
            <IconButton label="Unpin message" onPress={() => pinMessage(null)}>
              <PinOff size={16} color={colors.text} />
            </IconButton>
          </View>
        ) : null}
        {searching ? (
          <View style={{ paddingHorizontal: 12, gap: 6, maxHeight: 240 }}>
            <TextInput accessibilityLabel="Search in this chat" autoFocus value={searchQ} onChangeText={setSearchQ} placeholder="Search in this chat" placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={inputStyle(colors)} />
            <FlatList
              data={hits}
              keyboardShouldPersistTaps="handled"
              keyExtractor={(h) => String(h.id)}
              renderItem={({ item: h }) => (
                <Pressable accessibilityRole="button" onPress={() => jumpTo(h.id)} style={{ paddingVertical: 8 }}>
                  <T semi size={12}>
                    {h.mine ? "You" : h.sender} · {shortTime(h.at)}
                  </T>
                  <T muted numberOfLines={2}>
                    {h.body}
                  </T>
                </Pressable>
              )}
              ListEmptyComponent={searchQ.trim().length >= 2 ? <T muted>No messages found.</T> : undefined}
            />
          </View>
        ) : null}
        {disappear ? (
          <T muted size={12} style={{ textAlign: "center", paddingVertical: 4 }}>
            ⏱ New messages disappear after {disappearLabel(disappear)}
          </T>
        ) : null}
        <FlatList
          ref={list}
          onScrollToIndexFailed={() => {}}
          data={messages}
          keyExtractor={(m) => String(m.id)}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
          ListEmptyComponent={<T muted>No messages yet. Say hello.</T>}
          ListFooterComponent={
            peer?.typing ? (
              <View style={{ alignSelf: "flex-start", flexDirection: "row", gap: 4, padding: 13, borderRadius: 18, backgroundColor: colors.surfaceStrong }}>
                {[0, 1, 2].map((i) => (
                  <View key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.text, opacity: 0.45 }} />
                ))}
              </View>
            ) : undefined
          }
          renderItem={({ item }) => <Bubble m={item} other={name} group={group} token={token} plain={plain[item.id]} replyPlain={plain[-item.id]} onLongPress={() => setSheet(item)} onVote={(o) => vote(item, o)} onReact={(e) => void react(item, e)} />}
        />
        {error ? (
          <T size={13} style={{ color: "#ff6b7a", paddingHorizontal: 16 }}>
            {error}
          </T>
        ) : null}
        {editing ? (
          <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: 12, padding: 8, gap: 8, borderLeftWidth: 3, borderLeftColor: "#6f86ff", borderRadius: 10, backgroundColor: colors.surface }}>
            <View style={{ flex: 1 }}>
              <T semi size={12}>
                Editing message
              </T>
              <T muted size={13} numberOfLines={1}>
                {textOf(editing)}
              </T>
            </View>
            <IconButton
              label="Cancel edit"
              onPress={() => {
                setEditing(null);
                setDraft("");
              }}
            >
              <X size={18} color={colors.text} />
            </IconButton>
          </View>
        ) : null}
        {replyTo ? (
          <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: 12, padding: 8, gap: 8, borderLeftWidth: 3, borderLeftColor: "#6f86ff", borderRadius: 10, backgroundColor: colors.surface }}>
            <View style={{ flex: 1 }}>
              <T semi size={12}>
                Replying to {replyTo.mine ? "yourself" : group ? replyTo.sender : name}
              </T>
              <T muted size={13} numberOfLines={1}>
                {textOf(replyTo) || (replyTo.attachment ? "Attachment" : "")}
              </T>
            </View>
            <IconButton label="Cancel reply" onPress={() => setReplyTo(null)}>
              <X size={18} color={colors.text} />
            </IconButton>
          </View>
        ) : null}
        {recording ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 12 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: "#ff6b7a" }} />
            <T semi style={{ flex: 1, color: "#ff6b7a" }}>
              Recording…
            </T>
            <IconButton label="Cancel recording" onPress={() => stopRecording(false)}>
              <X size={22} color={colors.text} />
            </IconButton>
            <Pressable accessibilityRole="button" accessibilityLabel="Send voice note" onPress={() => stopRecording(true)}>
              <Grad style={{ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" }}>
                <Send size={20} color={fixed.onAccent} />
              </Grad>
            </Pressable>
          </View>
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 12 }}>
            <IconButton label="Attach" disabled={busy} onPress={() => setAttachSheet(true)}>
              <Paperclip size={22} color={colors.accentText} strokeWidth={1.8} />
            </IconButton>
            <TextInput
              accessibilityLabel="Message"
              value={draft}
              onChangeText={onType}
              onSubmitEditing={submit}
              placeholder={busy ? "Uploading…" : `Message ${name.split(" ")[0]}`}
              placeholderTextColor={colors.muted}
              selectionColor={fixed.accent}
              returnKeyType="send"
              maxLength={4000}
              style={[inputStyle(colors), { flex: 1, borderRadius: 22 }]}
            />
            {draft.trim() && !editing ? (
              <IconButton label="Schedule this message" onPress={() => { setSchedNote(""); setSchedOpen(true); }}>
                <Clock size={22} color={colors.accentText} strokeWidth={1.8} />
              </IconButton>
            ) : null}
            {draft.trim() ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={submit}>
                <Grad style={{ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" }}>
                  <Send size={20} color={fixed.onAccent} />
                </Grad>
              </Pressable>
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel="Record a voice note" disabled={busy} onPress={startRecording} style={{ opacity: busy ? 0.45 : 1 }}>
                <Grad style={{ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center" }}>
                  <Mic size={20} color={fixed.onAccent} />
                </Grad>
              </Pressable>
            )}
          </View>
        )}
      </KeyboardAvoidingView>

      <Modal visible={attachSheet} transparent animationType="fade" onRequestClose={() => setAttachSheet(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" }} onPress={() => setAttachSheet(false)}>
          <Pressable style={{ padding: 16, paddingBottom: 52, gap: 6, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.bgEnd }}>
            {[
              { hue: "updates" as const, label: "Photo library", icon: ImageIcon, run: () => pickPhoto(false) },
              { hue: "live" as const, label: "Camera", icon: Camera, run: () => pickPhoto(true) },
              { hue: "music" as const, label: "File", icon: FileText, run: pickFile },
              {
                label: "Poll",
                hue: "communities" as const,
                icon: BarChart3,
                run: () => {
                  setAttachSheet(false);
                  if (conv?.encrypted) return Alert.alert("Polls aren't available here", "This chat is end-to-end encrypted, so the server can't count votes. Polls work in groups and chats that aren't encrypted.");
                  setPollErr("");
                  setPollOpen(true);
                },
              },
            ].map(({ label, icon: Icon, hue, run }) => (
              <Pressable key={label} accessibilityRole="button" onPress={run} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 10, paddingVertical: 8 }}>
                <IconTile Icon={Icon} hue={hue} />
                <T semi>{label}</T>
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={!!sheet} transparent animationType="fade" onRequestClose={() => setSheet(null)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" }} onPress={() => setSheet(null)}>
          <Pressable style={{ padding: 16, paddingBottom: 52, gap: 6, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.bgEnd }}>
            <View style={{ flexDirection: "row", justifyContent: "space-around", paddingVertical: 8 }}>
              {REACTIONS.map((emoji) => {
                const on = !!sheet?.reactions.some((r) => r.mine && r.emoji === emoji);
                const tint = reaction(emoji)?.[mode] ?? colors.accentText;
                return (
                  <Pressable key={emoji} accessibilityRole="button" accessibilityLabel={reaction(emoji)?.label ?? emoji} accessibilityState={{ selected: on }} onPress={() => sheet && react(sheet, emoji)} style={({ pressed }) => ({ transform: [{ scale: pressed ? 1.2 : 1 }] })}>
                    <LinearGradient colors={on ? fixed.grad : ["transparent", "transparent"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: on ? "rgba(255,255,255,0.35)" : `${tint}66` }}>
                      <ReactionIcon emoji={emoji} size={24} active={on} />
                    </LinearGradient>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setReplyTo(sheet);
                setSheet(null);
              }}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 10, paddingVertical: 8 }}
            >
              <IconTile Icon={CornerUpLeft} hue="calls" size={32} />
              <T semi>Reply</T>
            </Pressable>
            {sheet && !sheet.enc ? (
              <Pressable accessibilityRole="button" onPress={() => pinMessage(pinned?.id === sheet.id ? null : sheet)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 10, paddingVertical: 8 }}>
                <IconTile Icon={Pin} hue="chats" size={32} />
                <T semi>{pinned?.id === sheet.id ? "Unpin" : "Pin to top"}</T>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" onPress={() => sheet && star(sheet)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 10, paddingVertical: 8 }}>
              <IconTile Icon={Star} hue="gold" size={32} />
              <T semi>{sheet?.starred ? "Unstar" : "Star"}</T>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => sheet && startForward(sheet)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 10, paddingVertical: 8 }}>
              <IconTile Icon={Forward} hue="music" size={32} />
              <T semi>Forward</T>
            </Pressable>
            {sheet?.mine && sheet && textOf(sheet) ? (
              <Pressable accessibilityRole="button" onPress={() => sheet && startEdit(sheet)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 10, paddingVertical: 8 }}>
                <IconTile Icon={Pencil} hue="updates" size={32} />
                <T semi>Edit</T>
              </Pressable>
            ) : null}
            {sheet?.mine ? (
              <Pressable accessibilityRole="button" onPress={() => sheet && remove(sheet)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 10, paddingVertical: 8 }}>
                <IconTile Icon={Trash2} hue="live" size={32} />
                <T semi style={{ color: "#ff6b7a" }}>
                  Delete for everyone
                </T>
              </Pressable>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={needPin} transparent animationType="fade" onRequestClose={() => router.back()}>
        <View style={{ flex: 1, backgroundColor: "rgba(8,10,32,0.97)", alignItems: "center", justifyContent: "center", padding: 24, gap: 10 }}>
          <LockKeyhole size={40} color={colors.text} />
          <T heavy size={18}>
            This chat is locked
          </T>
          <T muted size={13} style={{ textAlign: "center" }}>
            Enter your chat PIN to open locked chats for 10 minutes.
          </T>
          <TextInput accessibilityLabel="Chat PIN" value={pin} onChangeText={(v) => setPin(v.replace(/\D/g, ""))} secureTextEntry keyboardType="number-pad" maxLength={8} autoFocus style={[inputStyle(colors), { width: 160, textAlign: "center", letterSpacing: 6 }]} />
          {pinErr ? <T size={13} style={{ color: "#ff6b7a" }}>{pinErr}</T> : null}
          <Button label="Unlock" disabled={pin.length < 4} onPress={unlockChats} />
          <Pressable accessibilityRole="button" onPress={() => { setNeedPin(false); router.back(); }} style={{ padding: 10 }}>
            <T>Back</T>
          </Pressable>
        </View>
      </Modal>

      <Modal visible={pollOpen} transparent animationType="fade" onRequestClose={() => setPollOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" }} onPress={() => setPollOpen(false)}>
          <Pressable style={{ padding: 16, paddingBottom: 52, gap: 8, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.bgEnd }}>
            <T heavy size={17}>
              Create a poll
            </T>
            <TextInput accessibilityLabel="Poll question" value={pollQ} onChangeText={setPollQ} maxLength={200} placeholder="Ask a question" placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={inputStyle(colors)} />
            {pollOpts.map((o, i) => (
              <TextInput key={i} accessibilityLabel={`Option ${i + 1}`} value={o} onChangeText={(v) => setPollOpts(pollOpts.map((x, j) => (j === i ? v : x)))} maxLength={100} placeholder={`Option ${i + 1}`} placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={inputStyle(colors)} />
            ))}
            {pollOpts.length < 10 ? (
              <Pressable accessibilityRole="button" onPress={() => setPollOpts([...pollOpts, ""])} style={{ padding: 8 }}>
                <T semi>+ Add option</T>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: pollMulti }} onPress={() => setPollMulti(!pollMulti)} style={{ flexDirection: "row", gap: 8, padding: 6 }}>
              <T>{pollMulti ? "☑" : "☐"} Allow several answers</T>
            </Pressable>
            {pollErr ? <T size={13} style={{ color: "#ff6b7a" }}>{pollErr}</T> : null}
            <Button label="Send poll" disabled={!pollQ.trim() || pollOpts.filter((x) => x.trim()).length < 2} onPress={sendPoll} />
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={schedOpen} transparent animationType="fade" onRequestClose={() => setSchedOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" }} onPress={() => setSchedOpen(false)}>
          <Pressable style={{ padding: 16, paddingBottom: 52, gap: 4, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.bgEnd }}>
            <T heavy size={17}>
              Send later
            </T>
            {schedulePresets().map(([label, when]) => (
              <Pressable key={label} accessibilityRole="button" onPress={() => scheduleAt(when)} style={{ flexDirection: "row", justifyContent: "space-between", padding: 14 }}>
                <T semi>{label}</T>
                <T muted size={13}>
                  {when.toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}
                </T>
              </Pressable>
            ))}
            {schedNote ? <T size={13}>{schedNote}</T> : null}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" }} onPress={() => setMenu(false)}>
          <Pressable style={{ padding: 16, paddingBottom: 52, gap: 2, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.bgEnd }}>
            {[
              { label: conv?.pinned ? "Unpin chat" : "Pin chat", Icon: Pin, run: () => prefs({ pinned: !conv?.pinned }) },
              { label: conv?.locked ? "Unlock chat" : "Lock chat (PIN)", Icon: LockKeyhole, run: () => prefs({ locked: !conv?.locked }) },
              ...(!conv?.encrypted ? [{ label: viewOnceNext ? "Next photo: normal (turn off view once)" : "Send next photo as view once", Icon: Eye, run: () => { setMenu(false); setViewOnceNext(!viewOnceNext); } }] : []),
              { label: conv?.muted ? "Unmute notifications" : "Mute notifications", Icon: BellOff, run: () => prefs({ muted: !conv?.muted }) },
              { label: conv?.archived ? "Unarchive chat" : "Archive chat", Icon: Archive, run: () => prefs({ archived: !conv?.archived }) },
              ...(!group && conv ? [{ label: `${blockedIds.includes(conv.other.id) ? "Unblock" : "Block"} ${conv.other.displayName.split(" ")[0]}`, Icon: Ban, run: toggleBlock }] : []),
              ...(!conv?.encrypted ? [{ label: "Create a poll", Icon: BarChart3, run: () => { setMenu(false); setPollErr(""); setPollOpen(true); } }] : []),
              ...(!conv?.encrypted && keys.state === "ready" ? [{ label: "Turn on end-to-end encryption", Icon: Lock, run: turnOnEncryption }] : []),
              ...(conv?.encrypted && !group ? [{ label: "Verify security code", Icon: Lock, run: verifyCode }] : []),
            ].map(({ label, Icon, run }) => (
              <Pressable key={label} accessibilityRole="button" onPress={run} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 10, paddingVertical: 8 }}>
                <IconTile Icon={Icon} hue={Icon === Ban ? "live" : Icon === Lock || Icon === LockKeyhole ? "ai" : Icon === BarChart3 ? "communities" : Icon === Pin ? "chats" : Icon === Eye ? "updates" : "settings"} size={32} />
                <T semi>{label}</T>
              </Pressable>
            ))}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingTop: 8 }}>
              <Timer size={16} color={colors.muted} />
              <T muted size={12}>
                Disappearing messages
              </T>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, padding: 10 }}>
              {DISAPPEAR.map((d) => (
                <Pressable key={d.label} accessibilityRole="button" onPress={() => setDisappearing(d.secs)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: d.secs === disappear ? "#6f86ff" : colors.divider }}>
                  <T size={13}>{d.label}</T>
                </Pressable>
              ))}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={!!forwarding} transparent animationType="fade" onRequestClose={() => setForwarding(null)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" }} onPress={() => setForwarding(null)}>
          <Pressable style={{ padding: 16, paddingBottom: 52, gap: 6, maxHeight: "75%", borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.bgEnd }}>
            <T heavy size={17}>
              Forward to…
            </T>
            <FlatList
              data={allConvs}
              keyExtractor={(c) => c.id}
              renderItem={({ item: c }) => (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setFwdSel((s) => (s.includes(c.id) ? s.filter((x) => x !== c.id) : s.length < 5 ? [...s, c.id] : s))}
                  style={{ flexDirection: "row", justifyContent: "space-between", padding: 12, borderRadius: 12, backgroundColor: fwdSel.includes(c.id) ? "rgba(111,134,255,0.25)" : undefined }}
                >
                  <T semi>{c.other.displayName}</T>
                  {fwdSel.includes(c.id) ? <T>✓</T> : null}
                </Pressable>
              )}
            />
            <Pressable accessibilityRole="button" disabled={!fwdSel.length} onPress={sendForward} style={{ opacity: fwdSel.length ? 1 : 0.4 }}>
              <Grad style={{ padding: 14, borderRadius: 14, alignItems: "center" }}>
                <T heavy style={{ color: fixed.onAccent }}>
                  Send to {fwdSel.length || ""} chat{fwdSel.length === 1 ? "" : "s"}
                </T>
              </Grad>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={!!codeFor} transparent animationType="fade" onRequestClose={() => setCodeFor(null)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 24 }} onPress={() => setCodeFor(null)}>
          <Pressable style={{ padding: 20, gap: 10, borderRadius: 24, backgroundColor: colors.bgEnd }}>
            <T heavy size={17}>
              Security code
            </T>
            <T muted size={13}>
              If this code is the same on both phones, nobody has tampered with your encrypted chat. Compare it in person or on a call.
            </T>
            <T heavy size={20} style={{ textAlign: "center", lineHeight: 34 }}>
              {codeFor}
            </T>
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}
