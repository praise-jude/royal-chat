"use client";

import { useEffect, useState } from "react";
import { FileText, X } from "lucide-react";
import { fileSize } from "@/lib/api";

function Preview({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!/^image\/(jpeg|png|gif|webp)$/.test(file.type)) return;
    const u = URL.createObjectURL(file);
    const t = setTimeout(() => setUrl(u), 0);
    return () => {
      clearTimeout(t);
      URL.revokeObjectURL(u);
    };
  }, [file]);
  return (
    <div className="pending-item">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={file.name} />
      ) : (
        <span className="pending-file">
          <FileText size={22} />
          <small>{file.name.length > 18 ? file.name.slice(0, 15) + "…" : file.name}</small>
          <small>{fileSize(file.size)}</small>
        </span>
      )}
      <button type="button" className="btn btn-ghost btn-icon" aria-label={`Remove ${file.name}`} onClick={onRemove}>
        <X size={14} />
      </button>
    </div>
  );
}

/** Pictures and files waiting to be sent: shows a preview of each, with a remove button. */
export default function PendingFiles({ files, onRemove }: { files: File[]; onRemove: (i: number) => void }) {
  if (!files.length) return null;
  return (
    <div className="pending-bar" aria-label="Files ready to send">
      {files.map((f, i) => (
        <Preview key={`${f.name}-${f.size}-${i}`} file={f} onRemove={() => onRemove(i)} />
      ))}
    </div>
  );
}
