"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CircleDashed, LogOut, Radio } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { setLang, useT } from "@/lib/i18n";
import { useAuth } from "./AuthGate";
import ThemeToggle from "./ThemeToggle";
import Avatar from "./Avatar";
import OminetIcon from "./OminetIcon";
import type { OminetName } from "@/lib/ominet-icons";

const items: { href: string; label: string; seg: string; icon: OminetName | null; Icon?: typeof Radio }[] = [
  { href: "/home", label: "Home", seg: "home", icon: "home" },
  { href: "/", label: "Chats", seg: "chats", icon: "comment" },
  { href: "/calls", label: "Calls", seg: "calls", icon: "call" },
  { href: "/communities", label: "Communities", seg: "communities", icon: "community" },
  { href: "/live", label: "Live", seg: "live", icon: null, Icon: Radio },
  { href: "/updates", label: "Updates", seg: "updates", icon: null, Icon: CircleDashed },
  { href: "/music", label: "Radio", seg: "music", icon: "media" },
  { href: "/ai", label: "Royal AI", seg: "ai", icon: "aitools" },
];

// Left rail on desktop; becomes the bottom tab bar on phones (see globals.css).
export default function Rail() {
  const pathname = usePathname();
  const { me, logout } = useAuth();
  const [admin, setAdmin] = useState(false);
  const router = useRouter();
  const [photo, setPhoto] = useState({ name: me.displayName, v: me.avatarV });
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
  // Keep the picture at the bottom current after the profile is edited.
  useEffect(() => {
    const saved = (e: Event) => {
      const u = (e as CustomEvent<{ displayName: string; avatarV?: number }>).detail;
      setPhoto({ name: u.displayName, v: u.avatarV });
    };
    window.addEventListener("rc:profile-saved", saved);
    return () => window.removeEventListener("rc:profile-saved", saved);
  }, []);
  // The profile panel lives on the Chats screen: open it there, or go there first.
  function openProfile() {
    if (pathname === "/") return void window.dispatchEvent(new Event("rc:profile"));
    sessionStorage.setItem("rc-open-profile", "1");
    router.push("/");
  }
  const current = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <nav className="rail" aria-label="Main">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="rail-brand" src="/logo.svg" alt="Royal Chat" width={40} height={40} style={{ background: "none", borderRadius: 12 }} />
      {items.map(({ href, label, seg, icon, Icon }) => (
        <Link
          key={label}
          href={href}
          className="rail-link"
          data-seg={seg}
          aria-label={label}
          title={label}
          aria-current={current(href) ? "page" : undefined}
        >
          {icon ? <OminetIcon name={icon} /> : Icon && <Icon size={22} strokeWidth={1.8} />}
          <span className="rail-label">{t(label)}</span>
        </Link>
      ))}
      {admin && (
        <Link href="/admin" className="rail-link" data-seg="admin" aria-label="Admin" title="Admin control center" aria-current={current("/admin") ? "page" : undefined}>
          <OminetIcon name="trustcentre" />
          <span className="rail-label">{t("Admin")}</span>
        </Link>
      )}
      <div className="rail-bottom">
        <ThemeToggle />
        <Link
          href="/settings"
          className="rail-link"
          data-seg="settings"
          aria-label="Settings"
          title={t("Settings")}
          aria-current={current("/settings") ? "page" : undefined}
        >
          <OminetIcon name="settings" />
          <span className="rail-label">{t("Settings")}</span>
        </Link>
        <button type="button" className="rail-link" onClick={logout} aria-label="Log out" title={t("Log out")}>
          <LogOut size={22} strokeWidth={1.8} />
          <span className="rail-label">{t("Log out")}</span>
        </button>
        <button type="button" className="rail-avatar" onClick={openProfile} aria-label="My profile" title={t("My profile")}>
          <Avatar name={photo.name} size={40} userId={me.id} v={photo.v} />
        </button>
      </div>
    </nav>
  );
}
