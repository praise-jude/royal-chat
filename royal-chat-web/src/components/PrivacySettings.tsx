"use client";

import { useState } from "react";
import AccountSettings from "@/components/AccountSettings";
import BusinessSettings from "@/components/BusinessSettings";
import { AccountsSettings, AutoReplySettings, ChatSettings, ContactsList, InviteSettings, LanguageSettings, NotificationSettings, PremiumSettings, ProfileInfo, ScheduledList, FeatureProgress, BroadcastLists, ChatLockSettings, BillingSettings, EmailSettings, MyProfileMedia } from "@/components/SettingsSections";
import { useT } from "@/lib/i18n";
import { settingsNav } from "@/lib/data";
import { WALLPAPERS, setWallpaper, useWallpaper } from "@/lib/wallpaper";

type Section = (typeof settingsNav)[number];

function Seg({ label, options, value, onChange }: { label: string; options: string[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((v) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
          {v}
        </button>
      ))}
    </div>
  );
}

function Row({ title, sub, children }: { title: string; sub: string; children?: React.ReactNode }) {
  return (
    <div className="setting-row">
      <div>
        <strong>{title}</strong>
        <small className="text-muted">{sub}</small>
      </div>
      {children}
    </div>
  );
}


export default function PrivacySettings() {
  const [section, setSection] = useState<Section>("Edit info");
  const t = useT();
  const wallpaper = useWallpaper();
  const [theme, setTheme] = useState(() =>
    typeof document !== "undefined" && document.documentElement.getAttribute("data-theme") === "dark" ? "Dark" : "Light",
  );

  function changeTheme(v: string) {
    setTheme(v);
    document.documentElement.setAttribute("data-theme", v.toLowerCase());
    try {
      localStorage.setItem("royal-theme", v.toLowerCase());
    } catch {
      /* theme just won't persist */
    }
  }

  return (
    <div className="settings">
      <nav className="settings-nav" aria-label="Settings sections">
        <div className="pane-head">
          <h2>Settings</h2>
        </div>
        {settingsNav.map((label) => (
          <button
            key={label}
            type="button"
            className="row"
            aria-current={label === section}
            onClick={() => setSection(label)}
          >
            <span className="row-main" style={{ fontWeight: 600 }}>
              {t(label)}
            </span>
          </button>
        ))}
      </nav>

      <section className="settings-main" aria-labelledby="section-title">
        <h2 id="section-title">{t(section)}</h2>

        {section === "Edit info" && (
          <>
            <ProfileInfo />
            <EmailSettings />
            <MyProfileMedia />
          </>
        )}
        {section === "Contacts" && <ContactsList />}
        {section === "Privacy & security" && <AccountSettings />}
        {section === "Language" && <LanguageSettings />}
        {section === "Accounts" && <AccountsSettings />}
        {section === "Royal Premium" && <PremiumSettings />}
        {section === "Auto-reply" && <AutoReplySettings />}
        {section === "Invite friends" && <InviteSettings />}
        {section === "Scheduled" && <ScheduledList />}
        {section === "Followers & features" && <FeatureProgress />}
        {section === "Plans & billing" && <BillingSettings />}
        {section === "Broadcast lists" && <BroadcastLists />}
        {section === "Chat lock" && <ChatLockSettings />}

        {section === "Chats & theme" && (
          <>
            <p className="text-muted">Appearance and chat behaviour.</p>
            <Row title="Theme" sub={theme}>
              <Seg label="Theme" options={["Light", "Dark"]} value={theme} onChange={changeTheme} />
            </Row>
            <ChatSettings />
            <Row title="Chat background" sub={WALLPAPERS.find((w) => w.id === wallpaper)?.label ?? ""} />
            <div className={`wp-preview thread wp-${wallpaper}`} aria-label="Preview of your chat background">
              <div className="msg">
                <div className="bubble">Hey! How does this look?</div>
              </div>
              <div className="msg mine">
                <div className="bubble mine">Love it. Looks great ✨</div>
              </div>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, padding: "4px 0 16px" }}>
              {WALLPAPERS.map((w) => (
                <button key={w.id} type="button" className={`wp-swatch wp-${w.id}`} aria-pressed={wallpaper === w.id} aria-label={`${w.label} background`} onClick={() => setWallpaper(w.id)}>
                  <span>{w.label}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {section === "Notifications" && <NotificationSettings />}

        {section === "Royal Business" && <BusinessSettings />}
      </section>
    </div>
  );
}
