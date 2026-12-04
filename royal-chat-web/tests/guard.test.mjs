// Run with: node tests/guard.test.mjs   (Node 22+ reads the TypeScript files directly)
import { assessText, buildMatcher, isTooCommon } from "../src/lib/guardEngine.ts";
import { SEED } from "../src/lib/guardSeed.ts";
const m = buildMatcher(SEED);
let pass = 0, fail = 0;
const a = (t) => assessText(m, t);
function ok(name, cond, detail = "") { if (cond) pass++; else { fail++; console.log("FAIL:", name, detail); } }
const flagged = (t) => a(t) !== null;

// 1 exact words / 2 phrases (several languages)
for (const t of ["you are an idiot", "what a stupid person", "fuck this", "shut the fuck up", "you are a mumu", "ashawo", "olodo ni e", "wawa kai", "dan iska", "onye ara", "nkita", "putain", "connard", "pendejo", "send nudes", "go to hell"]) ok("detect: " + t, flagged(t), JSON.stringify(a(t)));
// 3 case variations
for (const t of ["IDIOT", "iDiOt", "Fuck You", "STUPID", "MuMu"]) ok("case: " + t, flagged(t));
// 4 repeated letters
for (const t of ["fuuuuck you", "iiiidiot", "stuuupid", "mumuuuu"]) ok("repeat: " + t, flagged(t));
// 5 misspellings
for (const t of ["fuk you", "fck you", "fvck you", "idoit", "stupd", "biatch", "dik head", "azzhole"]) ok("misspell: " + t, flagged(t));
// 6 spacing and punctuation
for (const t of ["f u c k", "f.u.c.k you", "i d i o t", "s-t-u-p-i-d", "m*u*m*u"]) ok("spacing: " + t, flagged(t), t);
// 7 numbers and symbols
for (const t of ["fuck y0u", "sh1t", "1diot", "stup1d", "@sshole", "b!tch", "$lut", "wh0re"]) ok("symbols: " + t, flagged(t), t);
// look-alike letters and hidden characters
ok("cyrillic lookalike", flagged("idіоt"));
ok("zero width", flagged("id\u200biot"));
// 8 combinations raise the severity
const c1 = a("you stupid mumu fuck you"); ok("combo is serious", c1 && c1.severity === 3 && c1.action === "hide", JSON.stringify(c1));
const single = a("you are an idiot"); ok("single insult flags", single && single.severity === 2 && single.action === "flag", JSON.stringify(single));
const mild = a("this is crap"); ok("mild profanity only warns", mild && mild.severity === 1 && mild.action === "warn", JSON.stringify(mild));
// 9 emoji in context
ok("middle finger", a("🖕") && a("🖕").severity === 2);
ok("poop emoji aimed at you", flagged("you 💩"));
ok("poop emoji alone is fine", !flagged("this cake looks like 💩 lol nice"));
ok("pig emoji not aimed is fine", !flagged("I love bacon 🐷"));
// threats and self-harm: urgent
for (const t of ["i will kill you", "I go kill you", "you go die", "kill yourself", "go and die", "i know where you live"]) { const v = a(t); ok("urgent: " + t, v && v.urgent && v.action === "escalate" && v.severity === 3, JSON.stringify(v)); }
// hate
const h = a("go back to your country"); ok("hate hides", h && h.action === "hide", JSON.stringify(h));
// scams
ok("scam otp", a("send me your otp now")?.category === "scam");
// ---- clean text must NOT be flagged ----
for (const t of ["have a nice day my friend", "I will see you tomorrow", "Good morning everyone", "the class assessment is on Monday", "she is a great assistant", "I will kill the lights", "this passes the test", "Scunthorpe is a town", "cocktail party tonight", "I love my mother", "your mother called you", "how are you doing", "kill the process and restart", "that was a classic movie", "bassist and guitarist", "hello, send me the invoice", "the hell of a day", "pussycat", "Dickens wrote novels"]) ok("clean: " + t, !flagged(t), JSON.stringify(a(t)));
// ---- context: quoted speech, discussion, jokes ----
const q1 = a('he called me "idiot" yesterday'); ok("quoted speech is lenient", q1 && q1.severity === 1 && q1.contextual, JSON.stringify(q1));
const q2 = a("what does mumu mean?"); ok("asking meaning is lenient", q2 && q2.severity === 1 && q2.contextual, JSON.stringify(q2));
const q3 = a('Teacher said the word "stupid" is rude'); ok("education is lenient", q3 && q3.contextual, JSON.stringify(q3));
const j = a("you are an idiot 😂"); ok("joke lowers severity", j && j.severity === 1, JSON.stringify(j));
const tj = a("i will kill you 😂"); ok("threat stays urgent even with a laugh", tj && tj.urgent, JSON.stringify(tj));
const tq = a('he said "i will kill you" to me'); ok("quoted threat is still escalated", tq && tq.urgent, JSON.stringify(tq));
// learning: a quiet word is skipped when mild, but never for severe
const quiet = new Set(["crap"]); ok("learned quiet word", assessText(m, "this is crap", { quiet }) === null);
ok("quiet never silences hate", assessText(buildMatcher([...SEED, { word: "zzhate", category: "hate", severity: 3, action: "hide" }]), "zzhate", { quiet: new Set(["zzhate"]) }) !== null);
// admin-managed: a custom word, deactivated word
const custom = buildMatcher([{ word: "foolishnessx", category: "insult", severity: 2, action: "flag" }]);
ok("custom word works", assessText(custom, "such foolishnessx") !== null);
ok("removed word stops matching", assessText(buildMatcher([]), "such foolishnessx") === null);
// an admin can force a stronger action on one word
const forced = assessText(buildMatcher([{ word: "badword", category: "insult", severity: 1, action: "hide" }]), "badword"); ok("admin-set action is honoured", forced && forced.action === "hide", JSON.stringify(forced));
// common words polluting the dictionary must never flag normal sentences (this happened once with a pasted list)
const polluted = buildMatcher([...SEED, ...["and", "are", "to", "for", "good", "go", "you", "your", "will", "with", "be", "no", "die", "kill"].map((w) => ({ word: w, category: "insult", severity: 2, action: "flag" }))]);
for (const t of ["good morning everyone", "you are welcome to come with us", "I will go to the market for you", "kill the lights and go to bed"]) ok("polluted dictionary stays quiet: " + t, assessText(polluted, t) === null, JSON.stringify(assessText(polluted, t)));
ok("stop word check", isTooCommon("you") && isTooCommon("and") && !isTooCommon("you will die") && !isTooCommon("idiot"));
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
