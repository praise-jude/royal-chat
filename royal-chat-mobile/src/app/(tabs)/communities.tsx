import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, Pressable, TextInput, View } from "react-native";
import { Plus, X } from "lucide-react-native";
import { Button, Header, IconButton, Screen, T, inputStyle } from "@/components/ui";
import { api, shortTime, type Community } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

export default function Communities() {
  const router = useRouter();
  const { colors } = useTheme();
  const { token } = useSession();
  const [list, setList] = useState<Community[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setList((await api<{ communities: Community[] }>("/communities", { token })).communities);
      setLoaded(true);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  async function create() {
    setError("");
    try {
      const { id } = await api<{ id: string }>("/communities", { token, body: { name: name.trim(), description: description.trim() } });
      setCreating(false);
      setName("");
      setDescription("");
      await load();
      router.push(`/community/${id}`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <Screen>
      <Header
        title="Communities"
        right={
          <IconButton label={creating ? "Cancel" : "New community"} onPress={() => setCreating((c) => !c)}>
            {creating ? <X size={22} color={colors.accentText} /> : <Plus size={22} color={colors.accentText} strokeWidth={1.8} />}
          </IconButton>
        }
      />
      {creating && (
        <View style={{ padding: 16, gap: 10 }}>
          <TextInput
            accessibilityLabel="Community name"
            value={name}
            onChangeText={setName}
            placeholder="Community name"
            placeholderTextColor={colors.muted}
            selectionColor={fixed.accent}
            maxLength={60}
            style={inputStyle(colors)}
          />
          <TextInput
            accessibilityLabel="Description"
            value={description}
            onChangeText={setDescription}
            placeholder="What is it about? (optional)"
            placeholderTextColor={colors.muted}
            selectionColor={fixed.accent}
            maxLength={300}
            style={inputStyle(colors)}
          />
          <Button label="Create community" disabled={name.trim().length < 3} onPress={create} />
        </View>
      )}
      {error ? (
        <T size={13} style={{ color: "#ff6b7a", paddingHorizontal: 16, paddingTop: 8 }}>
          {error}
        </T>
      ) : null}
      <FlatList
        data={list}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ padding: 16, gap: 12 }}
        ListEmptyComponent={loaded ? <T muted>No communities yet. Create the first one with +.</T> : undefined}
        renderItem={({ item: c }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(`/community/${c.id}`)}
            style={{ padding: 18, gap: 4, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider }}
          >
            <T semi accent size={12} style={{ textTransform: "uppercase", letterSpacing: 0.5 }}>
              {c.members} {c.members === 1 ? "member" : "members"}
              {c.joined ? " · Joined" : ""}
            </T>
            <T heavy size={19}>
              {c.name}
            </T>
            <T muted numberOfLines={2}>
              {c.last ? `Latest: ${c.last.body} · ${shortTime(c.last.at)}` : c.description || "No posts yet"}
            </T>
          </Pressable>
        )}
      />
    </Screen>
  );
}
