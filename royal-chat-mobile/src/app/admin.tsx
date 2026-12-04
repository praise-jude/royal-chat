import { useToastState } from "@/lib/toast";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { SettingScreen } from "@/components/SettingScreen";
import { Button, T, inputStyle } from "@/components/ui";
import { ago, api } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

type Stats = { users: Record<string, number>; messages: Record<string, number>; reports: { open: number }; flags: { open: number; today: number }; lives: number; wallets: { circulating: number } };
type AUser = { id: string; username: string; displayName: string; verified: boolean; suspended: boolean; isAdmin: boolean; followers: number; messages: number; openReports: number };
type Flag = { id: number; excerpt: string; terms: string[]; at: string; user: { id: string; name: string; username: string; suspended: boolean } };
type Feat = { key: string; label: string; desc: string; min: number; enabled: boolean };
const TABS = ["Overview", "Members", "Features", "Flagged"] as const;

/** Admin tools on the phone. The server refuses everyone who is not an admin. */
export default function Admin() {
  const { token } = useSession();
  const { colors } = useTheme();
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<AUser[]>([]);
  const [q, setQ] = useState("");
  const [feats, setFeats] = useState<Feat[]>([]);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [msg, setMsg] = useToastState();

  const load = useCallback(async () => {
    try {
      if (tab === "Overview") setStats(await api<Stats>("/admin/stats", { token }));
      if (tab === "Members") setUsers((await api<{ users: AUser[] }>(`/admin/users?q=${encodeURIComponent(q.trim())}`, { token })).users);
      if (tab === "Features") setFeats((await api<{ features: Feat[] }>("/admin/features", { token })).features);
      if (tab === "Flagged") setFlags((await api<{ flags: Flag[] }>("/admin/flags?status=open", { token })).flags);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }, [tab, q, token]);
  useEffect(() => {
    const t = setTimeout(() => void load(), tab === "Members" ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, tab]);

  async function act(fn: () => Promise<unknown>, ok: string) {
    setMsg("");
    try {
      await fn();
      setMsg(ok);
      await load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  const patch = (u: AUser, body: Record<string, unknown>, ok: string) => act(() => api(`/admin/users/${u.id}`, { token, method: "PATCH", body }), ok);

  return (
    <SettingScreen title="Admin">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {TABS.map((t) => (
          <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => { setTab(t); setMsg(""); }} style={{ paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: tab === t ? "#6f86ff" : colors.divider, backgroundColor: tab === t ? "rgba(111,134,255,0.3)" : undefined }}>
            <T size={13}>{t}</T>
          </Pressable>
        ))}
      </ScrollView>
      {msg ? <T size={13}>{msg}</T> : null}

      {tab === "Overview" && stats ? (
        <View style={{ gap: 8 }}>
          {[
            ["Members", stats.users.total],
            ["Online now", stats.users.online],
            ["New today", stats.users.today],
            ["Messages today", stats.messages.today],
            ["Open reports", stats.reports.open],
            ["Abuse flags open", stats.flags.open],
            ["Lives right now", stats.lives],
            ["Coins in wallets", stats.wallets.circulating],
          ].map(([l, v]) => (
            <View key={String(l)} style={{ flexDirection: "row", justifyContent: "space-between", padding: 12, borderRadius: 14, backgroundColor: colors.surface }}>
              <T muted>{l}</T>
              <T heavy>{v ?? 0}</T>
            </View>
          ))}
        </View>
      ) : null}

      {tab === "Members" ? (
        <>
          <TextInput accessibilityLabel="Search members" value={q} onChangeText={setQ} placeholder="Search name, username, phone or email" placeholderTextColor={colors.muted} selectionColor={fixed.accent} style={inputStyle(colors)} />
          {users.map((u) => (
            <View key={u.id} style={{ gap: 6, padding: 12, borderRadius: 14, backgroundColor: colors.surface }}>
              <T semi>
                {u.displayName} <T muted size={12}>@{u.username}</T>
                {u.verified ? " ✔" : ""}
                {u.isAdmin ? " · admin" : ""}
                {u.suspended ? " · suspended" : ""}
              </T>
              <T muted size={12}>
                {u.followers} followers · {u.messages} messages · {u.openReports} open reports
              </T>
              <View style={{ flexDirection: "row", gap: 14, flexWrap: "wrap" }}>
                <Pressable accessibilityRole="button" onPress={() => patch(u, { verified: !u.verified }, u.verified ? "Tick removed." : "Verified.")}>
                  <T size={13}>{u.verified ? "Remove tick" : "Verify ✔"}</T>
                </Pressable>
                {!u.isAdmin ? (
                  <Pressable accessibilityRole="button" onPress={() => patch(u, { suspended: !u.suspended }, u.suspended ? "Restored." : "Suspended.")}>
                    <T size={13} style={{ color: u.suspended ? undefined : "#ff6b7a" }}>
                      {u.suspended ? "Restore" : "Suspend"}
                    </T>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ))}
        </>
      ) : null}

      {tab === "Features" ? (
        <>
          <T muted>How many followers a member needs before each feature opens by itself. 0 means everyone. Admins always have every feature.</T>
          {feats.map((f) => (
            <View key={f.key} style={{ gap: 6, padding: 12, borderRadius: 14, backgroundColor: colors.surface }}>
              <T semi>{f.label}</T>
              <T muted size={12}>
                {f.desc}
              </T>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <T size={13}>Followers needed</T>
                <TextInput accessibilityLabel={`Followers needed for ${f.label}`} keyboardType="number-pad" value={String(f.min)} onChangeText={(v) => setFeats(feats.map((x) => (x.key === f.key ? { ...x, min: Math.max(0, parseInt(v, 10) || 0) } : x)))} style={[inputStyle(colors), { width: 90 }]} />
                <Pressable accessibilityRole="switch" accessibilityState={{ checked: f.enabled }} onPress={() => setFeats(feats.map((x) => (x.key === f.key ? { ...x, enabled: !x.enabled } : x)))}>
                  <T size={13}>{f.enabled ? "☑ On" : "☐ Off"}</T>
                </Pressable>
              </View>
              <Button label="Save" onPress={() => act(() => api("/admin/features", { token, method: "PUT", body: { key: f.key, min: f.min, enabled: f.enabled } }), `${f.label} saved.`)} />
            </View>
          ))}
        </>
      ) : null}

      {tab === "Flagged" ? (
        <>
          {flags.length === 0 ? <T muted>Nothing flagged.</T> : null}
          {flags.map((f) => (
            <View key={f.id} style={{ gap: 6, padding: 12, borderRadius: 14, backgroundColor: colors.surface }}>
              <T semi>
                {f.user.name} <T muted size={12}>@{f.user.username} · {ago(f.at)}</T>
              </T>
              <T size={13}>“{f.excerpt}”</T>
              <T muted size={12}>
                Matched: {f.terms.join(", ")}
              </T>
              <View style={{ flexDirection: "row", gap: 14, flexWrap: "wrap" }}>
                <Pressable accessibilityRole="button" onPress={() => act(() => api(`/admin/flags/${f.id}`, { token, method: "PATCH", body: { status: "reviewed", warn: true } }), "Warning sent.")}>
                  <T size={13}>Warn</T>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => act(async () => { await api(`/admin/users/${f.user.id}`, { token, method: "PATCH", body: { suspended: !f.user.suspended } }); await api(`/admin/flags/${f.id}`, { token, method: "PATCH", body: { status: "reviewed" } }); }, f.user.suspended ? "Restored." : "Suspended.")}>
                  <T size={13} style={{ color: "#ff6b7a" }}>
                    {f.user.suspended ? "Restore" : "Suspend"}
                  </T>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => act(() => api(`/admin/flags/${f.id}`, { token, method: "PATCH", body: { status: "dismissed" } }), "Dismissed.")}>
                  <T size={13}>Not abuse</T>
                </Pressable>
              </View>
            </View>
          ))}
        </>
      ) : null}
    </SettingScreen>
  );
}
