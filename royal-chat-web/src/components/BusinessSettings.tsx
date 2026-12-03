"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, Plus, Trash2, Zap } from "lucide-react";
import { ApiError, CURRENCIES, api, money, type Biz, type CatalogItem, type QuickReply } from "@/lib/api";

const EMPTY: Biz = { name: "", category: "Other", description: "", address: "", hours: "", website: "" };

/** Royal Business: your business profile, product catalogue and quick replies. */
export default function BusinessSettings() {
  const [biz, setBiz] = useState<Biz | null>(null);
  const [cats, setCats] = useState<string[]>([]);
  const [form, setForm] = useState<Biz>(EMPTY);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [replies, setReplies] = useState<QuickReply[]>([]);
  const [msg, setMsg] = useState("");
  const [item, setItem] = useState({ name: "", price: "", currency: "NGN", description: "" });
  const [itemPhoto, setItemPhoto] = useState<File | null>(null);
  const [qr, setQr] = useState({ shortcut: "", text: "" });
  const photoInput = useRef<HTMLInputElement>(null);
  const [photoFor, setPhotoFor] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [b, c, r] = await Promise.all([api<{ business: Biz | null; categories: string[] }>("/business"), api<{ items: CatalogItem[] }>("/business/catalog"), api<{ replies: QuickReply[] }>("/business/replies")]);
    setBiz(b.business);
    setCats(b.categories);
    setForm(b.business ?? EMPTY);
    setItems(c.items);
    setReplies(r.replies);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => void load().catch(() => {}), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function run(fn: () => Promise<unknown>, ok = "Saved.") {
    setMsg("");
    try {
      await fn();
      await load();
      setMsg(ok);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  const putPhoto = async (id: string, f: File) => {
    const res = await fetch(`/api/business/catalog/${id}/photo`, { method: "PUT", headers: { "content-type": f.type }, body: f });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(d.error ?? "Upload failed.", res.status);
  };

  return (
    <>
      <p className="text-muted">Show your business to members: a business card, a catalogue of what you sell, and quick replies for common questions.</p>
      {msg && <p role="status">{msg}</p>}

      <h3>Business profile</h3>
      <form
        style={{ display: "grid", gap: 8, maxWidth: 520 }}
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => api("/business", { method: "PUT", body: form }), biz ? "Business profile updated." : "Your business profile is live.");
        }}
      >
        <input className="input" aria-label="Business name" placeholder="Business name" maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <select className="input" aria-label="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
          {cats.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <textarea className="input" aria-label="About the business" placeholder="What do you do? (shown on your profile)" rows={3} maxLength={500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        <input className="input" aria-label="Address" placeholder="Address or area" maxLength={160} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        <input className="input" aria-label="Opening hours" placeholder="Opening hours, e.g. Mon–Sat 9am–6pm" maxLength={120} value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} />
        <input className="input" aria-label="Website" placeholder="Website (optional)" maxLength={200} value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} />
        <div style={{ display: "flex", gap: 8 }}>
          <button type="submit" className="btn btn-primary">
            {biz ? "Save changes" : "Create business profile"}
          </button>
          {biz && (
            <button type="button" className="btn btn-ghost" onClick={() => window.confirm("Turn off your business profile? Your catalogue is kept.") && void run(() => api("/business", { method: "DELETE" }), "Business profile turned off.")}>
              Turn off
            </button>
          )}
        </div>
      </form>

      {biz && (
        <>
          <h3 style={{ marginTop: 24 }}>Catalogue ({items.length})</h3>
          <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f && photoFor) void run(() => putPhoto(photoFor, f), "Picture added."); }} />
          <form
            style={{ display: "grid", gap: 8, maxWidth: 520 }}
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                const r = await api<{ item: CatalogItem }>("/business/catalog", { body: item });
                if (itemPhoto) await putPhoto(r.item.id, itemPhoto);
                setItem({ name: "", price: "", currency: item.currency, description: "" });
                setItemPhoto(null);
              }, "Item added.");
            }}
          >
            <input className="input" aria-label="Item name" placeholder="Product or service name" maxLength={80} value={item.name} onChange={(e) => setItem({ ...item, name: e.target.value })} required />
            <div style={{ display: "flex", gap: 8 }}>
              <select className="input" aria-label="Currency" style={{ maxWidth: 100 }} value={item.currency} onChange={(e) => setItem({ ...item, currency: e.target.value })}>
                {CURRENCIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <input className="input" aria-label="Price" type="number" min="0" step="any" placeholder="Price (leave empty for “ask”)" value={item.price} onChange={(e) => setItem({ ...item, price: e.target.value })} />
            </div>
            <input className="input" aria-label="Item description" placeholder="Short description (optional)" maxLength={400} value={item.description} onChange={(e) => setItem({ ...item, description: e.target.value })} />
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <label className="btn btn-secondary" style={{ cursor: "pointer" }}>
                <ImagePlus size={16} /> {itemPhoto ? itemPhoto.name.slice(0, 22) : "Add a picture"}
                <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => setItemPhoto(e.target.files?.[0] ?? null)} />
              </label>
              <button type="submit" className="btn btn-primary">
                <Plus size={16} /> Add to catalogue
              </button>
            </div>
          </form>
          <div className="catalog-grid" style={{ marginTop: 12 }}>
            {items.map((it) => (
              <div key={it.id} className={`catalog-card ${it.available ? "" : "sold"}`}>
                <button type="button" className="catalog-img" aria-label="Change picture" onClick={() => { setPhotoFor(it.id); photoInput.current?.click(); }}>
                  {it.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/catalog/${it.id}/photo`} alt={it.name} />
                  ) : (
                    <ImagePlus size={24} />
                  )}
                </button>
                <strong>{it.name}</strong>
                <span className="text-muted">{money(it.price, it.currency)}</span>
                <div style={{ display: "flex", gap: 4 }}>
                  <button type="button" className="btn btn-ghost" onClick={() => run(() => api(`/business/catalog/${it.id}`, { method: "PATCH", body: { available: !it.available } }), "Updated.")}>
                    {it.available ? "Mark sold out" : "Back in stock"}
                  </button>
                  <button type="button" className="btn btn-ghost btn-icon" aria-label={`Delete ${it.name}`} onClick={() => window.confirm(`Delete ${it.name}?`) && void run(() => api(`/business/catalog/${it.id}`, { method: "DELETE" }), "Deleted.")}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <h3 style={{ marginTop: 24 }}>Quick replies</h3>
      <p className="text-muted">Save answers you send often. In any chat type <b>/</b> and the shortcut (for example <b>/hours</b>) to drop it into your message.</p>
      <form
        style={{ display: "grid", gap: 8, maxWidth: 520 }}
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await api("/business/replies", { body: qr });
            setQr({ shortcut: "", text: "" });
          }, "Quick reply saved.");
        }}
      >
        <input className="input" aria-label="Shortcut" placeholder="Shortcut, e.g. hours" maxLength={21} value={qr.shortcut} onChange={(e) => setQr({ ...qr, shortcut: e.target.value.toLowerCase().replace(/[^a-z0-9_/]/g, "") })} required />
        <textarea className="input" aria-label="Message" placeholder="The message to send" rows={2} maxLength={1000} value={qr.text} onChange={(e) => setQr({ ...qr, text: e.target.value })} required />
        <button type="submit" className="btn btn-secondary">
          <Zap size={16} /> Save quick reply
        </button>
      </form>
      <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
        {replies.map((r) => (
          <div key={r.id} className="admin-user">
            <div style={{ minWidth: 0 }}>
              <strong>/{r.shortcut}</strong>
              <small className="text-muted" style={{ display: "block", whiteSpace: "pre-wrap" }}>
                {r.text}
              </small>
            </div>
            <button type="button" className="btn btn-ghost btn-icon" aria-label={`Delete /${r.shortcut}`} onClick={() => run(() => api(`/business/replies/${r.id}`, { method: "DELETE" }), "Deleted.")}>
              <Trash2 size={15} />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
