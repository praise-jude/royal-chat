// Message translation through the free MyMemory service. The text is sent to that service only when the person taps
// "Translate" and has agreed (once) to it.
export const LANGUAGES: [string, string][] = [
  ["en", "English"], ["ha", "Hausa"], ["yo", "Yoruba"], ["ig", "Igbo"], ["fr", "French"], ["es", "Spanish"], ["pt", "Portuguese"],
  ["ar", "Arabic"], ["zh-CN", "Chinese"], ["de", "German"], ["it", "Italian"], ["ru", "Russian"], ["hi", "Hindi"], ["sw", "Swahili"], ["tr", "Turkish"],
];
const CONSENT = "rc-consent-translate";
export const hasTranslateConsent = () => typeof localStorage !== "undefined" && localStorage.getItem(CONSENT) === "1";
export const giveTranslateConsent = () => localStorage.setItem(CONSENT, "1");
export const revokeTranslateConsent = () => localStorage.removeItem(CONSENT);

export async function translateText(text: string, to: string): Promise<{ text: string; from: string }> {
  const parts = text.slice(0, 1500).match(/[\s\S]{1,450}(?:\s|$)/g) ?? [text];
  let from = "";
  const out: string[] = [];
  for (const p of parts) {
    const r = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(p.trim())}&langpair=Autodetect|${encodeURIComponent(to)}`);
    const d = await r.json().catch(() => null);
    if (!r.ok || !d || d.quotaFinished || d.responseStatus === 429) throw new Error("The free translation limit for today is used up. Try again tomorrow.");
    if (d.responseStatus !== 200) throw new Error("Couldn't translate this message.");
    from ||= d.responseData?.detectedLanguage ?? "";
    out.push(String(d.responseData.translatedText).replace(/&#39;/g, "'").replace(/&quot;/g, '"'));
  }
  return { text: out.join(" "), from };
}
