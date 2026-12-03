import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { FlatList } from "react-native";
import { ArrowLeft } from "lucide-react-native";
import { Header, IconButton, Row, Screen, T } from "@/components/ui";
import { api, shortTime, type Starred } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useTheme } from "@/lib/theme";

/** My starred messages across all chats; tapping one opens its chat. */
export default function StarredScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { token } = useSession();
  const [items, setItems] = useState<Starred[] | null>(null);
  useEffect(() => {
    api<{ starred: Starred[] }>("/starred", { token })
      .then((r) => setItems(r.starred))
      .catch(() => setItems([]));
  }, [token]);
  return (
    <Screen>
      <Header
        title="Starred"
        left={
          <IconButton label="Back" onPress={() => router.back()}>
            <ArrowLeft size={22} color={colors.text} />
          </IconButton>
        }
      />
      <FlatList
        data={items ?? []}
        keyExtractor={(s) => String(s.id)}
        ListEmptyComponent={items ? <T muted style={{ padding: 16 }}>No starred messages yet. Long-press a message and choose Star.</T> : undefined}
        renderItem={({ item: s }) => (
          <Row onPress={() => router.replace(`/chat/${s.conversationId}`)}>
            <T semi style={{ flex: 1 }} numberOfLines={2}>
              {s.chat}
              {"\n"}
              <T muted size={13}>
                {s.sender}: {s.body}
              </T>
            </T>
            <T muted size={11}>
              {shortTime(s.at)}
            </T>
          </Row>
        )}
      />
    </Screen>
  );
}
