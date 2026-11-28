import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, TextInput, View } from "react-native";
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioRecorder } from "expo-audio";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { ArrowLeft, Camera, Check, CheckCheck, CornerUpLeft, FileText, Image as ImageIcon, Info, Mic, Paperclip, Phone, Send, Trash2, Video, X } from "lucide-react-native";
import { AttachmentView } from "@/components/attachments";
import { useCall } from "@/components/CallProvider";
import { Avatar, Grad, Header, IconButton, Screen, T, inputStyle } from "@/components/ui";
import { REACTIONS, api, presenceText, shortTime, uploadFile, type ChatMessage, type Conversation, type Peer } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

function Bubble({ m, other, group, token, onLongPress }: { m: ChatMessage; other: string; group: boolean; token: string | null; onLongPress: () => void }) {
  const { colors } = useTheme();
  const align = { maxWidth: "80%" as const, alignSelf: m.mine ? ("flex-end" as const) : ("flex-start" as const) };
  const body = (
    <>
      {group && !m.mine && !m.deleted ? (
        <T semi size={12} style={{ color: "#9fb1ff", marginBottom: 2 }}>
          {m.sender}
        </T>
      ) : null}
      {m.replyTo && !m.deleted ? (
        <View style={{ marginBottom: 6, paddingVertical: 4, paddingHorizontal: 8, borderLeftWidth: 3, borderLeftColor: "#9fb1ff", borderRadius: 6, backgroundColor: "rgba(255,255,255,0.12)" }}>
          <T semi size={12} style={m.mine ? { color: fixed.onAccent } : undefined}>
            {m.replyTo.mine ? "You" : group ? "Reply" : other}
          </T>
          <T size={13} numberOfLines={2} style={m.mine ? { color: fixed.onAccent } : { opacity: 0.8 }}>
            {m.replyTo.deleted ? "Message deleted" : m.replyTo.body}
          </T>
        </View>
      ) : null}
      {m.attachment && !m.deleted ? <AttachmentView a={m.attachment} token={token} mine={m.mine} /> : null}
      {m.deleted || m.body ? (
        <T style={[m.mine ? { color: fixed.onAccent } : undefined, m.deleted ? { fontStyle: "italic", opacity: 0.7 } : undefined]}>
          {m.deleted ? "This message was deleted" : m.body}
        </T>
      ) : null}
      <View style={{ flexDirection: "row", justifyContent: m.mine ? "flex-end" : "flex-start", alignItems: "center", gap: 4 }}>
        <T size={11} style={m.mine ? { color: fixed.onAccent, opacity: 0.8 } : { opacity: 0.6 }}>
          {shortTime(m.at)}
        </T>
        {m.mine && !m.deleted ? (m.read ? <CheckCheck size={14} color={fixed.onAccent} /> : <Check size={14} color={fixed.onAccent} />) : null}
      </View>
    </>
  );
  return (
    <Pressable onLongPress={m.deleted ? undefined : onLongPress} style={[align, { gap: 2 }]}>
      {m.mine ? (
        <Grad style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderBottomRightRadius: 6, opacity: m.deleted ? 0.6 : 1 }}>{body}</Grad>
      ) : (
        <View style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderBottomLeftRadius: 6, backgroundColor: colors.surfaceStrong }}>{body}</View>
      )}
      {m.reactions.length > 0 ? (
        <View style={{ flexDirection: "row", gap: 4, alignSelf: m.mine ? "flex-end" : "flex-start", marginTop: -4, paddingHorizontal: 6 }}>
          {m.reactions.map((r) => (
            <View
              key={r.emoji}
              style={{ paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, backgroundColor: colors.bg, borderWidth: 1, borderColor: r.mine ? "#6f86ff" : colors.divider }}
            >
              <T size={13}>
                {r.emoji} {r.count > 1 ? r.count : ""}
              </T>
            </View>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

export default function Conversation_() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const { token } = useSession();
  const [conv, setConv] = useState<Conversation | null>(null);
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
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [sheet, setSheet] = useState<ChatMessage | null>(null);
  const [error, setError] = useState("");
  const list = useRef<FlatList<ChatMessage>>(null);
  const lastTyping = useRef(0);

  useEffect(() => {
    api<{ conversations: Conversation[] }>("/conversations", { token })
      .then((r) => setConv(r.conversations.find((c) => c.id === id) ?? null))
      .catch(() => {});
  }, [id, token]);

  const pull = useCallback(async () => {
    try {
      const r = await api<{ messages: ChatMessage[]; peer: Peer }>(`/conversations/${id}/messages`, { token });
      setMessages(r.messages);
      setPeer(r.peer);
    } catch (e) {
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
  }, [pull]);

  function onType(v: string) {
    setDraft(v);
    if (v && Date.now() - lastTyping.current > 2000) {
      lastTyping.current = Date.now();
      api(`/conversations/${id}/typing`, { token, method: "POST", body: {} }).catch(() => {});
    }
  }

  async function submit() {
    const body = draft.trim();
    if (!body) return;
    const reply = replyTo;
    setDraft("");
    setReplyTo(null);
    setError("");
    try {
      await api(`/conversations/${id}/messages`, { token, body: { body, replyTo: reply?.id } });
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
    setBusy(true);
    setError("");
    try {
      const att = await uploadFile(token, id, file, durationMs);
      await api(`/conversations/${id}/messages`, { token, body: { attachmentId: att.id, replyTo: replyTo?.id } });
      setReplyTo(null);
      await pull();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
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
              <T heavy>{name}</T>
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
            {group ? (
              <IconButton label="Group info" onPress={() => router.push(`/group/${id}`)}>
                <Info size={22} color={colors.accentText} strokeWidth={1.8} />
              </IconButton>
            ) : null}
            <IconButton label="Voice call" disabled={group || !!calls?.inCall} onPress={() => calls?.startCall(id, false)}>
              <Phone size={22} color={colors.accentText} strokeWidth={1.8} />
            </IconButton>
            <IconButton label="Video call" disabled={group || !!calls?.inCall} onPress={() => calls?.startCall(id, true)}>
              <Video size={22} color={colors.accentText} strokeWidth={1.8} />
            </IconButton>
          </>
        }
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <FlatList
          ref={list}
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
          renderItem={({ item }) => <Bubble m={item} other={name} group={group} token={token} onLongPress={() => setSheet(item)} />}
        />
        {error ? (
          <T size={13} style={{ color: "#ff6b7a", paddingHorizontal: 16 }}>
            {error}
          </T>
        ) : null}
        {replyTo ? (
          <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: 12, padding: 8, gap: 8, borderLeftWidth: 3, borderLeftColor: "#6f86ff", borderRadius: 10, backgroundColor: colors.surface }}>
            <View style={{ flex: 1 }}>
              <T semi size={12}>
                Replying to {replyTo.mine ? "yourself" : group ? replyTo.sender : name}
              </T>
              <T muted size={13} numberOfLines={1}>
                {replyTo.body || (replyTo.attachment ? "Attachment" : "")}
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
          <Pressable style={{ padding: 16, gap: 6, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.bgEnd }}>
            {[
              { label: "Photo library", icon: ImageIcon, run: () => pickPhoto(false) },
              { label: "Camera", icon: Camera, run: () => pickPhoto(true) },
              { label: "File", icon: FileText, run: pickFile },
            ].map(({ label, icon: Icon, run }) => (
              <Pressable key={label} accessibilityRole="button" onPress={run} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
                <Icon size={20} color={colors.text} />
                <T semi>{label}</T>
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={!!sheet} transparent animationType="fade" onRequestClose={() => setSheet(null)}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" }} onPress={() => setSheet(null)}>
          <Pressable style={{ padding: 16, gap: 6, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.bgEnd }}>
            <View style={{ flexDirection: "row", justifyContent: "space-around", paddingVertical: 8 }}>
              {REACTIONS.map((emoji) => (
                <Pressable key={emoji} accessibilityRole="button" accessibilityLabel={`React ${emoji}`} onPress={() => sheet && react(sheet, emoji)} style={{ padding: 8 }}>
                  <T size={28}>{emoji}</T>
                </Pressable>
              ))}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setReplyTo(sheet);
                setSheet(null);
              }}
              style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}
            >
              <CornerUpLeft size={20} color={colors.text} />
              <T semi>Reply</T>
            </Pressable>
            {sheet?.mine ? (
              <Pressable accessibilityRole="button" onPress={() => sheet && remove(sheet)} style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 14 }}>
                <Trash2 size={20} color="#ff6b7a" />
                <T semi style={{ color: "#ff6b7a" }}>
                  Delete for everyone
                </T>
              </Pressable>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </Screen>
  );
}
