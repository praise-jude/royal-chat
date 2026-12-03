"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">;

/** Password box with an eye button to show or hide what you typed. */
export default function PasswordInput(props: Props) {
  const [show, setShow] = useState(false);
  return (
    <span style={{ position: "relative", display: "block" }}>
      <input {...props} className={`input ${props.className ?? ""}`} type={show ? "text" : "password"} style={{ ...props.style, paddingRight: 44 }} />
      <button
        type="button"
        className="btn btn-ghost btn-icon"
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
        onClick={() => setShow((v) => !v)}
        style={{ position: "absolute", right: 4, top: "50%", transform: "translateY(-50%)" }}
      >
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </span>
  );
}
