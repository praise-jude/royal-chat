"use client";

import { useRef } from "react";
import { Camera, Mic, PhoneOff, Search, Send, SquarePen, Video } from "lucide-react";

const CHATS = [
  { n: "Ariana", m: "Hey! How are you?", t: "9:41 AM", u: 2, c: "linear-gradient(135deg,#ff9a8b,#ff6a88)", on: true },
  { n: "Alex", m: "Let's catch up later", t: "9:30 AM", u: 1, c: "linear-gradient(135deg,#6a85ff,#9b5cff)", on: false },
  { n: "Sam", m: "🎤 Voice message", t: "9:20 AM", u: 0, c: "linear-gradient(135deg,#2fb8c9,#3a7bd5)", on: false },
  { n: "Diana", m: "📷 Photo", t: "9:10 AM", u: 0, c: "linear-gradient(135deg,#f6d365,#fda085)", on: true },
  { n: "Tunde", m: "See you at 4 🔒", t: "8:55 AM", u: 3, c: "linear-gradient(135deg,#84fab0,#43b3a3)", on: false },
  { n: "Weekend Plans", m: "Ngozi: Amazing, thank you", t: "8:40 AM", u: 0, c: "linear-gradient(135deg,#a18cd1,#fbc2eb)", on: false },
];

/** A tilting 3D "display": a phone with the chat list, floating glass cards and glossy orbs. Follows the pointer. */
export default function Scene3D() {
  const ref = useRef<HTMLDivElement>(null);
  const move = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--ry", `${x * 14}deg`);
    el.style.setProperty("--rx", `${-y * 10}deg`);
  };
  const reset = () => {
    ref.current?.style.setProperty("--ry", "0deg");
    ref.current?.style.setProperty("--rx", "0deg");
  };
  return (
    <div className="s3d" aria-hidden onPointerMove={move} onPointerLeave={reset}>
      <div className="s3d-stage" ref={ref}>
        <i className="s3d-orb s3d-orb-1" />
        <i className="s3d-orb s3d-orb-2" />
        <div className="s3d-phone">
          <div className="s3d-notch" />
          <div className="s3d-status">9:41</div>
          <div className="s3d-top">
            <span className="s3d-me" />
            <span className="s3d-pill">
              <SquarePen size={15} />
            </span>
          </div>
          <div className="s3d-search">
            <Search size={14} /> Search
          </div>
          {CHATS.map((c) => (
            <div key={c.n} className="s3d-row">
              <span className="s3d-av" style={{ background: c.c }}>
                {c.n[0]}
                {c.on && <b />}
              </span>
              <span className="s3d-txt">
                <strong>{c.n}</strong>
                <small>{c.m}</small>
              </span>
              <span className="s3d-meta">
                <small>{c.t}</small>
                {c.u > 0 && <em>{c.u}</em>}
              </span>
            </div>
          ))}
        </div>

        <div className="s3d-card s3d-actions">
          <div>
            <span className="s3d-ico">
              <Camera size={26} />
            </span>
            <strong>Camera</strong>
            <small>Share a moment</small>
          </div>
          <div>
            <span className="s3d-ico">
              <Send size={26} />
            </span>
            <strong>New Message</strong>
            <small>Start a chat</small>
          </div>
        </div>

        <div className="s3d-card s3d-call">
          <div className="s3d-face">
            <i />
            <b />
          </div>
          <div className="s3d-callname">
            <strong>Ariana</strong>
            <small>00:24</small>
          </div>
          <span className="s3d-live" />
          <div className="s3d-callbtns">
            <span>
              <Video size={18} />
            </span>
            <span>
              <Mic size={18} />
            </span>
            <span className="s3d-end">
              <PhoneOff size={18} />
            </span>
          </div>
        </div>

        <div className="s3d-card s3d-moments">
          <strong>Moments</strong>
        </div>
      </div>
    </div>
  );
}
