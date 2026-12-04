"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleDashed, House, LogOut, MessageSquare, Music2, Phone, Radio, Settings, ShieldCheck, Sparkles, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { api, initials } from "@/lib/api";
import { setLang, useT } from "@/lib/i18n";
import { useAuth } from "./AuthGate";
import ThemeToggle from "./ThemeToggle";

const items = [
  { href: "/home", label: "Home", Icon: House },
  { href: "/", label: "Chats", Icon: MessageSquare },
  { href: "/calls", label: "Calls", Icon: Phone },
  { href: "/communities", label: "Communities", Icon: Users },
  { href: "/live", label: "Live", Icon: Radio },
  { href: "/updates", label: "Updates", Icon: CircleDashed },
  { href: "/music", label: "Radio", Icon: Music2 },
  { href: "/ai", label: "Royal AI", Icon: Sparkles },
];

// Left rail on desktop; becomes the bottom tab bar on phones (see globals.css).
export default function Rail() {
  const pathname = usePathname();
  const { me, logout } = useAuth();
  const [admin, setAdmin] = useState(false);
  const t = useT();
  useEffect(() => {
    api<{ user: { isAdmin?: boolean; language?: string } }>("/me")
      .then((r) => {
        setAdmin(!!r.user.isAdmin);
        if (r.user.language) setLang(r.user.language);
      })
      .catch(() => {});
  }, []);
  // Warm-up: fetch what the main screens need right after sign-in, so tapping a tab shows its content instantly.
  useEffect(() => {
    const t = setTimeout(() => {
      for (const path of ["/conversations", "/updates", "/wallet", "/lives", "/communities", "/friends"]) void api(path).catch(() => {});
    }, 400);
    return () => clearTimeout(t);
  }, []);
  const current = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <nav className="rail" aria-label="Main">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="rail-brand" src="/logo.svg" alt="Royal Chat" width={40} height={40} style={{ background: "none", borderRadius: 12 }} />
      {items.map(({ href, label, Icon }) => (
        <Link
          key={label}
          href={href}
          className="rail-link"
          aria-label={label}
          title={label}
          aria-current={current(href) ? "page" : undefined}
        >
          <Icon size={22} strokeWidth={1.8} />
          <span className="rail-label">{t(label)}</span>
        </Link>
      ))}
      {admin && (
        <Link href="/admin" className="rail-link" aria-label="Admin" title="Admin control center" aria-current={current("/admin") ? "page" : undefined}>
          <ShieldCheck size={22} strokeWidth={1.8} />
          <span className="rail-label">{t("Admin")}</span>
        </Link>
      )}
      <div className="rail-bottom">
        <ThemeToggle />
        <Link
          href="/settings"
          className="rail-link"
          aria-label="Settings"
          title={t("Settings")}
          aria-current={current("/settings") ? "page" : undefined}
        >
          <Settings size={22} strokeWidth={1.8} />
          <span className="rail-label">{t("Settings")}</span>
        </Link>
        <button type="button" className="rail-link" onClick={logout} aria-label="Log out" title={t("Log out")}>
          <LogOut size={22} strokeWidth={1.8} />
          <span className="rail-label">{t("Log out")}</span>
        </button>
        <div className="avatar rail-avatar" style={{ width: 40, height: 40, fontSize: 14 }} title={me.displayName}>
          {initials(me.displayName)}
        </div>
      </div>
    </nav>
  );
}
