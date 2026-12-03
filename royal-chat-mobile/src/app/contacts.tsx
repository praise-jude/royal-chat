import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList, Pressable, TextInput, View } from "react-native";
import VerifiedBadge from "@/components/VerifiedBadge";
import { SettingScreen } from "@/components/SettingScreen";
import { Avatar, T, inputStyle } from "@/components/ui";
import { api, avatarUrl, type Person } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

type Contact = Person & { online: boolean; friend: boolean; following: boolean };

/** Contacts: people I chat with, my friends and people I follow, A to Z. */
export default function Contacts() {
  const router = useRouter();
  const { colors } = useTheme();
  const { token } = useSession();
  const [list, setList] = useState<Contact[]>([]);
  const [q, setQ] = useState("");
  useEffect(() => {
    api<{ contacts: Contact[] }>("/contacts", { token })
      .then((r) => setList(r.contacts))
      .catch(() => {});
  }, [token]);
  const shown = list.filter((c) => !q.trim() || c.displayName.toLowerCase().includes(q.toLowerCase()) || c.username.includes(q.toLowerCase()));
  return (
    <SettingScreen title="Contacts">
      <TextInput accessibilityLabel="Search contacts" value={q} onChangeText={setQ} placeholder={`Search ${list.length} contacts`} placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={inputStyle(colors)} />
      {list.length === 0 ? <T muted>No contacts yet. Start a chat or follow someone and they&apos;ll appear here.</T> : null}
      <FlatList
        scrollEnabled={false}
        data={shown}
        keyExtractor={(c) => c.id}
        renderItem={({ item: c, index }) => (
          <View>
            {index === 0 || shown[index - 1].displayName[0]?.toUpperCase() !== c.displayName[0]?.toUpperCase() ? (
              <T muted heavy size={13} style={{ paddingTop: 10 }}>
                {c.displayName[0]?.toUpperCase()}
              </T>
            ) : null}
            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/member/[id]", params: { id: c.id } })} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}>
              <Avatar initials={c.displayName.slice(0, 2).toUpperCase()} size={44} online={c.online} photo={c.avatarV ? { uri: avatarUrl(c.id, c.avatarV), token } : null} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <T semi numberOfLines={1} style={{ flexShrink: 1 }}>
                    {c.displayName}
                  </T>
                  {c.verified ? <VerifiedBadge size={14} /> : null}
                </View>
                <T muted size={13}>
                  @{c.username}
                  {c.friend ? " · Friend" : ""}
                  {c.following ? " · Following" : ""}
                </T>
              </View>
            </Pressable>
          </View>
        )}
      />
    </SettingScreen>
  );
}
