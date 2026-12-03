import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { ArrowLeft, Check, X } from "lucide-react-native";
import VerifiedBadge from "@/components/VerifiedBadge";
import { Avatar, Header, IconButton, Screen, T } from "@/components/ui";
import { api, avatarUrl, type Person } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useTheme } from "@/lib/theme";

type Data = { incoming: Person[]; outgoing: Person[]; friends: Person[] };
type Follow = { following: Person[]; followers: Person[] };

/** Friend requests, friends, people I follow and my followers. */
export default function Friends() {
  const router = useRouter();
  const { colors } = useTheme();
  const { token } = useSession();
  const [d, setD] = useState<Data | null>(null);
  const [f, setF] = useState<Follow>({ following: [], followers: [] });

  const load = useCallback(() => {
    api<Data>("/friends", { token })
      .then(setD)
      .catch(() => setD({ incoming: [], outgoing: [], friends: [] }));
    api<Follow>("/follow", { token })
      .then(setF)
      .catch(() => {});
  }, [token]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const Row = ({ u, children }: { u: Person; children?: React.ReactNode }) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}>
      <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/member/[id]", params: { id: u.id } })} style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
        <Avatar initials={u.displayName.slice(0, 2).toUpperCase()} size={44} photo={u.avatarV ? { uri: avatarUrl(u.id, u.avatarV), token } : null} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <T semi numberOfLines={1} style={{ flexShrink: 1 }}>
              {u.displayName}
            </T>
            {u.verified ? <VerifiedBadge size={14} /> : null}
          </View>
          <T muted size={13}>
            @{u.username}
          </T>
        </View>
      </Pressable>
      {children}
    </View>
  );
  const Label = ({ children }: { children: string }) => (
    <T muted heavy size={13} style={{ paddingTop: 14, textTransform: "uppercase" }}>
      {children}
    </T>
  );
  async function answer(id: string, action: "accept" | "decline") {
    await api(`/friends/${id}`, { token, method: "PUT", body: { action } }).catch(() => {});
    load();
  }

  return (
    <Screen>
      <Header
        title="Friends"
        left={
          <IconButton label="Back" onPress={() => router.back()}>
            <ArrowLeft size={22} color={colors.text} />
          </IconButton>
        }
      />
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        {d && d.incoming.length > 0 ? (
          <>
            <Label>Friend requests</Label>
            {d.incoming.map((u) => (
              <Row key={u.id} u={u}>
                <IconButton label={`Accept ${u.displayName}`} onPress={() => answer(u.id, "accept")}>
                  <Check size={22} color="#2ed47a" />
                </IconButton>
                <IconButton label={`Decline ${u.displayName}`} onPress={() => answer(u.id, "decline")}>
                  <X size={22} color="#ff6b7a" />
                </IconButton>
              </Row>
            ))}
          </>
        ) : null}
        <Label>{`${d?.friends.length ?? 0} friends`}</Label>
        {d?.friends.length === 0 ? <T muted>No friends yet. Open someone&apos;s profile and tap Add friend.</T> : null}
        {d?.friends.map((u) => <Row key={u.id} u={u} />)}
        {f.following.length > 0 ? (
          <>
            <Label>{`Following (${f.following.length})`}</Label>
            {f.following.map((u) => (
              <Row key={u.id} u={u}>
                <Pressable accessibilityRole="button" onPress={() => api(`/follow/${u.id}`, { token, method: "DELETE" }).then(load)}>
                  <T muted size={13}>
                    Unfollow
                  </T>
                </Pressable>
              </Row>
            ))}
          </>
        ) : null}
        {f.followers.length > 0 ? (
          <>
            <Label>{`Followers (${f.followers.length})`}</Label>
            {f.followers.map((u) => <Row key={u.id} u={u} />)}
          </>
        ) : null}
        {d && d.outgoing.length > 0 ? (
          <>
            <Label>Sent requests</Label>
            {d.outgoing.map((u) => (
              <Row key={u.id} u={u}>
                <Pressable accessibilityRole="button" onPress={() => api(`/friends/${u.id}`, { token, method: "DELETE" }).then(load)}>
                  <T muted size={13}>
                    Cancel
                  </T>
                </Pressable>
              </Row>
            ))}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
