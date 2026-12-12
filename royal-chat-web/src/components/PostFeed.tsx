"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Avatar from "@/components/Avatar";
import OminetIcon from "@/components/OminetIcon";
import VerifiedBadge from "@/components/VerifiedBadge";
import { ago, api, peek } from "@/lib/api";
import { MAX_PHOTO, MAX_VIDEO, PHOTO_TYPES, POST_REACTIONS, REPORT_REASONS, VIDEO_TYPES, mergeFirstPage, withReaction, type FeedPost, type PostCard, type PostComment, type ReactionKind } from "@/lib/posts";

type Posted = { post: FeedPost; warning?: string };

/** Sends a post: a picture or video goes as the request body with the words in a header, anything else as JSON. */
async function publish(text: string, media: File | null, repostOf?: number, onProgress?: (percent: number) => void): Promise<Posted> {
  if (!media) return api<Posted>("/posts", { body: { body: text, repostOf } });
  // XMLHttpRequest rather than fetch: it says how much of the file has gone, which matters for a video on a slow line.
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    const lost = () => reject(new Error("The upload didn't finish. Check your connection and try again."));
    x.open("POST", "/api/posts");
    x.setRequestHeader("content-type", media.type);
    x.setRequestHeader("x-body", encodeURIComponent(text));
    x.upload.onprogress = (e) => e.lengthComputable && onProgress?.(Math.floor((e.loaded / e.total) * 100));
    x.onerror = lost;
    x.onabort = lost;
    x.onload = () => {
      let d: Partial<Posted> & { error?: string } = {};
      try {
        d = JSON.parse(x.responseText);
      } catch {}
      if (x.status >= 200 && x.status < 300 && d.post) resolve(d as Posted);
      else reject(new Error(d.error ?? "Upload failed."));
    };
    x.send(media);
  });
}

function Composer({ onPosted, onNote }: { onPosted: (p: FeedPost) => void; onNote: (m: string) => void }) {
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  const isVideo = !!photo && VIDEO_TYPES.includes(photo.type);

  function pick(f: File | null) {
    if (f) {
      const video = VIDEO_TYPES.includes(f.type);
      if (!video && !PHOTO_TYPES.includes(f.type)) return onNote("Choose a JPEG, PNG or WebP picture, or an MP4, WebM or MOV video.");
      if (f.size > (video ? MAX_VIDEO : MAX_PHOTO)) return onNote(`${video ? "Videos" : "Pictures"} can be up to ${(video ? MAX_VIDEO : MAX_PHOTO) / 1048576} MB.`);
      onNote("");
    }
    if (preview) URL.revokeObjectURL(preview);
    setPhoto(f);
    setPreview(f ? URL.createObjectURL(f) : "");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      setSent(0);
      const r = await publish(text.trim(), photo, undefined, setSent);
      onPosted(r.post);
      setText("");
      pick(null);
      onNote(r.warning ?? "");
    } catch (err) {
      onNote((err as Error).message);
    }
    setBusy(false);
  }

  return (
    <form className="post-card composer-card" onSubmit={submit}>
      <textarea className="input" aria-label="Write a post" placeholder="What's on your mind?" rows={2} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
      {preview && (
        <div className="post-preview">
          {isVideo ? (
            <video src={preview} controls playsInline preload="metadata" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Picture to post" />
          )}
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => pick(null)}>
            {isVideo ? "Remove video" : "Remove picture"}
          </button>
        </div>
      )}
      <div className="post-compose-row">
        <input
          ref={file}
          type="file"
          accept={[...PHOTO_TYPES, ...VIDEO_TYPES].join(",")}
          hidden
          onChange={(e) => {
            pick(e.target.files?.[0] ?? null);
            e.target.value = "";
          }}
        />
        <button type="button" className="post-act" onClick={() => file.current?.click()}>
          <OminetIcon name="image" /> Photo / Video
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy || (!text.trim() && !photo)}>
          {busy ? (photo && sent < 100 ? `Uploading ${sent}%` : "Posting…") : "Post"}
        </button>
      </div>
    </form>
  );
}

function Who({ post, onProfile }: { post: PostCard; onProfile: (id: string) => void }) {
  return (
    <button type="button" className="post-who" onClick={() => onProfile(post.author.id)}>
      <Avatar name={post.author.displayName} size={40} userId={post.author.id} v={post.author.avatarV} />
      <span>
        <b>
          {post.author.displayName}
          {post.author.verified && <VerifiedBadge size={14} />}
        </b>
        <small className="text-muted">{ago(post.at)}</small>
      </span>
    </button>
  );
}

function Content({ post }: { post: PostCard }) {
  return (
    <>
      {post.body && <p className="post-text">{post.body}</p>}
      {post.video && <video className="post-photo" src={`/api/posts/${post.id}/photo`} controls playsInline preload="metadata" />}
      {post.photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="post-photo" src={`/api/posts/${post.id}/photo`} alt={post.body || `Picture from ${post.author.displayName}`} loading="lazy" />
      )}
    </>
  );
}

/** Tap to like; rest the pointer on it (or hold on a touch screen) for the other reactions. */
function ReactButton({ mine, onPick }: { mine: string | null; onPick: (kind: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const held = useRef(false);
  const later = (v: boolean, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(v), ms);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  const current = POST_REACTIONS.find((r) => r.kind === mine);

  return (
    <div className="react-wrap" onPointerEnter={(e) => e.pointerType === "mouse" && later(true, 350)} onPointerLeave={(e) => e.pointerType === "mouse" && later(false, 300)} onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
      {open && (
        <div className="react-picker" role="group" aria-label="Reactions">
          {POST_REACTIONS.map((r) => (
            <button
              key={r.kind}
              type="button"
              aria-label={r.label}
              aria-pressed={mine === r.kind}
              title={r.label}
              onClick={() => {
                setOpen(false);
                onPick(mine === r.kind ? null : r.kind);
              }}
            >
              <OminetIcon name={r.kind} size={26} variant={mine === r.kind ? "branded" : "outline"} />
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        className={`post-act ${mine ? "on" : ""}`}
        aria-pressed={!!mine}
        onPointerDown={(e) => {
          held.current = false;
          if (e.pointerType === "mouse") return;
          clearTimeout(timer.current);
          timer.current = setTimeout(() => {
            held.current = true;
            setOpen(true);
          }, 400);
        }}
        onPointerUp={(e) => {
          if (e.pointerType !== "mouse" && !held.current) clearTimeout(timer.current);
        }}
        onContextMenu={(e) => e.preventDefault()}
        onClick={() => {
          if (held.current) {
            held.current = false;
            return;
          }
          clearTimeout(timer.current);
          setOpen(false);
          onPick(mine ? null : "like");
        }}
      >
        <OminetIcon key={mine ?? "none"} name={current?.kind ?? "like"} variant={mine ? "branded" : "outline"} />
        {current?.label ?? "Like"}
      </button>
      <button type="button" className="react-more" aria-label="Choose a reaction" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        ▴
      </button>
    </div>
  );
}

function Comments({ postId, onCount, onNote, onProfile }: { postId: number; onCount: (n: number) => void; onNote: (m: string) => void; onProfile: (id: string) => void }) {
  const [list, setList] = useState<PostComment[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const count = useRef(onCount);
  useEffect(() => {
    count.current = onCount;
  });
  const load = useCallback(async () => {
    const r = await api<{ comments: PostComment[] }>(`/posts/${postId}/comments`);
    setList(r.comments);
    count.current(r.comments.length);
  }, [postId]);
  useEffect(() => {
    const t = setTimeout(() => void load().catch((e) => onNote((e as Error).message)), 0);
    return () => clearTimeout(t);
  }, [load, onNote]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api<{ warning?: string }>(`/posts/${postId}/comments`, { body: { body: text.trim() } });
      setText("");
      onNote(r.warning ?? "");
      await load();
    } catch (err) {
      onNote((err as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="post-comments">
      {list === null && <small className="text-muted">Loading comments…</small>}
      {list?.map((c) => (
        <div key={c.id} className="post-comment">
          <button type="button" className="post-comment-av" aria-label={`Open ${c.author.displayName}'s profile`} onClick={() => onProfile(c.author.id)}>
            <Avatar name={c.author.displayName} size={30} userId={c.author.id} v={c.author.avatarV} />
          </button>
          <div>
            <div className="post-comment-bubble">
              <b>
                {c.author.displayName}
                {c.author.verified && <VerifiedBadge size={12} />}
              </b>
              <span>{c.body}</span>
            </div>
            <small className="text-muted">
              {ago(c.at)}
              {c.mine && (
                <button type="button" onClick={() => void api(`/posts/${postId}/comments/${c.id}`, { method: "DELETE" }).then(load).catch((e) => onNote((e as Error).message))}>
                  Delete
                </button>
              )}
            </small>
          </div>
        </div>
      ))}
      <form className="post-comment-form" onSubmit={add}>
        <input className="input" aria-label="Write a comment" placeholder="Write a comment…" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="btn btn-primary btn-icon send-btn" aria-label="Send comment" disabled={busy || !text.trim()}>
          <OminetIcon name="send" size={18} />
        </button>
      </form>
    </div>
  );
}

function PostItem({ post, onChange, onRefresh, onNote, onProfile }: { post: FeedPost; onChange: (p: FeedPost) => void; onRefresh: () => void; onNote: (m: string) => void; onProfile: (id: string) => void }) {
  const [showComments, setShowComments] = useState(false);
  const [menu, setMenu] = useState<"" | "post" | "repost">("");
  const [quote, setQuote] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  // What a repost button acts on: a plain repost stands for its original.
  const plain = !!post.repost && !post.body;
  const targetId = plain ? (post.repost?.original?.id ?? null) : post.id;
  const total = Object.values(post.reactions).reduce((a, b) => a + b, 0);
  const top = Object.entries(post.reactions)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  const run = async (work: () => Promise<unknown>, ok = "") => {
    setMenu("");
    try {
      await work();
      onNote(ok);
    } catch (e) {
      onNote((e as Error).message);
    }
    onRefresh();
  };
  function react(kind: string | null) {
    onChange(withReaction(post, kind));
    void api(`/posts/${post.id}/reaction`, { method: "PUT", body: { kind } }).catch((e) => {
      onNote((e as Error).message);
      onRefresh();
    });
  }

  return (
    <article className="post-card">
      {post.repost && (
        <div className="post-reposted text-muted">
          <OminetIcon name="repost" size={15} /> {post.mine ? "You" : post.author.displayName} reposted
        </div>
      )}
      <header className="post-head">
        <Who post={post} onProfile={onProfile} />
        <div style={{ position: "relative" }}>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Post options" aria-expanded={menu === "post"} onClick={() => setMenu(menu === "post" ? "" : "post")}>
            <OminetIcon name="more" size={20} />
          </button>
          {menu === "post" && (
            <div className="menu post-menu" role="menu">
              {post.mine ? (
                <button type="button" role="menuitem" onClick={() => confirm("Delete this post?") && void run(() => api(`/posts/${post.id}`, { method: "DELETE" }), "Post deleted.")}>
                  <OminetIcon name="error" size={16} /> Delete post
                </button>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenu("");
                    setReporting(true);
                  }}
                >
                  <OminetIcon name="warning" size={16} /> Report post
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {post.hidden && <p className="post-flag">Hidden while our safety team reviews it. Only you can see it.</p>}
      {reporting && (
        <div className="post-report" role="group" aria-label="Report this post">
          <span className="text-muted">Why are you reporting it?</span>
          {REPORT_REASONS.map((reason) => (
            <button
              key={reason}
              type="button"
              className="chip"
              onClick={() => {
                setReporting(false);
                void run(() => api("/reports", { body: { userId: post.author.id, reason, details: `Post #${post.id}: ${post.body.slice(0, 400)}` } }), "Thanks. Our team will take a look.");
              }}
            >
              {reason}
            </button>
          ))}
          <button type="button" className="btn btn-ghost" onClick={() => setReporting(false)}>
            Cancel
          </button>
        </div>
      )}

      {!plain && <Content post={post} />}
      {post.repost &&
        (post.repost.original ? (
          <div className="post-original">
            <Who post={post.repost.original} onProfile={onProfile} />
            <Content post={post.repost.original} />
          </div>
        ) : (
          <div className="post-original text-muted">This post is no longer available.</div>
        ))}

      {(total > 0 || post.comments > 0 || post.reposts > 0) && (
        <div className="post-stats text-muted">
          <span className="post-tally">
            {top.map(([kind]) => (
              <OminetIcon key={kind} name={kind as ReactionKind} variant="branded" size={17} />
            ))}
            {total > 0 && <span>{total}</span>}
          </span>
          <span>
            {post.comments > 0 && (
              <button type="button" onClick={() => setShowComments((v) => !v)}>
                {post.comments} {post.comments === 1 ? "comment" : "comments"}
              </button>
            )}
            {post.reposts > 0 && (
              <span>
                {post.comments > 0 && " · "}
                {post.reposts} {post.reposts === 1 ? "repost" : "reposts"}
              </span>
            )}
          </span>
        </div>
      )}

      <div className="post-actions">
        <ReactButton mine={post.myReaction} onPick={react} />
        <button type="button" className="post-act" aria-expanded={showComments} onClick={() => setShowComments((v) => !v)}>
          <OminetIcon name="comment" /> Comment
        </button>
        <div style={{ position: "relative" }}>
          <button type="button" className={`post-act ${post.reposted ? "on" : ""}`} aria-expanded={menu === "repost"} disabled={!targetId} onClick={() => setMenu(menu === "repost" ? "" : "repost")}>
            <OminetIcon name="repost" variant={post.reposted ? "branded" : "outline"} /> {post.reposted ? "Reposted" : "Repost"}
          </button>
          {menu === "repost" && targetId && (
            <div className="menu repost-menu" role="menu">
              {post.reposted ? (
                <button type="button" role="menuitem" onClick={() => void run(() => api(`/posts?repostOf=${targetId}`, { method: "DELETE" }), "Repost removed.")}>
                  <OminetIcon name="error" size={16} /> Undo repost
                </button>
              ) : (
                <button type="button" role="menuitem" onClick={() => void run(() => publish("", null, targetId), "Reposted.")}>
                  <OminetIcon name="repost" size={16} /> Repost now
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu("");
                  setQuote("");
                }}
              >
                <OminetIcon name="writing" size={16} /> Repost with your words
              </button>
            </div>
          )}
        </div>
      </div>

      {quote !== null && targetId && (
        <form
          className="post-comment-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              await publish(quote.trim(), null, targetId);
              setQuote(null);
            }, "Reposted.");
          }}
        >
          <input className="input" autoFocus aria-label="Your words" placeholder="Add your words…" maxLength={2000} value={quote} onChange={(e) => setQuote(e.target.value)} />
          <button type="submit" className="btn btn-primary" disabled={!quote.trim()}>
            Repost
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setQuote(null)}>
            Cancel
          </button>
        </form>
      )}

      {showComments && <Comments postId={post.id} onCount={(n) => n !== post.comments && onChange({ ...post, comments: n })} onNote={onNote} onProfile={onProfile} />}
    </article>
  );
}

/** Every member's posts, newest first. */
export default function PostFeed({ onProfile }: { onProfile: (id: string) => void }) {
  const [posts, setPosts] = useState<FeedPost[] | null>(() => peek<{ posts: FeedPost[] }>("/posts")?.posts ?? null);
  const [end, setEnd] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(() => {
    api<{ posts: FeedPost[] }>("/posts")
      .then((r) => setPosts((old) => mergeFirstPage(old ?? [], r.posts)))
      .catch((e) => setNote((e as Error).message));
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    const iv = setInterval(load, 20000);
    return () => {
      clearTimeout(t);
      clearInterval(iv);
    };
  }, [load]);

  async function more() {
    const last = posts?.[posts.length - 1];
    if (!last) return;
    try {
      const r = await api<{ posts: FeedPost[] }>(`/posts?before=${last.id}`);
      setPosts((old) => [...(old ?? []), ...r.posts]);
      if (r.posts.length < 20) setEnd(true);
    } catch (e) {
      setNote((e as Error).message);
    }
  }

  return (
    <section className="post-feed" aria-label="Posts">
      <Composer onPosted={(p) => setPosts((old) => [p, ...(old ?? [])])} onNote={setNote} />
      {note && (
        <p role="status" className="text-muted">
          {note}
        </p>
      )}
      {posts === null && <p className="text-muted">Loading posts…</p>}
      {posts?.length === 0 && <p className="text-muted">No posts yet. Be the first to share something.</p>}
      {posts?.map((p) => (
        <PostItem key={p.id} post={p} onProfile={onProfile} onNote={setNote} onRefresh={load} onChange={(next) => setPosts((old) => old?.map((x) => (x.id === next.id ? next : x)) ?? null)} />
      ))}
      {posts && posts.length >= 20 && !end && (
        <button type="button" className="btn btn-secondary" onClick={more}>
          Show more
        </button>
      )}
    </section>
  );
}
