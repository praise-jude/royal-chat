export type PostAuthor = { id: string; username: string; displayName: string; avatarV: number; verified: boolean };
export type PostCard = { id: number; body: string; at: string; photo: boolean; video?: boolean; author: PostAuthor };

// What a post can carry. The server enforces the same limits.
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];
export const MAX_PHOTO = 8 * 1024 * 1024;
export const MAX_VIDEO = 50 * 1024 * 1024;
export type FeedPost = PostCard & {
  mine: boolean;
  hidden: boolean;
  repost: { original: PostCard | null } | null;
  reactions: Record<string, number>;
  myReaction: string | null;
  comments: number;
  reposts: number;
  reposted: boolean;
};
export type PostComment = { id: number; body: string; at: string; mine: boolean; author: Omit<PostAuthor, "username"> };

export const POST_REACTIONS = [
  { kind: "like", label: "Like" },
  { kind: "love", label: "Love" },
  { kind: "celebrate", label: "Celebrate" },
  { kind: "support", label: "Support" },
  { kind: "insightful", label: "Insightful" },
  { kind: "respect", label: "Respect" },
] as const;
export type ReactionKind = (typeof POST_REACTIONS)[number]["kind"];

export const REPORT_REASONS = ["Spam", "Harassment", "Scam or fraud", "Inappropriate content", "Fake account", "Other"];

/** The post after I set (or clear) my reaction, so the screen answers the tap at once. */
export function withReaction(p: FeedPost, kind: string | null): FeedPost {
  const reactions = { ...p.reactions };
  if (p.myReaction) reactions[p.myReaction] = (reactions[p.myReaction] ?? 1) - 1;
  if (kind) reactions[kind] = (reactions[kind] ?? 0) + 1;
  for (const k of Object.keys(reactions)) if (reactions[k] <= 0) delete reactions[k];
  return { ...p, reactions, myReaction: kind };
}

/** A fresh first page laid over what is already loaded: new posts appear, deleted ones go, older pages stay. */
export function mergeFirstPage(old: FeedPost[], first: FeedPost[]) {
  const oldest = first.length === 20 ? first[first.length - 1].id : 0;
  return [...first, ...(oldest ? old.filter((p) => p.id < oldest) : [])];
}
