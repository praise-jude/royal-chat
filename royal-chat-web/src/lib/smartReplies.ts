// Smart replies are suggested on this device by simple rules (no AI service, nothing is sent anywhere).
const has = (t: string, ...w: RegExp[]) => w.some((r) => r.test(t));

export function smartReplies(raw: string): string[] {
  const t = raw.toLowerCase().trim();
  if (!t || t.length > 300) return [];
  if (has(t, /\b(thanks|thank you|thx|ty)\b/)) return ["You're welcome! 😊", "Anytime!", "No problem 👍"];
  if (has(t, /\b(good morning|morning)\b/)) return ["Good morning! ☀️", "Morning! How are you?", "Good morning 😊"];
  if (has(t, /\b(good night|goodnight|gn)\b/)) return ["Good night 🌙", "Sleep well!", "Night night 😴"];
  if (has(t, /\b(how are you|how r u|how far|how you dey|how're you)\b/)) return ["I'm good, thanks! You?", "Doing great 😊", "All good, and you?"];
  if (has(t, /^(hi|hello|hey|hola|yo|sup)\b/)) return ["Hey! 👋", "Hello! How are you?", "Hi there 😊"];
  if (has(t, /\b(where are you|where r u|wya)\b/)) return ["On my way 🚗", "At home", "I'll tell you shortly"];
  if (has(t, /\b(call me|can you call|please call)\b/)) return ["Calling you now 📞", "Give me 5 minutes", "I can't talk right now"];
  if (has(t, /\b(congrat|well done|happy birthday|hbd)\b/)) return ["Thank you so much! 🙏", "Thanks! 🥳", "Appreciate it ❤️"];
  if (has(t, /\b(sorry|apologi[sz]e)\b/)) return ["It's okay 😊", "No worries", "Don't mention it"];
  if (has(t, /\b(ok|okay|alright|sure)\??$/) && t.length < 12) return ["👍", "Great!", "Alright"];
  if (t.endsWith("?")) {
    if (has(t, /\b(are you|do you|did you|can you|will you|have you|is it|is he|is she|should we|shall we|could you|would you)\b/)) return ["Yes 👍", "No", "Let me check and get back to you"];
    if (has(t, /\b(when|what time)\b/)) return ["Today", "Tomorrow", "I'll let you know"];
    return ["Let me check", "I'll get back to you", "Not sure yet"];
  }
  if (has(t, /\b(let'?s|shall we|want to|wanna)\b/)) return ["Sounds good! 👍", "Sure, let's do it", "Maybe later"];
  return [];
}
