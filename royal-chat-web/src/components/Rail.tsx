"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CircleDashed, LogOut, MessageSquare, Phone, Radio, Settings, Sparkles, Users } from "lucide-react";
import { initials } from "@/lib/api";
import { useAuth } from "./AuthGate";
import ThemeToggle from "./ThemeToggle";

const items = [
  { href: "/", label: "Chats", Icon: MessageSquare },
  { href: "/calls", label: "Calls", Icon: Phone },
  { href: "/communities", label: "Communities", Icon: Users },
  { href: "/live", label: "Live", Icon: Radio },
  { href: "/updates", label: "Updates", Icon: CircleDashed },
  { href: "/ai", label: "Royal AI", Icon: Sparkles },
];

// Left rail on desktop; becomes the bottom tab bar on phones (see globals.css).
export default function Rail() {
  const pathname = usePathname();
  const { me, logout } = useAuth();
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
          <span className="rail-label">{label}</span>
        </Link>
      ))}
      <div className="rail-bottom">
        <ThemeToggle />
        <Link
          href="/settings"
          className="rail-link"
          aria-label="Settings"
          title="Settings"
          aria-current={current("/settings") ? "page" : undefined}
        >
          <Settings size={22} strokeWidth={1.8} />
          <span className="rail-label">Settings</span>
        </Link>
        <button type="button" className="rail-link" onClick={logout} aria-label="Log out" title="Log out">
          <LogOut size={22} strokeWidth={1.8} />
          <span className="rail-label">Log out</span>
        </button>
        <div className="avatar rail-avatar" style={{ width: 40, height: 40, fontSize: 14 }} title={me.displayName}>
          {initials(me.displayName)}
        </div>
      </div>
    </nav>
  );
}
