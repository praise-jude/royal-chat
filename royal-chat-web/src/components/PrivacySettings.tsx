"use client";

import { useState } from "react";
import { settingsNav } from "@/lib/data";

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

const ON_OFF = ["On", "Off"];

export default function PrivacySettings() {
  const [section, setSection] = useState<Section>("Privacy & security");
  const [readReceipts, setReadReceipts] = useState("On");
  const [sounds, setSounds] = useState("On");
  const [previews, setPreviews] = useState("On");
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
              {label}
            </span>
          </button>
        ))}
      </nav>

      <section className="settings-main" aria-labelledby="section-title">
        <h2 id="section-title">{section}</h2>

        {section === "Privacy & security" && (
          <>
            <p className="text-muted">Control who can see your activity and how your account is protected.</p>
            <Row title="Last seen & online" sub="Everyone" />
            <Row title="Read receipts" sub={readReceipts}>
              <Seg label="Read receipts" options={ON_OFF} value={readReceipts} onChange={setReadReceipts} />
            </Row>
            <Row title="Two-step verification" sub="Adds a PIN when registering your number">
              <button type="button" className="btn btn-secondary" disabled title="Needs the backend (later phase)">
                Enable
              </button>
            </Row>
            <Row title="Blocked contacts" sub="2 contacts">
              <button type="button" className="btn btn-ghost" disabled>
                Manage
              </button>
            </Row>
            <Row title="Active sessions" sub="This browser · current">
              <button type="button" className="btn btn-ghost" disabled>
                View all
              </button>
            </Row>
          </>
        )}

        {section === "Chats & theme" && (
          <>
            <p className="text-muted">Appearance and chat behaviour.</p>
            <Row title="Theme" sub={theme}>
              <Seg label="Theme" options={["Light", "Dark"]} value={theme} onChange={changeTheme} />
            </Row>
          </>
        )}

        {section === "Notifications" && (
          <>
            <p className="text-muted">Preview toggles until the backend exists.</p>
            <Row title="Message sounds" sub={sounds}>
              <Seg label="Message sounds" options={ON_OFF} value={sounds} onChange={setSounds} />
            </Row>
            <Row title="Show previews" sub={previews}>
              <Seg label="Show previews" options={ON_OFF} value={previews} onChange={setPreviews} />
            </Row>
          </>
        )}

        {section === "Royal Business" && (
          <p className="text-muted">Business profiles, catalogues and quick replies arrive in a later phase.</p>
        )}
      </section>
    </div>
  );
}
