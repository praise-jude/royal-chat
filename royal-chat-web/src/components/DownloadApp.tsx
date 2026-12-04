"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

type Info = { available: boolean; size?: number; version?: string; updatedAt?: string; sha256?: string | null };

/** Download page for the Android app: one big button, plain install steps, a QR code and a link to share. */
export default function DownloadApp() {
  const [info, setInfo] = useState<Info | null>(null);
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState("");
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    const o = window.location.origin;
    const t = setTimeout(() => setOrigin(o), 0);
    fetch("/api/download/info")
      .then((r) => r.json())
      .then(setInfo)
      .catch(() => setInfo({ available: false }));
    QRCode.toDataURL(`${o}/download`, { margin: 1, width: 220, color: { dark: "#0b1030", light: "#ffffff" } })
      .then(setQr)
      .catch(() => {});
    return () => clearTimeout(t);
  }, []);

  const direct = `${origin}/api/download/apk`;
  const page = `${origin}/download`;
  const copy = (text: string, key: string) => navigator.clipboard.writeText(text).then(() => { setCopied(key); setTimeout(() => setCopied(""), 2000); });
  const mb = info?.size ? `${(info.size / 1048576).toFixed(0)} MB` : "";

  return (
    <main className="onboard">
      <div className="onboard-card" style={{ maxWidth: 520, display: "grid", gap: 14 }}>
        <div style={{ textAlign: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.svg" alt="" width={72} height={72} style={{ borderRadius: 20, boxShadow: "0 10px 40px rgba(111,134,255,.45)" }} />
          <h1 style={{ margin: "10px 0 2px" }}>Royal Chat for Android</h1>
          <p className="text-muted" style={{ margin: 0 }}>Chats, calls, lives and more. Free.</p>
        </div>

        {info === null && <p className="text-muted">Checking the latest version…</p>}
        {info && !info.available && <p role="status">The Android app isn&apos;t published yet. Check back soon.</p>}
        {info?.available && (
          <>
            <a className="btn btn-primary block" href="/api/download/apk" download="RoyalChat.apk" style={{ textAlign: "center", fontSize: 18, padding: "14px 18px" }}>
              ⬇ Download the app{mb ? ` (${mb})` : ""}
            </a>
            <small className="text-muted" style={{ textAlign: "center" }}>
              Version {info.version} · updated {info.updatedAt ? new Date(info.updatedAt).toLocaleDateString() : ""} · Android 7 or newer
            </small>
          </>
        )}

        <div className="biz-card">
          <strong>How to install</strong>
          <ol style={{ margin: "6px 0 0", paddingLeft: 20, display: "grid", gap: 6 }}>
            <li>Tap <b>Download the app</b> and wait for it to finish (on mobile data it can take a minute).</li>
            <li>Open the file when your phone shows it (or find <b>RoyalChat.apk</b> in your Downloads).</li>
            <li>If your phone says it can&apos;t install apps from this source, tap <b>Settings</b> and switch on <b>Allow from this source</b>, then go back.</li>
            <li>Tap <b>Install</b>. If Google Play Protect or your phone&apos;s security app warns you, tap <b>More details → Install anyway</b>. The app isn&apos;t from the Play Store, so this warning is normal.</li>
            <li>Open Royal Chat and sign in or sign up.</li>
          </ol>
        </div>
        <small className="text-muted">Already have it? Install over it to update; your chats stay. On iPhone or a computer, just open <b>{origin.replace(/^https?:\/\//, "")}</b> in your browser.</small>

        <div className="biz-card" style={{ justifyItems: "center", textAlign: "center" }}>
          <strong>Share this with friends</strong>
          {qr && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt="QR code for this page" width={160} height={160} style={{ borderRadius: 12 }} />
          )}
          <small className="text-muted">Scan with a phone camera, or share the link.</small>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
            <button type="button" className="btn btn-secondary" onClick={() => copy(page, "page")}>
              {copied === "page" ? "Copied ✓" : "Copy page link"}
            </button>
            <a className="btn btn-secondary" target="_blank" rel="noopener" href={`https://wa.me/?text=${encodeURIComponent(`Get Royal Chat for Android 👑 ${page}`)}`}>
              Share on WhatsApp
            </a>
          </div>
        </div>

        {info?.available && (
          <details className="text-muted">
            <summary>For other websites and checks</summary>
            <p style={{ margin: "8px 0 4px" }}>Direct file link (you can put this on any website):</p>
            <code style={{ wordBreak: "break-all", userSelect: "all" }}>{direct}</code>{" "}
            <button type="button" className="btn btn-ghost" onClick={() => copy(direct, "direct")}>
              {copied === "direct" ? "Copied ✓" : "Copy"}
            </button>
            {info.sha256 && (
              <p style={{ margin: "8px 0 0" }}>
                SHA-256 checksum, to confirm the file wasn&apos;t damaged:
                <br />
                <code style={{ wordBreak: "break-all", userSelect: "all" }}>{info.sha256}</code>
              </p>
            )}
          </details>
        )}
      </div>
    </main>
  );
}
