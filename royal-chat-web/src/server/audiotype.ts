// Phones and browsers describe the same song file in different ways ("audio/mp3", "audio/x-mpeg", nothing at all, a generic
// binary type...). Settle on one standard type using the declared type first, then the file name.
const BY_TYPE: Record<string, string> = {
  "audio/mpeg": "audio/mpeg", "audio/mp3": "audio/mpeg", "audio/x-mp3": "audio/mpeg", "audio/x-mpeg": "audio/mpeg", "audio/mpeg3": "audio/mpeg", "audio/x-mpeg-3": "audio/mpeg",
  "audio/mp4": "audio/mp4", "audio/x-m4a": "audio/mp4", "audio/m4a": "audio/mp4", "audio/x-mp4": "audio/mp4", "video/mp4": "audio/mp4",
  "audio/aac": "audio/aac", "audio/x-aac": "audio/aac", "audio/aacp": "audio/aac",
  "audio/ogg": "audio/ogg", "application/ogg": "audio/ogg", "audio/x-ogg": "audio/ogg", "audio/opus": "audio/ogg",
  "audio/wav": "audio/wav", "audio/x-wav": "audio/wav", "audio/wave": "audio/wav", "audio/vnd.wave": "audio/wav",
  "audio/webm": "audio/webm",
};
const BY_EXT: Record<string, string> = { mp3: "audio/mpeg", m4a: "audio/mp4", mp4: "audio/mp4", aac: "audio/aac", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", wav: "audio/wav", webm: "audio/webm" };

export function audioType(contentType: string | null, fileName: string): string | null {
  const t = (contentType ?? "").split(";")[0].trim().toLowerCase();
  if (BY_TYPE[t]) return BY_TYPE[t];
  const ext = /\.([a-z0-9]{2,4})$/i.exec(fileName.trim())?.[1]?.toLowerCase() ?? "";
  if (BY_EXT[ext] && (t === "" || t === "application/octet-stream" || t.startsWith("audio/"))) return BY_EXT[ext];
  return null;
}
