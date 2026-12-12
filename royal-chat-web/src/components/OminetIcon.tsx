import { useId } from "react";
import { OMINET_ICONS, type OminetName } from "@/lib/ominet-icons";

export type OminetVariant = "outline" | "solid" | "branded";

const AC = "var(--icon-accent, currentColor)";
const KO = "var(--icon-knockout, #fff)";
const STOPS = {
  b: ["var(--icon-gb0, #05E1F7)", "var(--icon-gb1, #2B58E8)", "var(--icon-gb2, #8E0FEF)"],
  c: ["var(--icon-gc0, #D24CF7)", "var(--icon-gc1, #E23A7E)", "var(--icon-gc2, #F5A04F)"],
};

/** An icon from the Ominet Digital set. Decorative: the control around it carries the label. */
export default function OminetIcon({ name, variant = "outline", size = 22 }: { name: OminetName; variant?: OminetVariant; size?: number }) {
  const id = useId().replace(/:/g, "");
  const B = `url(#gb${id})`;
  const C = `url(#gc${id})`;
  const paint = {
    outline: { b: ["none", "currentColor"], k: ["none", AC], c: ["none", AC], l: ["none", "currentColor"], a: ["none", AC] },
    solid: { b: ["currentColor", "currentColor"], k: ["none", KO], c: [AC, AC], l: ["none", "currentColor"], a: ["none", AC] },
    branded: { b: [B, "none"], k: ["none", "#fff"], c: [C, "none"], l: ["none", B], a: ["none", C] },
  }[variant];
  return (
    <svg className="oi" viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      {variant === "branded" && (
        <defs>
          {(["b", "c"] as const).map((g) => (
            <linearGradient key={g} id={`g${g}${id}`} gradientUnits="userSpaceOnUse" x1="2" y1="2" x2="22" y2="22">
              {STOPS[g].map((v, i) => (
                <stop key={i} offset={i / 2} style={{ stopColor: v }} />
              ))}
            </linearGradient>
          ))}
        </defs>
      )}
      {OMINET_ICONS[name].map(([role, d, width], i) => (
        <path key={i} d={d} fill={paint[role][0]} stroke={paint[role][1]} strokeWidth={width ?? (variant === "solid" && role === "l" ? 2.25 : 1.75)} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  );
}
