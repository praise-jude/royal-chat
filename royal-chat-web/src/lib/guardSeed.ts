// Starter dictionary for the Royalman Safety Centre. It is loaded into the `blocked_words` table by migration 027 and
// from then on is managed there (add, edit, switch off, delete). This file is also the fallback if the table is empty.
// Accents are left out on purpose: the engine strips accents from messages before matching.
export type Category = "profanity" | "insult" | "sexual" | "hate" | "threat" | "selfharm" | "scam";
export type Action = "warn" | "flag" | "hide" | "escalate";
export type SeedRow = { word: string; language: string; category: Category; severity: 1 | 2 | 3; action: Action };

const rows: SeedRow[] = [];
const add = (language: string, category: Category, severity: 1 | 2 | 3, action: Action, words: string) => {
  for (const w of words.split("|").map((x) => x.trim().toLowerCase()).filter(Boolean)) rows.push({ word: w, language, category, severity, action });
};

// ---- English ----
add("en", "profanity", 1, "warn", "fuck|shit|bullshit|crap|damn|ass|arse|piss|bollocks|bugger|shut up|screw you");
add("en", "profanity", 2, "flag", "fuck off|fuck you|shut the fuck up|piss off|motherfucker|son of a bitch|piece of shit|eat shit|go to hell|burn in hell|stfu|gtfo|fuk you|fck you|fvck you|screw off");
add("en", "insult", 2, "flag", "idiot|stupid|moron|imbecile|retard|retarded|fool|useless|loser|trash|scum|scumbag|worthless|pathetic|disgusting|asshole|arsehole|dickhead|bastard|bitch|twat|wanker|prick|dumbass|jackass|douchebag|nobody likes you|ugly pig|dumb|psycho|stupd|idoit|biatch|azzhole|dik head");
add("en", "sexual", 1, "warn", "dick|cock|pussy|boobs|porn|nude|horny|dik|pusy");
add("en", "sexual", 2, "flag", "slut|whore|cunt|send nudes|blow job|blowjob|suck my dick|suck my|sex video|skank");
add("en", "sexual", 3, "hide", "fuck your mother|rape you|i will rape");
add("en", "hate", 3, "hide", "nigger|faggot|kike|chink|spic|tranny|paki|wetback|dirty muslim|dirty christian|dirty jew|go back to your country|animals like you");
add("en", "selfharm", 3, "escalate", "kill yourself|kys|go and die|hang yourself|drink poison");
add("en", "threat", 3, "escalate", "i will kill you|i will find you|i know where you live|you will die|you will regret|i will beat you up|i will shoot you|i will stab you");

// ---- Nigerian Pidgin ----
add("pcm", "insult", 2, "flag", "mumu|werey|yeye|bloody fool|stupid mumu|you dey mad|you dey craze|oloshi|useless person|ode|oloriburuku");
add("pcm", "insult", 1, "warn", "nonsense|rubbish|mugu|dull head|mad man");
add("pcm", "sexual", 2, "flag", "ashawo|olosho|ashewo|prostitute|akwuna");
add("pcm", "threat", 3, "escalate", "i go kill you|i go beat you|you go die|i go finish you|i go waste you|na you go suffer|i go see you");
add("pcm", "profanity", 1, "warn", "your mama|ur mama|yo mama|your papa|shut your mouth|close your mouth");

// ---- Yoruba ----
add("yo", "insult", 2, "flag", "olodo|agbaya|omo ale|ode|yeye");
add("yo", "sexual", 2, "flag", "asewo|oloshi|olosho");

// ---- Hausa ----
add("ha", "insult", 2, "flag", "wawa|dan iska|shashasha|dan banza|shege|dan shege|mahaukaci|banza");
add("ha", "sexual", 2, "flag", "karuwa");

// ---- Igbo ----
add("ig", "insult", 2, "flag", "onye ara|onye nzuzu|nzuzu|ofeke|nkita|nwa nkita");
add("ig", "sexual", 2, "flag", "akwuna");

// ---- French and Spanish (common in West Africa and worldwide) ----
add("fr", "profanity", 1, "warn", "putain|merde|zut");
add("fr", "insult", 2, "flag", "connard|connasse|salope|encule|ta gueule|fils de pute|va te faire foutre|abruti");
add("es", "profanity", 1, "warn", "mierda|joder");
add("es", "insult", 2, "flag", "puta|pendejo|cabron|hijo de puta|vete a la mierda|idiota|estupido|imbecil|gilipollas");

export const SEED: SeedRow[] = rows.filter((r, i, a) => a.findIndex((x) => x.word === r.word) === i); // one row per word
