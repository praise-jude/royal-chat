export default function Avatar({
  initials,
  tone,
  size,
  ring,
}: {
  initials: string;
  tone?: "neutral" | "alt";
  size: number;
  ring?: "new" | "seen";
}) {
  return (
    <div
      className={`avatar ${tone ?? ""} ${ring ? `ring-${ring}` : ""}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.34) }}
      aria-hidden
    >
      {initials}
    </div>
  );
}
