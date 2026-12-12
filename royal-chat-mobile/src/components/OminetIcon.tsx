import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import { OMINET_ICONS, type OminetName } from "@/lib/ominet-icons";
import { useTheme } from "@/lib/theme";

// The icon set's brand gradients, [on light, on dark].
const BLUE = [["#05E1F7", "#2B58E8", "#8E0FEF"], ["#05E1F7", "#5B8DFF", "#C084FC"]];
const WARM = [["#D24CF7", "#E23A7E", "#F5A04F"], ["#E879F9", "#FB7185", "#FBBF24"]];

type Props = { name: OminetName; size?: number; color?: string; variant?: "outline" | "branded" };

/** An icon from the Ominet Digital set: outline in `color`, or filled with the brand gradient. */
export default function OminetIcon({ name, size = 22, color, variant = "outline" }: Props) {
  const { colors, mode } = useTheme();
  const i = mode === "dark" ? 1 : 0;
  const ink = color ?? colors.text;
  const branded = variant === "branded";
  // Ids are per gradient, not per icon: every copy of a gradient is identical.
  const B = `url(#ominet-b${i})`;
  const C = `url(#ominet-c${i})`;
  const paint = branded
    ? { b: [B, "none"], k: ["none", "#fff"], c: [C, "none"], l: ["none", B], a: ["none", C] }
    : { b: ["none", ink], k: ["none", ink], c: ["none", ink], l: ["none", ink], a: ["none", ink] };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {branded ? (
        <Defs>
          {[
            [`ominet-b${i}`, BLUE[i]],
            [`ominet-c${i}`, WARM[i]],
          ].map(([id, stops]) => (
            <LinearGradient key={id as string} id={id as string} gradientUnits="userSpaceOnUse" x1="2" y1="2" x2="22" y2="22">
              {(stops as string[]).map((c, n) => (
                <Stop key={n} offset={n / 2} stopColor={c} />
              ))}
            </LinearGradient>
          ))}
        </Defs>
      ) : null}
      {OMINET_ICONS[name].map(([role, d, width], n) => (
        <Path key={n} d={d} fill={paint[role][0]} stroke={paint[role][1]} strokeWidth={width ?? 1.75} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </Svg>
  );
}
