"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Coins, MessageCircle, Plus, Radio, Search } from "lucide-react";
import Avatar from "@/components/Avatar";
import MemberProfile from "@/components/MemberProfile";
import PostFeed from "@/components/PostFeed";
import StoryViewer from "@/components/StoryViewer";
import VerifiedBadge from "@/components/VerifiedBadge";
import { ago, api, money, peek, type Person, type StatusGroup, type Wallet } from "@/lib/api";

type FeedItem = { id: string; name: string; description: string; price: number | null; currency: string; photo: boolean; available: boolean; business: { name: string; category: string }; owner: Person; following: boolean };
type LiveItem = { id: string; title: string; host: { id: string; name: string; avatarV: number; verified: boolean }; viewers: number };

/** Member dashboard: your stories board, who is live, and a catalogue feed from businesses. */
export default function HomeView() {
  const router = useRouter();
  const [me, setMe] = useState<{ displayName: string } | null>(() => peek<{ user: { displayName: string } }>("/me")?.user ?? null);
  const [wallet, setWallet] = useState<Wallet | null>(() => peek<Wallet>("/wallet") ?? null);
  const [groups, setGroups] = useState<StatusGroup[]>(() => peek<{ groups: StatusGroup[] }>("/updates")?.groups ?? []);
  const [lives, setLives] = useState<LiveItem[]>(() => peek<{ lives: LiveItem[] }>("/lives")?.lives ?? []);
  const [items, setItems] = useState<FeedItem[]>([]);
  const [cats, setCats] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [viewing, setViewing] = useState<StatusGroup | null>(null);
  const [profile, setProfile] = useState<string | null>(null);
  const [requests, setRequests] = useState(0);
  const [bdays, setBdays] = useState<Person[]>([]);
  const [msg, setMsg] = useState("");
  const [tab, setTab] = useState<"posts" | "shop">("posts");

  const loadTop = useCallback(() => {
    api<{ user: { displayName: string } }>("/me").then((r) => setMe(r.user)).catch(() => {});
    api<Wallet>("/wallet").then(setWallet).catch(() => {});
    api<{ groups: StatusGroup[] }>("/updates").then((r) => setGroups(r.groups)).catch(() => {});
    api<{ lives: LiveItem[] }>("/lives").then((r) => setLives(r.lives)).catch(() => {});
    api<{ incoming: unknown[] }>("/friends").then((r) => setRequests(r.incoming.length)).catch(() => {});
    api<{ contacts: (Person & { birthdayToday: boolean })[] }>("/contacts")
      .then((r) => setBdays(r.contacts.filter((c) => c.birthdayToday)))
      .catch(() => {});
  }, []);
  useEffect(() => {
    const t = setTimeout(loadTop, 0);
    const iv = setInterval(loadTop, 15000);
    return () => {
      clearTimeout(t);
      clearInterval(iv);
    };
  }, [loadTop]);
  useEffect(() => {
    const t = setTimeout(() => {
      api<{ items: FeedItem[]; categories: string[] }>(`/feed/catalog?q=${encodeURIComponent(q.trim())}&category=${encodeURIComponent(cat)}`)
        .then((r) => {
          setItems(r.items);
          setCats(r.categories);
        })
        .catch(() => {});
    }, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [q, cat]);

  async function claim() {
    try {
      const r = await api<{ coins: number; claimed: number }>("/wallet/daily", { body: {} });
      setWallet((w) => (w ? { ...w, coins: r.coins, canClaim: false } : w));
      setMsg(`+${r.claimed} free coins!`);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  const mine = groups.find((g) => g.mine);
  const others = groups.filter((g) => !g.mine);
  const hour = new Date().getHours();
  const hello = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

  return (
    <div className="home-page">
      <header className="home-hero">
        <div>
          <h2 style={{ margin: 0 }}>
            {hello}
            {me ? `, ${me.displayName.split(" ")[0]}` : ""} 👋
          </h2>
          <p className="text-muted" style={{ margin: 0 }}>Here&apos;s what&apos;s happening around you.</p>
        </div>
        <div className="home-chips">
          <span className="gift-coins">
            <Coins size={16} /> {wallet?.coins ?? "…"} coins
          </span>
          {wallet?.canClaim && (
            <button type="button" className="btn btn-secondary" onClick={claim}>
              Claim +{wallet.dailyCoins}
            </button>
          )}
          {requests > 0 && (
            <button type="button" className="btn btn-primary" onClick={() => router.push("/")}>
              {requests} friend request{requests > 1 ? "s" : ""}
            </button>
          )}
        </div>
      </header>
      {msg && <p role="status" className="text-muted">{msg}</p>}

      {bdays.length > 0 && (
        <section aria-label="Birthdays today" className="home-hero" style={{ background: "linear-gradient(135deg, rgba(255,211,107,.25), rgba(255,90,122,.15))" }}>
          <div>
            <h3 style={{ margin: 0 }}>🎂 Birthdays today</h3>
            <p className="text-muted" style={{ margin: 0 }}>Make someone&apos;s day.</p>
          </div>
          <div className="home-chips">
            {bdays.map((b) => (
              <button
                key={b.id}
                type="button"
                className="btn btn-secondary"
                onClick={() =>
                  void api<{ id: string }>("/conversations", { body: { username: b.username } }).then(({ id }) => {
                    sessionStorage.setItem("royal-draft", JSON.stringify({ id, text: `Happy birthday, ${b.displayName.split(" ")[0]}! 🎂🎉` }));
                    router.push("/");
                  })
                }
              >
                <Avatar name={b.displayName} size={22} userId={b.id} v={b.avatarV} /> Wish {b.displayName.split(" ")[0]}
              </button>
            ))}
          </div>
        </section>
      )}

      <section aria-label="Stories">
        <h3 className="section-label" style={{ padding: 0 }}>Stories</h3>
        <div className="story-board">
          <button type="button" className="story-tile add" onClick={() => (mine ? setViewing(mine) : router.push("/updates"))}>
            {mine ? <Avatar name={mine.user.displayName} size={64} ring="seen" userId={mine.user.id} v={mine.user.avatarV} /> : <span className="avatar add" style={{ width: 64, height: 64 }}><Plus size={24} /></span>}
            <b>{mine ? "My story" : "Add story"}</b>
            <small className="text-muted">{mine ? `${mine.statuses.length} · ${mine.statuses.reduce((n, s) => n + s.views, 0)} views` : "Share a moment"}</small>
          </button>
          {mine && (
            <button type="button" className="story-tile" onClick={() => router.push("/updates")}>
              <span className="avatar add" style={{ width: 64, height: 64 }}><Plus size={24} /></span>
              <b>Add</b>
              <small className="text-muted">New story</small>
            </button>
          )}
          {others.map((g) => {
            const fresh = g.statuses.some((s) => !s.viewed);
            const last = g.statuses[g.statuses.length - 1];
            return (
              <button key={g.user.id} type="button" className="story-tile" onClick={() => setViewing(g)} aria-label={`${g.user.displayName}'s story${fresh ? ", new" : ""}`}>
                <Avatar name={g.user.displayName} size={64} ring={fresh ? "new" : "seen"} userId={g.user.id} v={g.user.avatarV} />
                <b>{g.user.displayName.split(" ")[0]}</b>
                <small className="text-muted">{ago(last.at)}</small>
              </button>
            );
          })}
          {others.length === 0 && <p className="text-muted" style={{ alignSelf: "center", margin: 0 }}>Stories from people you chat with, friends and people you follow show up here.</p>}
        </div>
      </section>

      {lives.length > 0 && (
        <section aria-label="Live now">
          <h3 className="section-label" style={{ padding: 0 }}>Live now</h3>
          <div className="story-board">
            {lives.map((l) => (
              <button key={l.id} type="button" className="story-tile" onClick={() => router.push(`/live?watch=${l.id}`)}>
                <Avatar name={l.host.name} size={64} ring="new" userId={l.host.id} v={l.host.avatarV} />
                <b>{l.host.name.split(" ")[0]}</b>
                <small className="live-tag"><Radio size={10} /> LIVE{l.viewers > 0 ? ` · ${l.viewers}` : ""}</small>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="seg feed-switch" role="group" aria-label="Show">
        <button type="button" aria-pressed={tab === "posts"} onClick={() => setTab("posts")}>Posts</button>
        <button type="button" aria-pressed={tab === "shop"} onClick={() => setTab("shop")}>Shop</button>
      </div>

      {tab === "posts" && <PostFeed onProfile={setProfile} />}

      <section aria-label="Catalogue feed" hidden={tab !== "shop"}>
        <h3 className="section-label" style={{ padding: 0 }}>Catalogue feed</h3>
        <div className="feed-tools">
          <span style={{ position: "relative", flex: 1, minWidth: 180 }}>
            <Search size={15} aria-hidden style={{ position: "absolute", left: 12, top: 13, opacity: 0.6 }} />
            <input className="input" style={{ paddingLeft: 34 }} aria-label="Search the catalogue" placeholder="Search products, services and shops" value={q} onChange={(e) => setQ(e.target.value)} />
          </span>
          <div className="seg" role="group" aria-label="Category" style={{ flexWrap: "wrap" }}>
            <button type="button" aria-pressed={cat === ""} onClick={() => setCat("")}>All</button>
            {cats.map((c) => (
              <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>
            ))}
          </div>
        </div>
        {items.length === 0 && <p className="text-muted">No products yet. Businesses can add theirs in Settings → Royal Business.</p>}
        <div className="feed-grid">
          {items.map((it) => (
            <article key={it.id} className={`feed-card ${it.available ? "" : "sold"}`}>
              <button type="button" className="feed-img" onClick={() => setProfile(it.owner.id)} aria-label={`Open ${it.business.name}`}>
                {it.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/catalog/${it.id}/photo`} alt={it.name} loading="lazy" />
                ) : (
                  <span style={{ fontSize: 40 }}>🛍️</span>
                )}
                {!it.available && <em>Sold out</em>}
              </button>
              <div className="feed-body">
                <strong>{it.name}</strong>
                <span className="feed-price">{money(it.price, it.currency)}</span>
                {it.description && <small className="text-muted">{it.description}</small>}
                <button type="button" className="feed-shop" onClick={() => setProfile(it.owner.id)}>
                  <Avatar name={it.owner.displayName} size={22} userId={it.owner.id} v={it.owner.avatarV} />
                  <span>
                    {it.business.name}
                    {it.owner.verified && <VerifiedBadge size={13} />}
                  </span>
                  {it.following && <small className="text-muted">· Following</small>}
                </button>
                {it.available && (
                  <button type="button" className="btn btn-secondary" onClick={() => setProfile(it.owner.id)}>
                    <MessageCircle size={14} /> View shop &amp; ask
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>

      {viewing && <StoryViewer group={viewing} onClose={() => { setViewing(null); loadTop(); }} onChanged={loadTop} />}
      {profile && (
        <MemberProfile
          userId={profile}
          onClose={() => setProfile(null)}
          onMessage={(username, text) => {
            setProfile(null);
            void (async () => {
              try {
                const { id } = await api<{ id: string }>("/conversations", { body: { username } });
                if (text) sessionStorage.setItem("royal-draft", JSON.stringify({ id, text }));
                router.push("/");
              } catch (e) {
                setMsg((e as Error).message);
              }
            })();
          }}
        />
      )}
    </div>
  );
}
