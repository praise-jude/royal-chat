import { useToastState } from "@/lib/toast";
import * as ImagePicker from "expo-image-picker";
import { useCallback, useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { SettingScreen } from "@/components/SettingScreen";
import { Button, T, inputStyle } from "@/components/ui";
import { CURRENCIES, api, money, putFile, type Biz, type CatalogItem, type QuickReply } from "@/lib/api";
import { useSession } from "@/lib/session";
import { fixed, useTheme } from "@/lib/theme";

const EMPTY: Biz = { name: "", category: "Other", description: "", address: "", hours: "", website: "" };

/** Royal Business: business profile, product catalogue and quick replies. */
export default function Business() {
  const { token } = useSession();
  const { colors } = useTheme();
  const [biz, setBiz] = useState<Biz | null>(null);
  const [cats, setCats] = useState<string[]>([]);
  const [form, setForm] = useState<Biz>(EMPTY);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [replies, setReplies] = useState<QuickReply[]>([]);
  const [item, setItem] = useState({ name: "", price: "", currency: "NGN", description: "" });
  const [qr, setQr] = useState({ shortcut: "", text: "" });
  const [msg, setMsg] = useToastState();

  const load = useCallback(async () => {
    const [b, c, r] = await Promise.all([
      api<{ business: Biz | null; categories: string[] }>("/business", { token }),
      api<{ items: CatalogItem[] }>("/business/catalog", { token }),
      api<{ replies: QuickReply[] }>("/business/replies", { token }),
    ]);
    setBiz(b.business);
    setCats(b.categories);
    setForm(b.business ?? EMPTY);
    setItems(c.items);
    setReplies(r.replies);
  }, [token]);
  useEffect(() => {
    void load().catch((e) => setMsg((e as Error).message));
  }, [load]);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setMsg("");
    try {
      await fn();
      await load();
      setMsg(ok);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  const input = (label: string, key: keyof Biz, extra = {}) => (
    <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={colors.muted} selectionColor={fixed.accent} value={form[key]} onChangeText={(v) => setForm({ ...form, [key]: v })} style={inputStyle(colors)} {...extra} />
  );
  async function addItem() {
    await run(async () => {
      const r = await api<{ item: CatalogItem }>("/business/catalog", { token, body: { ...item, price: item.price.trim() } });
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.granted) {
        const pick = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7 });
        const a = pick.canceled ? null : pick.assets[0];
        if (a) await putFile(`/business/catalog/${r.item.id}/photo`, "PUT", a.uri, a.mimeType === "image/png" || a.mimeType === "image/webp" ? a.mimeType : "image/jpeg", token);
      }
      setItem({ name: "", price: "", currency: item.currency, description: "" });
    }, "Item added.");
  }

  return (
    <SettingScreen title="Royal Business">
      <T muted>Show your business to members: a business card, a catalogue of what you sell, and quick replies for common questions.</T>
      {msg ? <T size={13}>{msg}</T> : null}

      <T heavy>Business profile</T>
      {input("Business name", "name", { maxLength: 80 })}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {cats.map((c) => (
          <Pressable key={c} accessibilityRole="button" accessibilityState={{ selected: form.category === c }} onPress={() => setForm({ ...form, category: c })} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: form.category === c ? "#6f86ff" : colors.divider, backgroundColor: form.category === c ? "rgba(111,134,255,0.3)" : undefined }}>
            <T size={12}>{c}</T>
          </Pressable>
        ))}
      </View>
      {input("Description", "description", { multiline: true, maxLength: 500 })}
      {input("Address", "address", { maxLength: 200 })}
      {input("Opening hours", "hours", { maxLength: 120 })}
      {input("Website", "website", { autoCapitalize: "none", keyboardType: "url" })}
      <Button label={biz ? "Save business profile" : "Create business profile"} disabled={form.name.trim().length < 2} onPress={() => run(() => api("/business", { token, method: "PUT", body: form }), biz ? "Business profile updated." : "Your business profile is live.")} />
      {biz ? <Button kind="secondary" label="Turn off business profile" onPress={() => run(() => api("/business", { token, method: "DELETE" }), "Business profile turned off.")} /> : null}

      {biz ? (
        <>
          <T heavy style={{ marginTop: 14 }}>
            Catalogue
          </T>
          {items.map((it) => (
            <View key={it.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.surface, opacity: it.available ? 1 : 0.55 }}>
              <View style={{ flex: 1 }}>
                <T semi>{it.name}</T>
                <T muted size={12}>
                  {money(it.price, it.currency)}
                  {it.available ? "" : " · sold out"}
                </T>
              </View>
              <Pressable accessibilityRole="button" onPress={() => run(() => api(`/business/catalog/${it.id}`, { token, method: "PATCH", body: { available: !it.available } }), "Updated.")}>
                <T size={13}>{it.available ? "Sold out" : "In stock"}</T>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Delete ${it.name}`} onPress={() => run(() => api(`/business/catalog/${it.id}`, { token, method: "DELETE" }), "Deleted.")}>
                <T size={13} style={{ color: "#ff6b7a" }}>
                  Delete
                </T>
              </Pressable>
            </View>
          ))}
          <TextInput accessibilityLabel="Item name" placeholder="Item name" placeholderTextColor={colors.muted} selectionColor={fixed.accent} value={item.name} onChangeText={(v) => setItem({ ...item, name: v })} style={inputStyle(colors)} />
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput accessibilityLabel="Price" placeholder="Price" keyboardType="decimal-pad" placeholderTextColor={colors.muted} selectionColor={fixed.accent} value={item.price} onChangeText={(v) => setItem({ ...item, price: v })} style={[inputStyle(colors), { flex: 1 }]} />
            <Pressable accessibilityRole="button" accessibilityLabel="Change currency" onPress={() => setItem({ ...item, currency: CURRENCIES[(CURRENCIES.indexOf(item.currency) + 1) % CURRENCIES.length] })} style={[inputStyle(colors), { justifyContent: "center" }]}>
              <T semi>{item.currency}</T>
            </Pressable>
          </View>
          <TextInput accessibilityLabel="Item description" placeholder="Description" placeholderTextColor={colors.muted} selectionColor={fixed.accent} value={item.description} onChangeText={(v) => setItem({ ...item, description: v })} style={inputStyle(colors)} />
          <Button label="Add item (then pick a picture)" disabled={!item.name.trim()} onPress={addItem} />

          <T heavy style={{ marginTop: 14 }}>
            Quick replies
          </T>
          <T muted size={12}>
            In any chat type / and the shortcut (for example /hours) to drop it into your message.
          </T>
          {replies.map((r) => (
            <View key={r.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.surface }}>
              <View style={{ flex: 1 }}>
                <T semi>/{r.shortcut}</T>
                <T muted size={12} numberOfLines={2}>
                  {r.text}
                </T>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Delete /${r.shortcut}`} onPress={() => run(() => api(`/business/replies/${r.id}`, { token, method: "DELETE" }), "Deleted.")}>
                <T size={13} style={{ color: "#ff6b7a" }}>
                  Delete
                </T>
              </Pressable>
            </View>
          ))}
          <TextInput accessibilityLabel="Shortcut" placeholder="Shortcut (e.g. hours)" autoCapitalize="none" placeholderTextColor={colors.muted} selectionColor={fixed.accent} value={qr.shortcut} onChangeText={(v) => setQr({ ...qr, shortcut: v })} style={inputStyle(colors)} />
          <TextInput accessibilityLabel="Reply text" placeholder="Reply text" multiline placeholderTextColor={colors.muted} selectionColor={fixed.accent} value={qr.text} onChangeText={(v) => setQr({ ...qr, text: v })} style={inputStyle(colors)} />
          <Button label="Save quick reply" disabled={!qr.shortcut.trim() || !qr.text.trim()} onPress={() => run(async () => { await api("/business/replies", { token, body: qr }); setQr({ shortcut: "", text: "" }); }, "Quick reply saved.")} />
        </>
      ) : null}
    </SettingScreen>
  );
}
