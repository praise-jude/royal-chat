import { useToastState } from "@/lib/toast";
import { useCallback, useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { SettingScreen } from "@/components/SettingScreen";
import { Button, T, inputStyle } from "@/components/ui";
import { api, type Person } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

type BList = { id: string; name: string; members: { id: string; displayName: string }[] };

/** Broadcast lists: one message sent privately to many people. */
export default function Broadcast() {
  const { token } = useSession();
  const { colors } = useTheme();
  const [lists, setLists] = useState<BList[]>([]);
  const [contacts, setContacts] = useState<Person[]>([]);
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [text, setText] = useState<Record<string, string>>({});
  const [msg, setMsg] = useToastState();
  const load = useCallback(() => {
    api<{ lists: BList[] }>("/broadcasts", { token })
      .then((r) => setLists(r.lists))
      .catch(() => {});
  }, [token]);
  useEffect(() => {
    load();
    api<{ contacts: Person[] }>("/contacts", { token })
      .then((r) => setContacts(r.contacts))
      .catch(() => {});
  }, [load, token]);

  async function run(fn: () => Promise<string | void>) {
    setMsg("");
    try {
      const ok = await fn();
      if (ok) setMsg(ok);
      load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  return (
    <SettingScreen title="Broadcast lists">
      <T muted>Send one message to many people. Each person gets it privately in their own chat with you, and replies come back there. They don’t see who else is on the list.</T>
      {msg ? <T size={13}>{msg}</T> : null}
      {lists.map((l) => (
        <View key={l.id} style={{ gap: 6, padding: 12, borderRadius: 14, backgroundColor: colors.surface }}>
          <T semi>
            {l.name} <T muted size={12}>· {l.members.length} people</T>
          </T>
          <T muted size={12} numberOfLines={2}>
            {l.members.map((m) => m.displayName.split(" ")[0]).join(", ")}
          </T>
          <TextInput accessibilityLabel={`Message for ${l.name}`} placeholder="Write a message…" placeholderTextColor={colors.muted} selectionColor={fixed.accent} maxLength={4000} value={text[l.id] ?? ""} onChangeText={(v) => setText({ ...text, [l.id]: v })} style={inputStyle(colors)} />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button
                label="Send to all"
                disabled={!(text[l.id] ?? "").trim()}
                onPress={() =>
                  run(async () => {
                    const r = await api<{ sent: number; skipped: number }>(`/broadcasts/${l.id}/send`, { token, body: { body: text[l.id] } });
                    setText({ ...text, [l.id]: "" });
                    return `Sent to ${r.sent} ${r.sent === 1 ? "person" : "people"}${r.skipped ? ` (${r.skipped} skipped: blocked or in a secure chat)` : ""}.`;
                  })
                }
              />
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${l.name}`} onPress={() => run(async () => { await api(`/broadcasts/${l.id}`, { token, method: "DELETE" }); })} style={{ justifyContent: "center", padding: 8 }}>
              <T size={13} style={{ color: "#ff6b7a" }}>
                Delete
              </T>
            </Pressable>
          </View>
        </View>
      ))}
      <T heavy style={{ marginTop: 10 }}>
        New list
      </T>
      <TextInput accessibilityLabel="List name" placeholder="List name (e.g. Customers)" placeholderTextColor={colors.muted} selectionColor={fixed.accent} maxLength={40} value={name} onChangeText={setName} style={inputStyle(colors)} />
      {contacts.length === 0 ? <T muted size={12}>Chat with or follow people first, then add them here.</T> : null}
      {contacts.map((c) => (
        <Pressable key={c.id} accessibilityRole="checkbox" accessibilityState={{ checked: picked.includes(c.id) }} onPress={() => setPicked(picked.includes(c.id) ? picked.filter((x) => x !== c.id) : [...picked, c.id])} style={{ paddingVertical: 8 }}>
          <T>
            {picked.includes(c.id) ? "☑" : "☐"} {c.displayName} <T muted size={12}>@{c.username}</T>
          </T>
        </Pressable>
      ))}
      <Button
        label={`Create list (${picked.length})`}
        disabled={!name.trim() || picked.length === 0}
        onPress={() =>
          run(async () => {
            await api("/broadcasts", { token, body: { name, members: picked } });
            setName("");
            setPicked([]);
          })
        }
      />
    </SettingScreen>
  );
}
