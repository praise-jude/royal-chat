import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import * as Contacts from "expo-contacts";
import { ScrollView, TextInput, View } from "react-native";
import { ArrowLeft, Users } from "lucide-react-native";
import { Avatar, Button, Header, IconButton, Row, Screen, T, inputStyle } from "@/components/ui";
import { api, type Me } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

// Default country for numbers saved without one (e.g. 0801 234 5678 -> +234...). Change if you launch elsewhere.
const DEFAULT_CC = "+234";

function toE164(raw: string): string | null {
  let d = raw.replace(/[^\d+]/g, "");
  if (d.startsWith("00")) d = "+" + d.slice(2);
  else if (d.startsWith("0")) d = DEFAULT_CC + d.slice(1);
  else if (!d.startsWith("+")) d = "+" + d;
  return /^\+[1-9][0-9]{7,14}$/.test(d) ? d : null;
}

export default function NewChat() {
  const router = useRouter();
  const { colors } = useTheme();
  const { token } = useSession();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Me[]>([]);
  const [error, setError] = useState("");

  // Debounced people search by username or display name.
  useEffect(() => {
    if (query.trim().length < 2) return;
    const t = setTimeout(() => {
      api<{ users: Me[] }>(`/users?q=${encodeURIComponent(query.trim())}`, { token })
        .then((r) => setFound(r.users))
        .catch(() => setFound([]));
    }, 250);
    return () => clearTimeout(t);
  }, [query, token]);

  const [friends, setFriends] = useState<(Me & { phone?: string })[] | null>(null);
  const [scanning, setScanning] = useState(false);

  // Contact discovery: read the address book (with permission), send only the numbers, show who is on Royal Chat.
  async function findFriends() {
    setError("");
    setScanning(true);
    try {
      const perm = await Contacts.requestPermissionsAsync();
      if (!perm.granted) {
        setError("Allow contacts access in Settings to find friends who use Royal Chat.");
        return;
      }
      const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers] });
      const phones = new Set<string>();
      for (const c of data) for (const p of c.phoneNumbers ?? []) {
        const n = toE164(p.number ?? "");
        if (n) phones.add(n);
      }
      const r = await api<{ matches: (Me & { phone: string })[] }>("/contacts/match", { token, body: { phones: [...phones].slice(0, 1000) } });
      setFriends(r.matches);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setScanning(false);
    }
  }

  async function start(username: string) {
    try {
      const { id } = await api<{ id: string }>("/conversations", { token, body: { username } });
      router.replace(`/chat/${id}`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const short = query.trim().length < 2;
  return (
    <Screen>
      <Header
        title="New chat"
        left={
          <IconButton label="Back" onPress={() => router.back()}>
            <ArrowLeft size={22} color={colors.text} />
          </IconButton>
        }
      />
      <ScrollView keyboardShouldPersistTaps="handled">
        <View style={{ padding: 12 }}>
          <TextInput
            accessibilityLabel="Find people"
            value={query}
            onChangeText={setQuery}
            placeholder="Find people by username or name"
            placeholderTextColor={colors.muted}
            selectionColor={fixed.accent}
            autoCapitalize="none"
            autoFocus
            style={inputStyle(colors)}
          />
        </View>
        {["New group", "New community"].map((label) => (
          <Row key={label} disabled>
            <Users size={22} color={colors.accentText} />
            <T semi accent>
              {label}
            </T>
            <T muted size={12}>
              coming soon
            </T>
          </Row>
        ))}
        <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
          <Button label={scanning ? "Checking your contacts…" : "Find friends from my contacts"} kind="secondary" disabled={scanning} onPress={findFriends} />
        </View>
        {friends ? (
          <View>
            <T heavy size={13} muted style={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 4 }}>
              YOUR CONTACTS ON ROYAL CHAT
            </T>
            {friends.length === 0 ? (
              <T muted style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
                None of your contacts have joined yet. Invite them!
              </T>
            ) : (
              friends.map((u) => (
                <Row key={u.id} onPress={() => start(u.username)}>
                  <Avatar initials={u.displayName.slice(0, 2).toUpperCase()} size={44} />
                  <View>
                    <T semi>{u.displayName}</T>
                    <T muted size={13}>
                      {u.phone}
                    </T>
                  </View>
                </Row>
              ))
            )}
          </View>
        ) : null}
        {error ? (
          <T size={13} style={{ color: "#ff6b7a", padding: 16 }}>
            {error}
          </T>
        ) : null}
        {short ? (
          <T muted style={{ padding: 16 }}>
            Type at least 2 letters.
          </T>
        ) : found.length === 0 ? (
          <T muted style={{ padding: 16 }}>
            No one found.
          </T>
        ) : (
          found.map((u) => (
            <Row key={u.id} onPress={() => start(u.username)}>
              <Avatar initials={u.displayName.slice(0, 2).toUpperCase()} size={44} />
              <View>
                <T semi>{u.displayName}</T>
                <T muted size={13}>
                  @{u.username}
                </T>
              </View>
            </Row>
          ))
        )}
      </ScrollView>
    </Screen>
  );
}
