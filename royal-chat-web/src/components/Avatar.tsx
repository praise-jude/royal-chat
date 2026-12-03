import { initials as toInitials } from "@/lib/api";

type Props = {
  /** Full name; initials are derived from it. */
  name?: string;
  /** Pre-computed initials (used by the Calls and Updates screens). */
  initials?: string;
  tone?: "neutral" | "alt";
  ring?: "new" | "seen";
  size: number;
  online?: boolean;
  /** When set with `v` (the photo version), shows that person's profile photo. */
  userId?: string;
  v?: number;
};

/** Round avatar: the profile photo when one is set, otherwise initials. */
export default function Avatar({ name, initials, tone, ring, size, online, userId, v }: Props) {
  const cls = ["avatar", tone, ring ? `ring-${ring}` : ""].filter(Boolean).join(" ");
  return (
    <div className="avatar-wrap" aria-hidden>
      <div className={cls} style={{ width: size, height: size, fontSize: Math.round(size * 0.34), overflow: ring ? undefined : "hidden" }}>
        {userId && v ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/users/${userId}/avatar?v=${v}`} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }} />
        ) : (
          (initials ?? toInitials(name ?? ""))
        )}
      </div>
      {online && <span className="online-dot" />}
    </div>
  );
}
