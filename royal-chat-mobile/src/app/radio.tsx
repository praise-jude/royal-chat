import * as DocumentPicker from "expo-document-picker";
import { createAudioPlayer, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Pressable, TextInput, View } from "react-native";
import { SettingScreen } from "@/components/SettingScreen";
import { Button, T, inputStyle } from "@/components/ui";
import { API_URL, api, putFile } from "@/lib/api";
import { useSession } from "@/lib/session";
import { useToastState } from "@/lib/toast";
import { useTheme } from "@/lib/theme";

type Now = { id: string; title: string; artist: string; uploader: string; durationMs: number; startedAt: number };
type Radio = { now: Now | null; queue: { id: string; title: string; artist: string; by: string }[]; listeners: number; serverTime: number };
type Track = { id: string; title: string; artist: string; durationMs: number; plays: number; uploader: string; mine: boolean };
const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;

/** How long a song file is: load it quietly and read its length. */
function songLengthMs(uri: string): Promise<number> {
  return new Promise((resolve) => {
    const p = createAudioPlayer({ uri });
    const done = (ms: number) => {
      try {
        sub.remove();
        p.remove();
      } catch {}
      resolve(ms);
    };
    const sub = p.addListener("playbackStatusUpdate", (s) => {
      if (s.isLoaded && s.duration > 0) done(Math.round(s.duration * 1000));
    });
    setTimeout(() => done(0), 8000);
  });
}

/** Royal Radio: one live station for everyone. Listen live, pick songs from the library, and add your own music. */
export default function RadioScreen() {
  const { token, me } = useSession();
  const { colors } = useTheme();
  const [msg, setMsg] = useToastState();
  const [radio, setRadio] = useState<Radio | null>(null);
  const [listening, setListening] = useState(false);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [q, setQ] = useState("");
  const [now, setNow] = useState(Date.now());
  const [isAdmin, setIsAdmin] = useState(false);
  const [pick, setPick] = useState<{ uri: string; name: string; mime: string; ms: number } | null>(null);
  const [title, setTitle] = useState("");
  const [artist, setArtist] = useState("");
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const skew = useRef(0);
  const playing = useRef<string | null>(null);
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);

  const poll = useCallback(async () => {
    try {
      const r = await api<Radio>(`/radio${listening ? "?listening=1" : ""}`, { token });
      skew.current = r.serverTime - Date.now();
      setRadio(r);
    } catch {
      /* next tick */
    }
  }, [listening, token]);
  useEffect(() => {
    const t0 = setTimeout(() => void poll(), 0);
    const iv = setInterval(() => void poll(), 4000);
    return () => {
      clearTimeout(t0);
      clearInterval(iv);
    };
  }, [poll]);
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, []);
  const loadTracks = useCallback(() => {
    api<{ tracks: Track[] }>(`/music?q=${encodeURIComponent(q.trim())}`, { token })
      .then((r) => setTracks(r.tracks))
      .catch(() => {});
  }, [q, token]);
  useEffect(() => {
    const t = setTimeout(loadTracks, 250);
    return () => clearTimeout(t);
  }, [loadTracks]);
  useEffect(() => {
    if (me) setIsAdmin(!!(me as { isAdmin?: boolean }).isAdmin);
  }, [me]);

  // Keep the speaker on the same song and the same moment as the radio.
  const cur = radio?.now ?? null;
  useEffect(() => {
    if (!listening || !cur) {
      try {
        player.pause();
      } catch {}
      playing.current = null;
      return;
    }
    if (playing.current !== cur.id) {
      playing.current = cur.id;
      player.replace({ uri: `${API_URL}/api/music/${cur.id}/stream`, headers: { authorization: `Bearer ${token}` } });
    }
  }, [listening, cur, player, token]);
  const loadedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!listening || !cur || !status.isLoaded) return;
    const expected = (Date.now() + skew.current - cur.startedAt) / 1000;
    if (loadedFor.current !== cur.id) {
      loadedFor.current = cur.id;
      void player.seekTo(Math.max(0, expected)).then(() => player.play());
    } else if (Math.abs(status.currentTime - expected) > 4 && expected < status.duration) {
      void player.seekTo(expected);
    }
  }, [listening, cur, status.isLoaded, status.currentTime, status.duration, player]);

  const pos = cur ? Math.min(cur.durationMs, Math.max(0, now + skew.current - cur.startedAt)) : 0;

  async function run(fn: () => Promise<unknown>, ok = "") {
    setMsg("");
    try {
      await fn();
      if (ok) setMsg(ok);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  async function choose() {
    const r = await DocumentPicker.getDocumentAsync({ type: "audio/*", copyToCacheDirectory: true });
    const a = r.canceled ? null : r.assets[0];
    if (!a) return;
    setMsg("Reading the song…");
    const ms = await songLengthMs(a.uri);
    setMsg("");
    if (ms < 5000) return setMsg("That file can't be played, or it is shorter than 5 seconds.");
    setPick({ uri: a.uri, name: a.name, mime: a.mimeType ?? "audio/mpeg", ms });
    setTitle(a.name.replace(/\.[a-z0-9]{2,4}$/i, ""));
    setRights(false);
  }
  async function upload() {
    if (!pick) return;
    setBusy(true);
    await run(
      () => putFile("/music", "POST", pick.uri, pick.mime, token, { "x-title": encodeURIComponent(title), "x-artist": encodeURIComponent(artist), "x-file": encodeURIComponent(pick.name), "x-duration-ms": String(pick.ms), "x-rights": rights ? "1" : "0" }).then(() => {
        setPick(null);
        setArtist("");
        loadTracks();
        void poll();
      }),
      "Added to the library 🎶",
    );
    setBusy(false);
  }

  return (
    <SettingScreen title="Royal Radio">
      {msg ? <T size={13}>{msg}</T> : null}
      <View style={{ padding: 14, borderRadius: 18, backgroundColor: "rgba(255,255,255,0.08)", gap: 8 }}>
        {cur ? (
          <>
            <T muted size={12}>
              NOW PLAYING · {radio?.listeners ?? 0} listening
            </T>
            <T heavy size={20}>
              {cur.title}
            </T>
            <T muted size={13}>
              {cur.artist ? `${cur.artist} · ` : ""}added by {cur.uploader}
            </T>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.15)", overflow: "hidden" }}>
              <View style={{ height: 6, width: `${(pos / cur.durationMs) * 100}%`, backgroundColor: "#6f6cff" }} />
            </View>
            <T muted size={12}>
              {mmss(pos)} / {mmss(cur.durationMs)}
            </T>
          </>
        ) : (
          <T muted>The radio is quiet. Add the first song below and it will start playing for everyone.</T>
        )}
        <Button label={listening ? "⏸  Stop listening" : "▶  Listen live"} onPress={() => setListening((l) => !l)} />
        {isAdmin && cur ? <Button kind="secondary" label="Skip song" onPress={() => run(() => api("/radio/skip", { token, body: {} }).then(poll))} /> : null}
        {radio && radio.queue.length > 0 ? (
          <View style={{ gap: 2 }}>
            <T muted size={12}>
              UP NEXT
            </T>
            {radio.queue.map((s, i) => (
              <T key={s.id} size={13}>
                {i + 1}. {s.title} <T muted size={12}>(chosen by {s.by})</T>
              </T>
            ))}
          </View>
        ) : null}
      </View>

      <T heavy style={{ marginTop: 8 }}>
        Add a song
      </T>
      {pick ? (
        <View style={{ gap: 8 }}>
          <TextInput accessibilityLabel="Song title" value={title} onChangeText={setTitle} placeholder="Title" placeholderTextColor={colors.muted} maxLength={100} style={inputStyle(colors)} />
          <TextInput accessibilityLabel="Artist" value={artist} onChangeText={setArtist} placeholder="Artist (optional)" placeholderTextColor={colors.muted} maxLength={100} style={inputStyle(colors)} />
          <T muted size={12}>
            {mmss(pick.ms)} · up to 15 MB and 25 minutes
          </T>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: rights }} onPress={() => setRights(!rights)} style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
            <T size={20}>{rights ? "☑" : "☐"}</T>
            <T size={13} style={{ flex: 1 }}>
              I made this music, or I have permission to share it here. It will be played to everyone and admins can remove it.
            </T>
          </Pressable>
          <Button label={busy ? "Uploading…" : "Add to library"} disabled={busy || !rights || !title.trim()} onPress={upload} />
          <Button kind="secondary" label="Cancel" onPress={() => setPick(null)} />
        </View>
      ) : (
        <Button label="Choose a song file" onPress={choose} />
      )}

      <T heavy style={{ marginTop: 8 }}>
        Music library ({tracks.length})
      </T>
      <TextInput accessibilityLabel="Search the library" value={q} onChangeText={setQ} placeholder="Search songs or artists" placeholderTextColor={colors.muted} style={inputStyle(colors)} />
      {tracks.length === 0 ? <T muted>No songs yet.</T> : null}
      {tracks.map((t) => (
        <View key={t.id} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 }}>
          <View style={{ flex: 1 }}>
            <T semi numberOfLines={1}>
              {t.title}
            </T>
            <T muted size={12} numberOfLines={1}>
              {t.artist ? `${t.artist} · ` : ""}
              {mmss(t.durationMs)} · by {t.uploader} · {t.plays} play{t.plays === 1 ? "" : "s"}
            </T>
          </View>
          <Pressable accessibilityRole="button" onPress={() => run(() => api("/radio/request", { token, body: { trackId: t.id } }).then(poll), `“${t.title}” will play next.`)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: "#6f6cff" }}>
            <T heavy size={12} style={{ color: "#fff" }}>
              Play next
            </T>
          </Pressable>
          {t.mine || isAdmin ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${t.title}`}
              onPress={() =>
                Alert.alert("Remove song?", t.title, [
                  { text: "Cancel", style: "cancel" },
                  { text: "Remove", style: "destructive", onPress: () => void run(() => api(`/music/${t.id}`, { token, method: "DELETE" }).then(() => { loadTracks(); void poll(); }), "Removed.") },
                ])
              }
              style={{ paddingHorizontal: 10, paddingVertical: 8 }}
            >
              <T size={16}>🗑</T>
            </Pressable>
          ) : null}
        </View>
      ))}
    </SettingScreen>
  );
}
