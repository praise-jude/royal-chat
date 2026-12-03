import { useSyncExternalStore } from "react";

export const LANGS = [
  { code: "en", name: "English" },
  { code: "fr", name: "Français" },
  { code: "es", name: "Español" },
  { code: "pt", name: "Português" },
  { code: "ha", name: "Hausa" },
  { code: "yo", name: "Yorùbá" },
  { code: "ig", name: "Igbo" },
  { code: "pcm", name: "Naijá Pidgin" },
] as const;

// Menus, tabs and settings are translated. Keys are the English words; anything not listed stays in English.
const KEYS = ["Home", "Chats", "Calls", "Communities", "Live", "Updates", "Royal AI", "Settings", "Admin", "Edit info", "Contacts", "Chats & theme", "Notifications", "Privacy & security", "Language", "Accounts", "Royal Premium", "Auto-reply", "Invite friends", "Scheduled", "Royal Business", "All", "Unread", "People", "Groups", "Search", "Archived", "Log out"] as const;
const TABLE: Record<string, string[]> = {
  fr: ["Accueil", "Discussions", "Appels", "Communautés", "En direct", "Actualités", "Royal IA", "Réglages", "Admin", "Modifier mes infos", "Contacts", "Discussions et thème", "Notifications", "Confidentialité et sécurité", "Langue", "Comptes", "Royal Premium", "Réponse automatique", "Inviter des amis", "Programmés", "Royal Business", "Tout", "Non lus", "Personnes", "Groupes", "Rechercher", "Archivées", "Se déconnecter"],
  es: ["Inicio", "Chats", "Llamadas", "Comunidades", "En vivo", "Novedades", "Royal IA", "Ajustes", "Admin", "Editar info", "Contactos", "Chats y tema", "Notificaciones", "Privacidad y seguridad", "Idioma", "Cuentas", "Royal Premium", "Respuesta automática", "Invitar amigos", "Programados", "Royal Business", "Todos", "No leídos", "Personas", "Grupos", "Buscar", "Archivados", "Cerrar sesión"],
  pt: ["Início", "Conversas", "Chamadas", "Comunidades", "Ao vivo", "Novidades", "Royal IA", "Definições", "Admin", "Editar info", "Contactos", "Conversas e tema", "Notificações", "Privacidade e segurança", "Idioma", "Contas", "Royal Premium", "Resposta automática", "Convidar amigos", "Agendadas", "Royal Business", "Todas", "Não lidas", "Pessoas", "Grupos", "Pesquisar", "Arquivadas", "Terminar sessão"],
  ha: ["Gida", "Hira", "Kira", "Al'ummomi", "Kai tsaye", "Labarai", "Royal AI", "Saituna", "Admin", "Gyara bayani", "Abokan hulɗa", "Hira da jigo", "Sanarwa", "Sirri da tsaro", "Harshe", "Asusu", "Royal Premium", "Amsa ta atomatik", "Gayyaci abokai", "Shirye-shirye", "Royal Business", "Duka", "Ba a karanta ba", "Mutane", "Ƙungiyoyi", "Bincika", "Ajiye", "Fita"],
  yo: ["Ile", "Ìjíròrò", "Ìpè", "Àwùjọ", "Láàyè", "Ìròyìn", "Royal AI", "Ètò", "Admin", "Ṣàtúnṣe ìwífún", "Àwọn olùbásọ̀rọ̀", "Ìjíròrò àti àwòrán", "Ìfitónilétí", "Àṣírí àti ààbò", "Èdè", "Àwọn àkọọ́lẹ̀", "Royal Premium", "Ìdáhùn aládàáṣe", "Pe àwọn ọ̀rẹ́", "Tí a ṣètò", "Royal Business", "Gbogbo", "Àìkà", "Àwọn ènìyàn", "Àwọn ẹgbẹ́", "Wá", "Ti a fi pamọ́", "Jáde"],
  ig: ["Ụlọ", "Mkparịta ụka", "Oku", "Obodo", "Ndụ", "Mmelite", "Royal AI", "Ntọala", "Admin", "Dezie ozi", "Ndị mmekọrịta", "Mkparịta ụka na ọdịdị", "Ọkwa", "Nzuzo na nche", "Asụsụ", "Akaụntụ", "Royal Premium", "Nzaghachi akpaaka", "Kpọọ ndị enyi", "Ndị a haziri", "Royal Business", "Ha niile", "Ndị a gụbeghị", "Mmadụ", "Otu", "Chọọ", "Ndị edebere", "Pụọ"],
  pcm: ["Home", "Chat dem", "Call dem", "Community dem", "Live", "Update dem", "Royal AI", "Settings", "Admin", "Edit your info", "Contact dem", "Chat & theme", "Notification dem", "Privacy & security", "Language", "Account dem", "Royal Premium", "Auto-reply", "Invite your padi dem", "Scheduled", "Royal Business", "All", "Wey you never read", "People", "Group dem", "Search", "Archived", "Log out"],
};

const KEY = "royal-lang";
const listeners = new Set<() => void>();

export function setLang(code: string) {
  try {
    localStorage.setItem(KEY, code);
  } catch {}
  document.documentElement.lang = code === "pcm" ? "en" : code;
  listeners.forEach((l) => l());
}

export function useLang(): string {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    () => localStorage.getItem(KEY) ?? "en",
    () => "en",
  );
}

export function useT() {
  const l = useLang();
  return (s: string) => {
    const i = (KEYS as readonly string[]).indexOf(s);
    return i >= 0 && TABLE[l] ? TABLE[l][i] : s;
  };
}
