"use client";

import { useEffect, useState } from "react";

/**
 * Shows a floating confirmation ("✓ Saved.") whenever a page shows a status message after an action,
 * so the person sees it even when the inline message is scrolled out of view.
 */
export default function SaveToast() {
  const [t, setT] = useState<{ text: string; id: number } | null>(null);
  useEffect(() => {
    let n = 0;
    let timer: ReturnType<typeof setTimeout>;
    const show = (el: Element) => {
      const text = (el.textContent ?? "").trim();
      if (!text || el.tagName !== "P" || el.getAttribute("role") !== "status") return;
      setT({ text, id: ++n });
      clearTimeout(timer);
      timer = setTimeout(() => setT(null), 3000);
    };
    const scan = (node: Node) => {
      if (!(node instanceof Element)) return;
      if (node.matches('p[role="status"]')) show(node);
      node.querySelectorAll('p[role="status"]').forEach(show);
    };
    const mo = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === "childList") {
          m.addedNodes.forEach(scan);
          if (m.target instanceof Element && m.target.closest('p[role="status"]') && m.addedNodes.length) show(m.target.closest('p[role="status"]')!);
        }
      }
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: false });
    return () => {
      mo.disconnect();
      clearTimeout(timer);
    };
  }, []);
  if (!t) return null;
  const bad = /^(could not|can't|cannot|too many|not |wrong|use |pick |write |give |add |unknown|something went|you can't|you have|enter|that |the |this |upload failed|no |please|sorry)/i.test(t.text) && !/saved|updated|added|sent|deleted|removed|changed|created|live|welcome|extended|locked/i.test(t.text);
  return (
    <div key={t.id} className={`save-toast ${bad ? "bad" : ""}`} role="alert">
      {bad ? "⚠ " : "✓ "}
      {t.text}
    </div>
  );
}
