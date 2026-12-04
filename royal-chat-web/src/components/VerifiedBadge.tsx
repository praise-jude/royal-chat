/** Dark blue verified tick (a scalloped seal with a white check) for verified accounts, like Facebook's. */
export default function VerifiedBadge({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label="Verified account" style={{ marginLeft: 4, verticalAlign: "-3px", flex: "none" }}>
      <path d="M12 1.5l2.4 1.7 2.9-.1 1 2.8 2.4 1.7-.9 2.8.9 2.8-2.4 1.7-1 2.8-2.9-.1L12 22.5l-2.4-1.7-2.9.1-1-2.8-2.4-1.7.9-2.8-.9-2.8 2.4-1.7 1-2.8 2.9.1z" fill="#1558d6" stroke="#1558d6" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M7.6 12.4l3 3 5.9-6.2" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
